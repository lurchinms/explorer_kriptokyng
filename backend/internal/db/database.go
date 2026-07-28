package db

import (
	"fmt"
	"log"
	"os"
	"strings"
	"time"

	"btc-explorer/backend/internal/config"
	"btc-explorer/backend/internal/models"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

var DB *gorm.DB

func InitDB() *gorm.DB {
	dsn := fmt.Sprintf("host=%s user=%s password=%s dbname=%s port=%s sslmode=disable TimeZone=Asia/Jakarta",
		config.AppConfig.DBHost, config.AppConfig.DBUser, config.AppConfig.DBPassword, config.AppConfig.DBName, config.AppConfig.DBPort)

	newLogger := logger.New(
		log.New(os.Stdout, "\r\n", log.LstdFlags), // io writer
		logger.Config{
			SlowThreshold:             time.Second,
			LogLevel:                  logger.Silent,
			IgnoreRecordNotFoundError: true,
			Colorful:                  false,
		},
	)

	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{
		Logger: newLogger,
	})
	if err != nil {
		log.Fatalf("Failed to connect to the database: %v", err)
	}

	// Configure connection pooling for production
	sqlDB, err := db.DB()
	if err != nil {
		log.Fatalf("Failed to get underlying sql.DB: %v", err)
	}
	sqlDB.SetMaxOpenConns(25)
	sqlDB.SetMaxIdleConns(10)

	DB = db

	// Idempotent data migration: only convert columns if they are NOT already bigint.
	// This prevents catastrophic double-multiplication on subsequent startups.
	migrateColumnToSatoshi(DB, "transactions", "fee")
	migrateColumnToSatoshi(DB, "transaction_inputs", "value")
	migrateColumnToSatoshi(DB, "transaction_outputs", "value")

	// Auto-migrate tables
	err = DB.AutoMigrate(
		&models.Block{},
		&models.Transaction{},
		&models.Address{},
		&models.TransactionInput{},
		&models.TransactionOutput{},
		&models.Network{},
		&models.Advertisement{},
		&models.Setting{},
	)
	if err != nil {
		log.Fatalf("Failed to auto-migrate: %v", err)
	}

	// Ensure price columns exist (manual migration helper for some PostgreSQL environments)
	DB.Exec("ALTER TABLE networks ADD COLUMN IF NOT EXISTS current_price float8 DEFAULT 0")
	DB.Exec("ALTER TABLE networks ADD COLUMN IF NOT EXISTS price_change_24h float8 DEFAULT 0")

	// Ensure counter cache columns exist and backfill if needed
	DB.Exec("ALTER TABLE networks ADD COLUMN IF NOT EXISTS block_count int8 DEFAULT 0")
	DB.Exec("ALTER TABLE networks ADD COLUMN IF NOT EXISTS tx_count int8 DEFAULT 0")
	DB.Exec("ALTER TABLE networks ADD COLUMN IF NOT EXISTS addr_count int8 DEFAULT 0")
	DB.Exec("ALTER TABLE networks ADD COLUMN IF NOT EXISTS circulating_supply int8 DEFAULT 0")
	backfillNetworkCounters(DB)

	// Seed initial networks if empty
	SeedNetworks()
	// Seed initial settings if empty
	SeedSettings()

	log.Println("Database initialized successfully with migrations")
	return DB
}

// migrateColumnToSatoshi safely converts a column from string/float to bigint satoshis.
// It checks the current column type first — if already bigint, it skips conversion entirely.
func migrateColumnToSatoshi(database *gorm.DB, table, column string) {
	var colType string
	row := database.Raw(
		"SELECT data_type FROM information_schema.columns WHERE table_name = ? AND column_name = ?",
		table, column,
	).Row()

	if row == nil {
		return // Table/column doesn't exist yet — AutoMigrate will create it
	}

	err := row.Scan(&colType)
	if err != nil {
		log.Printf("[Migration] Table %s.%s not found, skipping migration (will be created by AutoMigrate)", table, column)
		return
	}

	if colType == "bigint" {
		// Already converted — just ensure no NULLs remain
		database.Exec(fmt.Sprintf("UPDATE %s SET %s = 0 WHERE %s IS NULL", table, column, column))
		return
	}

	log.Printf("[Migration] Converting %s.%s from %s to bigint (satoshis)", table, column, colType)

	// Step 1: Convert to numeric first (handles string values safely)
	database.Exec(fmt.Sprintf("ALTER TABLE %s ALTER COLUMN %s TYPE numeric USING (NULLIF(%s::text, '')::numeric)", table, column, column))

	// Step 2: Convert to bigint with satoshi multiplication
	database.Exec(fmt.Sprintf("ALTER TABLE %s ALTER COLUMN %s TYPE bigint USING (%s * 100000000)::bigint", table, column, column))

	// Step 3: Set NULLs to 0
	database.Exec(fmt.Sprintf("UPDATE %s SET %s = 0 WHERE %s IS NULL", table, column, column))

	log.Printf("[Migration] Successfully converted %s.%s to bigint", table, column)
}

