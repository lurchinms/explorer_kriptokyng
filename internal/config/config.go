package config

import (
	"log"
	"os"
	"strings"

	"github.com/joho/godotenv"
)

type RPCConfig struct {
	User string
	Pass string
	Host string
	Port string
}

type Config struct {
	Port           string
	DBHost         string
	DBUser         string
	DBPassword     string
	DBName         string
	DBPort         string
	Coins          []string
	DefaultNetwork string
	AdminPassword  string
}

var AppConfig *Config

func LoadConfig() {
	_ = godotenv.Load("../.env")
	_ = godotenv.Load()

	coinsStr := getEnv("COINS", "BC2")
	var coins []string
	if coinsStr != "" {
		coins = splitComma(coinsStr)
	}

	AppConfig = &Config{
		Port:           getEnv("PORT", "8080"),
		DBHost:         getEnv("DB_HOST", "localhost"),
		DBUser:         getEnv("DB_USER", "postgres"),
		DBPassword:     getEnv("DB_PASSWORD", ""),
		DBName:         getEnv("DB_NAME", "BLOCKEXPLORER2"),
		DBPort:         getEnv("DB_PORT", "5432"),
		DefaultNetwork: getEnv("DEFAULT_NETWORK", "BC2"),
		Coins:          coins,
		AdminPassword:  getEnv("ADMIN_PASSWORD", ""),
	}

	if AppConfig.DBPassword == "" {
		log.Println("WARNING: DB_PASSWORD is not set")
	}
	if AppConfig.AdminPassword == "" {
		log.Println("WARNING: ADMIN_PASSWORD is not set, admin access is disabled")
	}

	log.Printf("Configuration loaded. Enabled coins: %v", AppConfig.Coins)
}

func (c *Config) GetRPC(coin string) RPCConfig {
	prefix := strings.ToUpper(coin) + "_RPC_"
	return RPCConfig{
		User: getEnv(prefix+"USER", "mcorerpc"),
		Pass: getEnv(prefix+"PASS", ""),
		Host: getEnv(prefix+"URL", "127.0.0.1"),
		Port: getEnv(prefix+"PORT", "8332"),
	}
}

func splitComma(s string) []string {
	if s == "" {
		return []string{}
	}
	parts := strings.Split(s, ",")
	var result []string
	for _, p := range parts {
		trimmed := strings.ToUpper(strings.TrimSpace(p))
		if trimmed != "" {
			result = append(result, trimmed)
		}
	}
	return result
}

func getEnv(key, fallback string) string {
	if value, ok := os.LookupEnv(key); ok {
		return value
	}
	return fallback
}