// backfillNetworkCounters populates the cached counter columns from existing data.
// This is a one-time migration that runs on startup if any counter is still zero.
func backfillNetworkCounters(database *gorm.DB) {
	var networks []models.Network
	database.Find(&networks)

	for _, net := range networks {
		// Skip if already backfilled (block_count > 0)
		if net.BlockCount > 0 {
			continue
		}

		log.Printf("[Migration] Backfilling counters for %s...", net.Symbol)

		var blockCount, txCount, addrCount, circSupply int64
		database.Model(&models.Block{}).Where("network = ?", net.Symbol).Count(&blockCount)
		database.Model(&models.Transaction{}).Where("network = ?", net.Symbol).Count(&txCount)
		database.Model(&models.Address{}).Where("network = ?", net.Symbol).Count(&addrCount)
		database.Model(&models.Address{}).Where("network = ?", net.Symbol).
			Select("COALESCE(SUM(balance), 0)").Row().Scan(&circSupply)

		database.Model(&net).Updates(map[string]interface{}{
			"block_count":        blockCount,
			"tx_count":           txCount,
			"addr_count":         addrCount,
			"circulating_supply": circSupply,
		})

		log.Printf("[Migration] %s backfilled: blocks=%d txs=%d addrs=%d supply=%d",
			net.Symbol, blockCount, txCount, addrCount, circSupply)
	}
}

func SeedNetworks() {
	config.LoadConfig()

	// 1. Ensure all coins in COINS list exist in DB
	for _, symbol := range config.AppConfig.Coins {
		var net models.Network
		DB.Where("symbol = ?", symbol).First(&net)

		rpc := config.AppConfig.GetRPC(symbol)

		networkData := models.Network{
			Name:        strings.ToUpper(symbol),
			Symbol:      symbol,
			CoinName:    strings.ToUpper(symbol),
			Icon:        "🪙",
			Color:       "#F7931A",
			Decimals:    8,
			RpcHost:     rpc.Host,
			RpcPort:     rpc.Port,
			RpcUser:     rpc.User,
			RpcPass:     rpc.Pass,
			IsEnabled:   true,
			Description: fmt.Sprintf("%s is a peer-to-peer electronic cash system.", strings.ToUpper(symbol)),
		}

		// Apply default profiles for known coins to save manual setup time
		loweredSymbol := strings.ToLower(symbol)
		if loweredSymbol == "bc2" {
			networkData.Symbol = "BC2" // Force uppercase for BitcoinII
			networkData.Name = "BitcoinII"
			networkData.CoinName = "BC2"
			networkData.Description = "BitcoinII (BC2) is a next-generation peer-to-peer electronic cash system based on SHA-256."
			networkData.LogoURL = "https://bitcoinii.org/images/logo.png"
			networkData.Color = "#F7931A"
			networkData.Algorithm = "SHA-256"
			networkData.BlockTimeSecs = 600
			networkData.BlockReward = 50.0
			networkData.Website = "https://bitcoinii.org"
			networkData.Github = "https://github.com/BitcoinII/BitcoinII"
			networkData.Twitter = "https://twitter.com/BitcoinII"
			networkData.PriceAPIURL = "https://api.coingecko.com/api/v3/simple/price?ids=bitcoinii&vs_currencies=usd&include_24hr_change=true"
		} else if loweredSymbol == "wjk" {
			networkData.Symbol = "WJK" // Force uppercase for Wojakcoin
			networkData.Name = "Wojakcoin"
			networkData.CoinName = "WJK"
			networkData.Description = "A peer to peer meme currency serving the internet community, created 2017 and revived 2025."
			networkData.LogoURL = "https://wojakcoin.cash/wojak-logo.png"
			networkData.Color = "#F7931A"
			networkData.Algorithm = "SHA-256"
			networkData.BlockTimeSecs = 120
			networkData.BlockReward = 100.0
			networkData.Website = "https://wojakcoin.cash/"
			networkData.Github = "https://github.com/WojakCoinProj/wojakcore"
			networkData.Twitter = "https://x.com/wojakcoin2017"
			networkData.Telegram = "https://t.me/wojakcoin2017"
		}

		if net.ID == 0 {
			DB.Create(&networkData)
			log.Printf("[Seeder] Created new network: %s", symbol)
		}
	}

}

func SeedSettings() {
	defaultSettings := map[string]string{
		"site_name":           "Kryptokyng Multi-Chain Explorer",
		"site_tag":            "Kryptokyng Blockchain Explorer",
		"site_description":    "Kryptokyng blockchain explorer for BC2, WJK, and other networks. Track blocks, transactions, and addresses in real-time.",
		"site_keywords":       "kryptokyng, blockchain, explorer, bitcoinii, bc2, wojakcoin, wjk, crypto, tracker",
		"favicon_url":         "/favicon.ico",
		"og_image_url":        "",
		"google_analytics_id": "",
	}

	for key, value := range defaultSettings {
		var setting models.Setting
		if err := DB.Where("key = ?", key).First(&setting).Error; err != nil {
			DB.Create(&models.Setting{Key: key, Value: value})
			log.Printf("[Seeder] Created default setting: %s", key)
			continue
		}

		needsUpdate := setting.Value == "" || strings.Contains(strings.ToLower(setting.Value), "heroichashers") || setting.Value != value
		if needsUpdate {
			DB.Model(&setting).Update("value", value)
			log.Printf("[Seeder] Updated existing setting: %s", key)
		}
	}
}
