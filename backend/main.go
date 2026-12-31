package main

import (
	"bufio"
	"encoding/hex"
	"flag"
	"fmt"
	"log"
	"math"
	"net/http"
	"os"
	"os/exec"
	"runtime"
	"sort"
	"strconv"
	"sync"
	"time"
	"path/filepath"
	"strings"

	"btc-explorer/backend/internal/blockchain"
	"btc-explorer/backend/internal/config"
	"btc-explorer/backend/internal/db"
	"btc-explorer/backend/internal/events"
	"btc-explorer/backend/internal/models"
	"btc-explorer/backend/internal/scanner"
	"btc-explorer/backend/internal/services"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// PaginatedResponse wraps paginated API responses with metadata.
type PaginatedResponse struct {
	Data interface{} `json:"data"`
	Meta PaginationMeta `json:"meta"`
}

type PaginationMeta struct {
	Page       int   `json:"page"`
	Limit      int   `json:"limit"`
	Total      int64 `json:"total"`
	TotalPages int   `json:"total_pages"`
}

// satoshiToFloat converts satoshis to a display float string.
func satoshiToFloat(sat int64, decimals int) string {
	if decimals == 0 {
		decimals = 8
	}
	divisor := math.Pow10(decimals)
	return fmt.Sprintf("%.*f", decimals, float64(sat)/divisor)
}

func getPaginationParams(c *gin.Context, defaultLimit int) (int, int, int) {
	page := 1
	limit := defaultLimit
	if p, err := strconv.Atoi(c.DefaultQuery("page", "1")); err == nil && p > 0 {
		page = p
	}
	if l, err := strconv.Atoi(c.DefaultQuery("limit", strconv.Itoa(defaultLimit))); err == nil && l > 0 && l <= 100 {
		limit = l
	}
	offset := (page - 1) * limit
	return page, limit, offset
}

func getExactNetworkSymbol(c *gin.Context) string {
	requested := c.Param("network")
	var net models.Network
	db.DB.Where("LOWER(symbol) = LOWER(?)", requested).First(&net)
	if net.ID != 0 {
		return net.Symbol
	}
	return requested
}

func main() {
	// Initialize Config
	config.LoadConfig()

	// Initialize Database
	db.InitDB()

	// Initialize Dynamic Multi-Chain RPC
	rpc := blockchain.NewMultiChainClient()

	// CLI Flags for Manual Re-indexing
	reindexCmd := flag.Bool("reindex", false, "Enable manual re-indexing) mode")
	networkFlag := flag.String("network", "bc2", "Network to re-index")
	fromFlag := flag.Int64("from", 0, "Start block")
	toFlag := flag.Int64("to", 0, "End block")
	flag.Parse()

	if *reindexCmd {
		var net models.Network
		db.DB.Where("symbol = ?", *networkFlag).First(&net)
		if net.ID != 0 {
			rpc.RegisterNetwork(net)
			handleManualReindex(rpc, *networkFlag, *fromFlag, *toFlag)
		}
		os.Exit(0)
	}

	// Initialize Dynamic Scanner
	s := scanner.NewScanner(rpc)
	s.Start()

	// Initialize Price Fetcher
	pf := services.NewPriceFetcher()
	pf.Start()

	// Initialize News Service
	services.GetNewsService()

	// Use gin.New() instead of gin.Default() to disable the spammy HTTP access logger
	r := gin.New()
	r.Use(gin.Recovery())

	// CORS Setup
	r.Use(cors.New(cors.Config{
		AllowOrigins: []string{
			"http://localhost:3000",
			"http://127.0.0.1:3000",
			"https://explorer.kriptokyng.com",
			"https://www.explorer.kriptokyng.com",
			"https://kriptokyng.com",
			"https://www.kriptokyng.com",
		},
		AllowMethods:     []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Accept", "Authorization", "X-Admin-Token"},
		AllowCredentials: true,
	}))

	r.Use(gin.Recovery())

	// --- Static Files ---
	r.Static("/api/uploads", "./uploads")


	// --- Health Check ---
	r.GET("/api/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok", "version": "2.0.0"})
	})

	// --- SSE Live Updates ---
	r.GET("/api/:network/events", func(c *gin.Context) {
		network := getExactNetworkSymbol(c)

		c.Writer.Header().Set("Content-Type", "text/event-stream")
		c.Writer.Header().Set("Cache-Control", "no-cache")
		c.Writer.Header().Set("Connection", "keep-alive")
		c.Writer.Header().Set("X-Accel-Buffering", "no")

		ch := events.DefaultHub.Subscribe(network)
		defer events.DefaultHub.Unsubscribe(network, ch)

		ctx := c.Request.Context()
		for {
			select {
			case <-ctx.Done():
				return
			case data := <-ch:
				fmt.Fprintf(c.Writer, "data: %s\n\n", data)
				c.Writer.Flush()
			}
		}
	})

	// --- News Endpoint ---
	r.GET("/api/news", func(c *gin.Context) {
		items := services.GetNewsService().GetItems()
		c.JSON(http.StatusOK, items)
	})

	// --- Coins Listing Endpoint ---
	r.GET("/api/coins", func(c *gin.Context) {
		var networks []models.Network
		db.DB.Where("is_enabled = ?", true).Find(&networks)

		type CoinResponse struct {
			ID          uint   `json:"id"`
			Name        string `json:"name"`
			Symbol      string `json:"symbol"`
			CoinName    string `json:"coin_name"`
			Icon        string `json:"icon"`
			Color       string `json:"color"`
			Decimals    int    `json:"decimals"`
			IsEnabled   bool   `json:"is_enabled"`
			LastHeight  int64  `json:"last_height"`
			Description string `json:"description"`
			Website     string `json:"website"`
			LogoURL     string `json:"logo_url"`
			GitHub      string `json:"github"`
			Twitter     string `json:"twitter"`
			Discord     string `json:"discord"`
			Telegram    string `json:"telegram"`
			PriceAPIURL string `json:"price_api_url"`
			CurrentPrice float64 `json:"current_price"`
			PriceChange24h float64 `json:"price_change_24h"`
			Algorithm   string `json:"algorithm"`
			BlockTimeSecs int  `json:"block_time_seconds"`
			BlockReward float64 `json:"block_reward"`
			BlockCount  int64  `json:"block_count"`
			TxCount     int64  `json:"tx_count"`
			AddrCount   int64  `json:"addr_count"`
			CirculatingSupply int64 `json:"circulating_supply"`
		}

		var coins []CoinResponse
		for _, net := range networks {
			coins = append(coins, CoinResponse{
				ID:          net.ID,
				Name:        net.Name,
				Symbol:      net.Symbol,
				CoinName:    net.CoinName,
				Icon:        net.Icon,
				Color:       net.Color,
				Decimals:    net.Decimals,
				IsEnabled:   net.IsEnabled,
				LastHeight:  net.LastHeight,
				Description: net.Description,
				Website:     net.Website,
				LogoURL:     net.LogoURL,
				GitHub:      net.Github,
				Twitter:     net.Twitter,
				Discord:     net.Discord,
				Telegram:    net.Telegram,
				PriceAPIURL: net.PriceAPIURL,
				CurrentPrice: net.CurrentPrice,
				PriceChange24h: net.PriceChange24h,
				Algorithm:   net.Algorithm,
				BlockTimeSecs: net.BlockTimeSecs,
				BlockReward: net.BlockReward,
				BlockCount:  net.BlockCount,
				TxCount:     net.TxCount,
				AddrCount:   net.AddrCount,
				CirculatingSupply: net.CirculatingSupply,
			})
		}
		c.JSON(http.StatusOK, coins)
	})

	// --- Public Multi-Chain API ---
	networkGroup := r.Group("/api/:network")
	{
		// Chain Stats
		networkGroup.GET("/stats", func(c *gin.Context) {
			network := getExactNetworkSymbol(c)

			var net models.Network
			db.DB.Where("symbol = ?", network).First(&net)
			if net.ID == 0 {
				c.JSON(http.StatusNotFound, gin.H{"error": "Network not found"})
				return
			}

			var latestBlock models.Block
			db.DB.Where("network = ?", network).Order("number desc").First(&latestBlock)

			c.JSON(http.StatusOK, gin.H{
				"network":           toPublicNetwork(net),
				"indexed_blocks":    net.BlockCount,
				"indexed_txs":       net.TxCount,
				"indexed_addresses": net.AddrCount,
				"latest_height":     latestBlock.Number,
				"latest_hash":       latestBlock.Hash,
				"latest_timestamp":  latestBlock.Timestamp,
			})
		})

		// Blocks list with pagination
		networkGroup.GET("/blocks", func(c *gin.Context) {
			network := getExactNetworkSymbol(c)
			page, limit, offset := getPaginationParams(c, 20)

			var net models.Network
			db.DB.Where("symbol = ?", network).First(&net)
			total := net.BlockCount

			var blocks []models.Block
			db.DB.Where("network = ?", network).
				Order("number desc").Limit(limit).Offset(offset).Find(&blocks)

			totalPages := int(math.Ceil(float64(total) / float64(limit)))

			c.JSON(http.StatusOK, PaginatedResponse{
				Data: blocks,
				Meta: PaginationMeta{
					Page:       page,
					Limit:      limit,
					Total:      total,
					TotalPages: totalPages,
				},
			})
		})

		// Transactions list with pagination
		networkGroup.GET("/txs", func(c *gin.Context) {
			network := getExactNetworkSymbol(c)
			page, limit, offset := getPaginationParams(c, 50)

			var net models.Network
			db.DB.Where("symbol = ?", network).First(&net)
			total := net.TxCount

			var txs []models.Transaction
			result := db.DB.Where("network = ?", network).
				Order("id desc").Limit(limit).Offset(offset).Find(&txs)
			if result.Error != nil {
				log.Printf("GORM Error fetching %s txs: %v", network, result.Error)
				c.JSON(http.StatusInternalServerError, gin.H{"error": result.Error.Error()})
				return
			}

			totalPages := int(math.Ceil(float64(total) / float64(limit)))

			c.JSON(http.StatusOK, PaginatedResponse{
				Data: txs,
				Meta: PaginationMeta{
					Page:       page,
					Limit:      limit,
					Total:      total,
					TotalPages: totalPages,
				},
			})
		})

		// Block detail (by height or hash)
		networkGroup.GET("/block/:id", func(c *gin.Context) {
			network := getExactNetworkSymbol(c)
			id := c.Param("id")
			var block models.Block

			var result *gorm.DB
			// Try parsing as block height first
			if num, err := strconv.ParseInt(id, 10, 64); err == nil {
				result = db.DB.Preload("Transactions").
					Where("network = ? AND number = ?", network, num).First(&block)
			} else {
				// Fallback to hash lookup
				result = db.DB.Preload("Transactions").
					Where("network = ? AND hash = ?", network, id).First(&block)
			}

			if result.Error != nil {
				c.JSON(http.StatusNotFound, gin.H{"error": "Block not found"})
				return
			}

			// --- Miner Identification ---
			minerInfo := identifyMiner(network, block, rpc)

			c.JSON(http.StatusOK, gin.H{
				"id":           block.ID,
				"number":       block.Number,
				"hash":         block.Hash,
				"parent_hash":  block.ParentHash,
				"merkle_root":  block.MerkleRoot,
				"timestamp":    block.Timestamp,
				"size":         block.Size,
				"weight":       block.Weight,
				"version":      block.Version,
				"bits":         block.Bits,
				"nonce":        block.Nonce,
				"difficulty":   block.Difficulty,
				"tx_count":     block.TxCount,
				"network":      block.Network,
				"is_indexed":   block.IsIndexed,
				"transactions": block.Transactions,
				"miner":        minerInfo,
			})
		})

		// Transaction detail
		networkGroup.GET("/tx/:hash", func(c *gin.Context) {
			network := getExactNetworkSymbol(c)
			hash := c.Param("hash")
			var tx models.Transaction
			result := db.DB.Preload("Inputs").Preload("Outputs").
				Where("network = ? AND hash = ?", network, hash).First(&tx)
			if result.Error != nil {
				c.JSON(http.StatusNotFound, gin.H{"error": "Transaction not found"})
				return
			}

			// --- OP_RETURN Data Decoding ---
			var opReturnData []gin.H
			var coinbaseScript string
			if tx.Outputs != nil {
				for _, out := range tx.Outputs {
					if out.ScriptType == "nulldata" && out.Value == 0 {
						// Fetch the raw scriptPubKey hex for this output via RPC
						decodedText := decodeOpReturnFromRPC(network, tx.Hash, out.VoutIndex, rpc)
						if decodedText != "" {
							opReturnData = append(opReturnData, gin.H{
								"vout_index": out.VoutIndex,
								"decoded":    decodedText,
							})
						}
					}
				}
			}

			// If coinbase, extract the coinbase scriptsig text
			if tx.IsCoinbase && tx.Inputs != nil && len(tx.Inputs) > 0 {
				coinbaseScript = decodeCoinbaseText(tx.Inputs[0].ScriptSig)
			}

			c.JSON(http.StatusOK, gin.H{
				"id":           tx.ID,
				"hash":         tx.Hash,
				"block_hash":   tx.BlockHash,
				"block_height": tx.BlockHeight,
				"timestamp":    tx.Timestamp,
				"fee":          tx.Fee,
				"total_input":  tx.TotalInput,
				"total_output": tx.TotalOutput,
				"is_coinbase":  tx.IsCoinbase,
				"size":         tx.Size,
				"weight":       tx.Weight,
				"version":      tx.Version,
				"network":      tx.Network,
				"input_count":  tx.InputCount,
				"output_count": tx.OutputCount,
				"inputs":       tx.Inputs,
				"outputs":      tx.Outputs,
				"op_return_data":  opReturnData,
				"coinbase_text":   coinbaseScript,
			})
		})

		// Address detail with transaction history
		networkGroup.GET("/address/:address", func(c *gin.Context) {
			network := getExactNetworkSymbol(c)
			addressStr := c.Param("address")
			page, limit, offset := getPaginationParams(c, 50)

			var addr models.Address
			result := db.DB.Where("network = ? AND address = ?", network, addressStr).First(&addr)
			if result.Error != nil {
				c.JSON(http.StatusNotFound, gin.H{"error": "Address not found"})
				return
			}

			// Get total count for pagination using subqueries (fast with indexed composite keys)
			var totalOutputs, totalInputs int64
			db.DB.Model(&models.TransactionOutput{}).Where("network = ? AND address = ?", network, addressStr).Count(&totalOutputs)
			db.DB.Model(&models.TransactionInput{}).Where("network = ? AND address = ?", network, addressStr).Count(&totalInputs)
			total := totalOutputs + totalInputs

			// Database-level paginated UNION query to avoid loading all rows into memory.
			// Inputs and outputs have independent ID sequences, so their IDs can't be
			// compared with each other: order by the transaction's block instead.
			type HistoryEntry struct {
				ID        uint   `json:"-"`
				TxHash    string `json:"tx_hash"`
				Value     int64  `json:"value"`
				Direction string `json:"direction"` // "in" or "out"
				VoutIndex uint32 `json:"vout_index,omitempty"`
				IsSpent   bool   `json:"is_spent,omitempty"`
				SpentBy   string `json:"spent_by_tx_hash,omitempty"`
			}

			var history []HistoryEntry
			unionSQL := `
				SELECT combined.id, combined.tx_hash, value, direction, vout_index, is_spent, spent_by_tx_hash
				FROM (
					(SELECT id, tx_hash, value, 'in' AS direction, vout_index, is_spent, spent_by_tx_hash
					 FROM transaction_outputs
					 WHERE network = ? AND address = ?)
					UNION ALL
					(SELECT id, tx_hash, value, 'out' AS direction, CAST(0 AS int) AS vout_index, CAST(false AS boolean) AS is_spent, CAST('' AS text) AS spent_by_tx_hash
					 FROM transaction_inputs
					 WHERE network = ? AND address = ?)
				) AS combined
				LEFT JOIN transactions t ON t.hash = combined.tx_hash AND t.network = ?
				ORDER BY t.block_height DESC NULLS LAST, t.id DESC, direction DESC, combined.id DESC
				LIMIT ? OFFSET ?`

			db.DB.Raw(unionSQL,
				network, addressStr,
				network, addressStr,
				network,
				limit, offset,
			).Scan(&history)

			totalPages := int(math.Ceil(float64(total) / float64(limit)))

			c.JSON(http.StatusOK, gin.H{
				"address": addr,
				"history": history,
				"meta": PaginationMeta{
					Page:       page,
					Limit:      limit,
					Total:      total,
					TotalPages: totalPages,
				},
			})
		})

		// Address stats and chart data
		networkGroup.GET("/address/:address/stats", func(c *gin.Context) {
			network := getExactNetworkSymbol(c)
			addressStr := c.Param("address")

			interval := c.DefaultQuery("interval", "monthly")

			var addr models.Address
			result := db.DB.Where("network = ? AND address = ?", network, addressStr).First(&addr)
			if result.Error != nil {
				c.JSON(http.StatusNotFound, gin.H{"error": "Address not found"})
				return
			}

			type TxEvent struct {
				Timestamp int64 `json:"timestamp"`
				Value     int64 `json:"value"`
				Type      string `json:"type"`
			}
			var events []TxEvent

			var outputs []struct {
				Value     int64
				Timestamp int64
			}
			db.DB.Table("transaction_outputs").
				Select("transaction_outputs.value, transactions.timestamp").
				Joins("left join transactions on transactions.hash = transaction_outputs.tx_hash").
				Where("transaction_outputs.network = ? AND transaction_outputs.address = ?", network, addressStr).
				Scan(&outputs)

			for _, o := range outputs {
				events = append(events, TxEvent{Timestamp: o.Timestamp, Value: o.Value, Type: "credit"})
			}

			var inputs []struct {
				Value     int64
				Timestamp int64
			}
			db.DB.Table("transaction_inputs").
				Select("transaction_inputs.value, transactions.timestamp").
				Joins("left join transactions on transactions.hash = transaction_inputs.tx_hash").
				Where("transaction_inputs.network = ? AND transaction_inputs.address = ?", network, addressStr).
				Scan(&inputs)

			for _, i := range inputs {
				events = append(events, TxEvent{Timestamp: i.Timestamp, Value: i.Value, Type: "debit"})
			}

			sort.Slice(events, func(i, j int) bool {
				return events[i].Timestamp < events[j].Timestamp
			})

			// Aggregate by interval
			type IntervalStats struct {
				Balance   int64
				Credit    int64
				Debit     int64
				Timestamp int64
			}
			statsMap := make(map[string]*IntervalStats)
			var keys []string

			var currentBalance int64 = 0
			var ath int64 = 0

			for _, e := range events {
				if e.Type == "credit" {
					currentBalance += e.Value
				} else {
					currentBalance -= e.Value
				}
				if currentBalance > ath {
					ath = currentBalance
				}

				t := time.Unix(e.Timestamp, 0)
				var key string
				var startTS int64
				if interval == "weekly" {
					year, week := t.ISOWeek()
					key = fmt.Sprintf("%04d-W%02d", year, week)
					startTS = e.Timestamp
				} else {
					key = t.Format("2006-01")
					startTS = time.Date(t.Year(), t.Month(), 1, 0, 0, 0, 0, t.Location()).Unix()
				}

				if _, ok := statsMap[key]; !ok {
					statsMap[key] = &IntervalStats{Timestamp: startTS}
					keys = append(keys, key)
				}

				statsMap[key].Balance = currentBalance
				if e.Type == "credit" {
					statsMap[key].Credit += e.Value
				} else {
					statsMap[key].Debit += e.Value
				}
			}

			sort.Strings(keys)

			type DataPoint struct {
				Timestamp int64 `json:"timestamp"`
				Balance   int64 `json:"balance"`
				Credit    int64 `json:"credit"`
				Debit     int64 `json:"debit"`
			}
			var chartData []DataPoint
			for _, k := range keys {
				chartData = append(chartData, DataPoint{
					Timestamp: statsMap[k].Timestamp,
					Balance:   statsMap[k].Balance,
					Credit:    statsMap[k].Credit,
					Debit:     statsMap[k].Debit,
				})
			}

			c.JSON(http.StatusOK, gin.H{
				"address": addr.Address,
				"balance": addr.Balance,
				"total_received": addr.TotalReceived,
				"total_sent": addr.TotalSent,
				"ath_balance": ath,
				"chart_data": chartData,
			})
		})

		// Rich list
		networkGroup.GET("/richlist", func(c *gin.Context) {
			network := getExactNetworkSymbol(c)
			page, limit, offset := getPaginationParams(c, 100)

			var total int64
			db.DB.Model(&models.Address{}).Where("network = ?", network).Count(&total)

			var addresses []models.Address
			db.DB.Where("network = ?", network).
				Order("balance desc").Limit(limit).Offset(offset).Find(&addresses)

			totalPages := int(math.Ceil(float64(total) / float64(limit)))

			c.JSON(http.StatusOK, PaginatedResponse{
				Data: addresses,
				Meta: PaginationMeta{
					Page:       page,
					Limit:      limit,
					Total:      total,
					TotalPages: totalPages,
				},
			})
		})

		// --- Network Analytics (difficulty, tx volume over time from indexed data) ---
		networkGroup.GET("/analytics", func(c *gin.Context) {
			network := getExactNetworkSymbol(c)
			days := 30
			if d, err := strconv.Atoi(c.DefaultQuery("days", "30")); err == nil && d > 0 && d <= 365 {
				days = d
			}

			// Use the latest block timestamp as reference, not server time
			// (the chain data might be from the past if still syncing)
			var maxTS int64
			db.DB.Model(&models.Block{}).Where("network = ?", network).Select("COALESCE(MAX(timestamp),0)").Row().Scan(&maxTS)
			if maxTS == 0 {
				maxTS = time.Now().Unix()
			}
			sinceTS := maxTS - int64(days*86400)

			// Difficulty over time (sample from blocks)
			type DiffPoint struct {
				Number     int64   `json:"number"`
				Timestamp  int64   `json:"timestamp"`
				Difficulty float64 `json:"difficulty"`
			}
			var diffPoints []DiffPoint
			db.DB.Model(&models.Block{}).
				Select("number, timestamp, difficulty").
				Where("network = ? AND timestamp >= ?", network, sinceTS).
				Order("number ASC").
				Find(&diffPoints)

			// Sample every Nth point to keep response manageable
			maxPoints := 200
			var sampledDiff []DiffPoint
			if len(diffPoints) > maxPoints {
				step := len(diffPoints) / maxPoints
				for i := 0; i < len(diffPoints); i += step {
					sampledDiff = append(sampledDiff, diffPoints[i])
				}
			} else {
				sampledDiff = diffPoints
			}

			// Daily transaction volume
			type DailyVolume struct {
				Day      string `json:"day"`
				TxCount  int64  `json:"tx_count"`
				Volume   int64  `json:"volume"`
			}
			var dailyVolume []DailyVolume
			db.DB.Model(&models.Transaction{}).
				Select("TO_CHAR(TO_TIMESTAMP(timestamp), 'YYYY-MM-DD') as day, COUNT(*) as tx_count, COALESCE(SUM(total_output),0) as volume").
				Where("network = ? AND timestamp >= ?", network, sinceTS).
				Group("day").Order("day ASC").
				Find(&dailyVolume)

			// Daily block count & average block time
			type DailyBlocks struct {
				Day       string  `json:"day"`
				Count     int64   `json:"count"`
				AvgDiff   float64 `json:"avg_difficulty"`
			}
			var dailyBlocks []DailyBlocks
			db.DB.Model(&models.Block{}).
				Select("TO_CHAR(TO_TIMESTAMP(timestamp), 'YYYY-MM-DD') as day, COUNT(*) as count, AVG(difficulty) as avg_diff").
				Where("network = ? AND timestamp >= ?", network, sinceTS).
				Group("day").Order("day ASC").
				Find(&dailyBlocks)

			c.JSON(http.StatusOK, gin.H{
				"difficulty_chart":  sampledDiff,
				"daily_volume":      dailyVolume,
				"daily_blocks":      dailyBlocks,
				"period_days":       days,
			})
		})

		// --- Mempool (live unconfirmed transactions) ---
		networkGroup.GET("/mempool", func(c *gin.Context) {
			network := getExactNetworkSymbol(c)

			txids, err := rpc.GetRawMempool(network)
			if err != nil {
				c.JSON(http.StatusOK, gin.H{"count": 0, "transactions": []interface{}{}, "error": err.Error()})
				return
			}

			type MempoolTx struct {
				Hash    string  `json:"hash"`
				Size    float64 `json:"size"`
				Fee     float64 `json:"fee"`
				Time    float64 `json:"time"`
			}

			var mempoolTxs []MempoolTx
			limit := 50
			for i, txid := range txids {
				if i >= limit {
					break
				}
				entry, err := rpc.GetMempoolEntry(network, txid)
				if err != nil {
					continue
				}
				mt := MempoolTx{Hash: txid}
				if v, ok := entry["size"].(float64); ok {
					mt.Size = v
				}
				if v, ok := entry["fee"].(float64); ok {
					mt.Fee = v
				} else if v, ok := entry["fees"].(map[string]interface{}); ok {
					if base, ok := v["base"].(float64); ok {
						mt.Fee = base
					}
				}
				if v, ok := entry["time"].(float64); ok {
					mt.Time = v
				}
				mempoolTxs = append(mempoolTxs, mt)
			}

			c.JSON(http.StatusOK, gin.H{
				"count":        len(txids),
				"transactions": mempoolTxs,
			})
		})

		// --- Fee Estimator ---
		networkGroup.GET("/fee-estimate", func(c *gin.Context) {
			network := getExactNetworkSymbol(c)

			txids, err := rpc.GetRawMempool(network)
			if err != nil || len(txids) == 0 {
				// Fallback: estimate from last 10 blocks
				var avgFeePerByte float64
				db.DB.Model(&models.Transaction{}).
					Select("COALESCE(AVG(CASE WHEN size > 0 THEN CAST(fee AS FLOAT) / size ELSE 0 END), 1)").
					Joins("JOIN blocks ON blocks.hash = transactions.block_hash AND blocks.network = transactions.network").
					Where("transactions.network = ? AND transactions.is_coinbase = false AND transactions.fee > 0", network).
					Order("blocks.number DESC").Limit(500).
					Row().Scan(&avgFeePerByte)

				if avgFeePerByte < 1 {
					avgFeePerByte = 1
				}

				c.JSON(http.StatusOK, gin.H{
					"source":   "historical",
					"mempool_size": 0,
					"low":      gin.H{"sat_per_byte": math.Max(1, avgFeePerByte*0.5), "label": "Low Priority", "est_minutes": 60},
					"medium":   gin.H{"sat_per_byte": math.Max(1, avgFeePerByte), "label": "Medium Priority", "est_minutes": 30},
					"high":     gin.H{"sat_per_byte": math.Max(1, avgFeePerByte*2), "label": "High Priority", "est_minutes": 10},
				})
				return
			}

			// Analyze mempool fee rates
			var feeRates []float64
			for i, txid := range txids {
				if i >= 200 {
					break
				}
				entry, err := rpc.GetMempoolEntry(network, txid)
				if err != nil {
					continue
				}
				var fee, size float64
				if v, ok := entry["fee"].(float64); ok {
					fee = v * 1e8 // convert BTC to sat
				} else if v, ok := entry["fees"].(map[string]interface{}); ok {
					if base, ok := v["base"].(float64); ok {
						fee = base * 1e8
					}
				}
				if v, ok := entry["size"].(float64); ok {
					size = v
				} else if v, ok := entry["vsize"].(float64); ok {
					size = v
				}
				if fee > 0 && size > 0 {
					feeRates = append(feeRates, fee/size)
				}
			}

			if len(feeRates) == 0 {
				c.JSON(http.StatusOK, gin.H{
					"source":   "mempool",
					"mempool_size": len(txids),
					"low":      gin.H{"sat_per_byte": 1.0, "label": "Low Priority", "est_minutes": 60},
					"medium":   gin.H{"sat_per_byte": 1.0, "label": "Medium Priority", "est_minutes": 30},
					"high":     gin.H{"sat_per_byte": 1.0, "label": "High Priority", "est_minutes": 10},
				})
				return
			}

			sort.Float64s(feeRates)
			low := feeRates[len(feeRates)*10/100]   // 10th percentile
			med := feeRates[len(feeRates)*50/100]   // median
			high := feeRates[len(feeRates)*90/100]  // 90th percentile

			c.JSON(http.StatusOK, gin.H{
				"source":   "mempool",
				"mempool_size": len(txids),
				"low":      gin.H{"sat_per_byte": math.Max(1, low), "label": "Low Priority", "est_minutes": 60},
				"medium":   gin.H{"sat_per_byte": math.Max(1, med), "label": "Medium Priority", "est_minutes": 30},
				"high":     gin.H{"sat_per_byte": math.Max(1, high), "label": "High Priority", "est_minutes": 10},
			})
		})

		// --- Predictive Search ---
		networkGroup.GET("/search", func(c *gin.Context) {
			network := getExactNetworkSymbol(c)
			q := c.Query("q")
			if q == "" || len(q) < 2 {
				c.JSON(http.StatusOK, gin.H{"results": []interface{}{}})
				return
			}

			type SearchResult struct {
				Type  string `json:"type"`
				Value string `json:"value"`
				Label string `json:"label"`
			}
			var results []SearchResult

			// Check if it's a block number
			if num, err := strconv.ParseInt(q, 10, 64); err == nil {
				var block models.Block
				db.DB.Where("network = ? AND number = ?", network, num).First(&block)
				if block.ID != 0 {
					results = append(results, SearchResult{
						Type:  "block",
						Value: strconv.FormatInt(block.Number, 10),
						Label: fmt.Sprintf("Block #%d", block.Number),
					})
				}
			}

			// Search by tx hash prefix
			if len(q) >= 8 {
				var txs []models.Transaction
				db.DB.Where("network = ? AND hash LIKE ?", network, q+"%").Limit(5).Find(&txs)
				for _, tx := range txs {
					results = append(results, SearchResult{
						Type:  "transaction",
						Value: tx.Hash,
						Label: fmt.Sprintf("TX %s...%s", tx.Hash[:8], tx.Hash[len(tx.Hash)-8:]),
					})
				}
			}

			// Search by address prefix
			if len(q) >= 3 {
				var addrs []models.Address
				db.DB.Where("network = ? AND address LIKE ?", network, q+"%").Limit(5).Find(&addrs)
				for _, addr := range addrs {
					label := addr.Address
					if len(label) > 20 {
						label = label[:10] + "..." + label[len(label)-8:]
					}
					results = append(results, SearchResult{
						Type:  "address",
						Value: addr.Address,
						Label: label,
					})
				}
			}

			c.JSON(http.StatusOK, gin.H{"results": results})
		})
	}

	// --- Admin API (Password Protected) ---
	admin := r.Group("/api/admin")
	admin.Use(adminAuthMiddleware())
	{
		// Login check — returns 200 if the password is correct
		admin.GET("/ping", func(c *gin.Context) {
			c.JSON(http.StatusOK, gin.H{"status": "authenticated"})
		})

		admin.GET("/logs/stream", func(c *gin.Context) {
			c.Header("Content-Type", "text/event-stream")
			c.Header("Cache-Control", "no-cache")
			c.Header("Connection", "keep-alive")
			c.Header("X-Accel-Buffering", "no")

			cmd := exec.Command("journalctl", "-fu", "explorer.service", "-n", "100")
			stdout, err := cmd.StdoutPipe()
			if err != nil {
				c.AbortWithStatus(http.StatusInternalServerError)
				return
			}

			if err := cmd.Start(); err != nil {
				c.AbortWithStatus(http.StatusInternalServerError)
				return
			}

			defer func() {
				cmd.Process.Kill()
				cmd.Wait()
			}()

			scanner := bufio.NewScanner(stdout)
			clientGone := c.Request.Context().Done()

			for {
				select {
				case <-clientGone:
					return
				default:
					if scanner.Scan() {
						line := scanner.Text()
						fmt.Fprintf(c.Writer, "data: %s\n\n", line)
						c.Writer.Flush()
					} else {
						// Process finished or error
						return
					}
				}
			}
		})

		admin.GET("/networks", func(c *gin.Context) {
			var nets []models.Network
			db.DB.Find(&nets)
			c.JSON(http.StatusOK, nets)
		})

		admin.POST("/networks", func(c *gin.Context) {
			var net models.Network
			if err := c.ShouldBindJSON(&net); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
				return
			}
			if err := db.DB.Create(&net).Error; err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create network: " + err.Error()})
				return
			}
			c.JSON(http.StatusOK, net)
		})

		admin.PATCH("/networks/:id", func(c *gin.Context) {
			id := c.Param("id")
			var updates map[string]interface{}
			if err := c.ShouldBindJSON(&updates); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
				return
			}
			// Strip system/protected fields that GORM cannot update
			for _, key := range []string{"id", "created_at", "updated_at", "deleted_at", "last_height", "last_hash"} {
				delete(updates, key)
			}
			result := db.DB.Model(&models.Network{}).Where("id = ?", id).Updates(updates)
			if result.Error != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update network: " + result.Error.Error()})
				return
			}
			c.JSON(http.StatusOK, gin.H{"status": "updated", "rows": result.RowsAffected})
		})

		admin.DELETE("/networks/:id", func(c *gin.Context) {
			id := c.Param("id")
			if err := db.DB.Where("id = ?", id).Delete(&models.Network{}).Error; err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete network: " + err.Error()})
				return
			}
			c.JSON(http.StatusOK, gin.H{"status": "deleted"})
		})

		admin.GET("/stats", func(c *gin.Context) {
			// Use cached counters from networks table — instant, no COUNT queries
			var networks []models.Network
			db.DB.Find(&networks)

			var totalBlocks, totalTxs, totalAddrs, activeNets int64

			type NetworkStats struct {
				Symbol      string  `json:"symbol"`
				Name        string  `json:"name"`
				IsEnabled   bool    `json:"is_enabled"`
				LastHeight  int64   `json:"last_height"`
				BlockCount  int64   `json:"block_count"`
				TxCount     int64   `json:"tx_count"`
				AddrCount   int64   `json:"addr_count"`
				SyncPercent float64 `json:"sync_percent"`
			}

			// Fetch RPC heights in parallel for sync percent
			type rpcResult struct {
				symbol string
				height int64
			}
			rpcCh := make(chan rpcResult, len(networks))
			for _, net := range networks {
				if !net.IsEnabled {
					continue
				}
				activeNets++
				go func(symbol string) {
					h, err := rpc.GetLatestBlockCount(symbol)
					if err != nil {
						rpcCh <- rpcResult{symbol: symbol, height: 0}
						return
					}
					rpcCh <- rpcResult{symbol: symbol, height: h}
				}(net.Symbol)
			}

			// Collect RPC results with a timeout
			rpcHeights := make(map[string]int64)
			timeout := time.After(3 * time.Second)
			for i := 0; i < int(activeNets); i++ {
				select {
				case r := <-rpcCh:
					rpcHeights[r.symbol] = r.height
				case <-timeout:
					goto doneRPC
				}
			}
		doneRPC:

			var netStats []NetworkStats
			for _, net := range networks {
				totalBlocks += net.BlockCount
				totalTxs += net.TxCount
				totalAddrs += net.AddrCount

				syncPct := float64(0)
				if rpcH, ok := rpcHeights[net.Symbol]; ok && rpcH > 0 && net.LastHeight > 0 {
					syncPct = float64(net.LastHeight) / float64(rpcH) * 100
					if syncPct > 100 {
						syncPct = 100
					}
				}

				netStats = append(netStats, NetworkStats{
					Symbol:      net.Symbol,
					Name:        net.Name,
					IsEnabled:   net.IsEnabled,
					LastHeight:  net.LastHeight,
					BlockCount:  net.BlockCount,
					TxCount:     net.TxCount,
					AddrCount:   net.AddrCount,
					SyncPercent: syncPct,
				})
			}

			c.JSON(http.StatusOK, gin.H{
				"total_blocks":    totalBlocks,
				"total_txs":       totalTxs,
				"total_addresses": totalAddrs,
				"active_networks": activeNets,
				"networks":        netStats,
				"server":          getServerStats(),
			})
		})

		admin.POST("/reindex", func(c *gin.Context) {
			var req struct {
				Network string `json:"network"`
				From    int64  `json:"from"`
				To      int64  `json:"to"`
			}
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
				return
			}

			// Check if already reindexing this network
			reindexMu.Lock()
			if _, running := reindexStatus[req.Network]; running {
				reindexMu.Unlock()
				c.JSON(http.StatusConflict, gin.H{"error": "Reindex already in progress for " + req.Network})
				return
			}
			reindexStatus[req.Network] = &ReindexProgress{
				Network: req.Network, From: req.From, To: req.To,
				Current: req.From, StartedAt: time.Now(),
			}
			reindexMu.Unlock()

			go func() {
				var net models.Network
				db.DB.Where("symbol = ?", req.Network).First(&net)
				if net.ID != 0 {
					rpc.RegisterNetwork(net)
					handleManualReindex(rpc, req.Network, req.From, req.To)
				}
				reindexMu.Lock()
				delete(reindexStatus, req.Network)
				reindexMu.Unlock()
			}()

			c.JSON(http.StatusOK, gin.H{"status": "Re-indexing started", "from": req.From, "to": req.To})
		})

		// Reindex progress
		admin.GET("/reindex/status", func(c *gin.Context) {
			reindexMu.Lock()
			defer reindexMu.Unlock()
			result := make(map[string]interface{})
			for k, v := range reindexStatus {
				result[k] = gin.H{
					"network":    v.Network,
					"from":       v.From,
					"to":         v.To,
					"current":    v.Current,
					"started_at": v.StartedAt.Unix(),
					"elapsed_s":  time.Since(v.StartedAt).Seconds(),
					"percent":    float64(v.Current-v.From) / float64(v.To-v.From+1) * 100,
				}
			}
			c.JSON(http.StatusOK, result)
		})

		// Test RPC connectivity for a network
		admin.POST("/test-rpc", func(c *gin.Context) {
			var req struct {
				RpcHost string `json:"rpc_host"`
				RpcPort string `json:"rpc_port"`
				RpcUser string `json:"rpc_user"`
				RpcPass string `json:"rpc_pass"`
			}
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
				return
			}
			testNet := models.Network{
				Symbol: "_test", RpcHost: req.RpcHost, RpcPort: req.RpcPort,
				RpcUser: req.RpcUser, RpcPass: req.RpcPass, IsEnabled: true,
			}
			testRPC := blockchain.NewMultiChainClient()
			testRPC.RegisterNetwork(testNet)
			count, err := testRPC.GetLatestBlockCount("_test")
			if err != nil {
				c.JSON(http.StatusOK, gin.H{"success": false, "error": err.Error()})
				return
			}
			c.JSON(http.StatusOK, gin.H{"success": true, "block_count": count})
		})

		// Node health dashboard - get RPC node info for all networks
		admin.GET("/node-health", func(c *gin.Context) {
			var networks []models.Network
			db.DB.Where("is_enabled = ?", true).Find(&networks)

			type NodeHealth struct {
				Symbol      string      `json:"symbol"`
				Name        string      `json:"name"`
				RpcHost     string      `json:"rpc_host"`
				RpcPort     string      `json:"rpc_port"`
				Online      bool        `json:"online"`
				BlockHeight int64       `json:"block_height"`
				MiningInfo  interface{} `json:"mining_info"`
				NetworkInfo interface{} `json:"network_info"`
				PeerCount   int         `json:"peer_count"`
				Peers       interface{} `json:"peers"`
			}

			var nodes []NodeHealth
			for _, net := range networks {
				node := NodeHealth{
					Symbol:  net.Symbol,
					Name:    net.Name,
					RpcHost: net.RpcHost,
					RpcPort: net.RpcPort,
				}

				// Test connectivity
				height, err := rpc.GetLatestBlockCount(net.Symbol)
				if err != nil {
					node.Online = false
					nodes = append(nodes, node)
					continue
				}
				node.Online = true
				node.BlockHeight = height

				// Get mining info
				if miningInfo, err := rpc.GetMiningInfo(net.Symbol); err == nil {
					node.MiningInfo = miningInfo
				}

				// Get network info
				if networkInfo, err := rpc.GetNetworkInfo(net.Symbol); err == nil {
					node.NetworkInfo = networkInfo
				}

				// Get peer info
				if peers, err := rpc.GetPeerInfo(net.Symbol); err == nil {
					node.PeerCount = len(peers)
					// Slim down peer info to essential fields
					type SlimPeer struct {
						Addr      interface{} `json:"addr"`
						SubVer    interface{} `json:"subver"`
						Version   interface{} `json:"version"`
						ConnTime  interface{} `json:"conntime"`
						BytesSent interface{} `json:"bytessent"`
						BytesRecv interface{} `json:"bytesrecv"`
						Inbound   interface{} `json:"inbound"`
					}
					var slimPeers []SlimPeer
					for _, p := range peers {
						slimPeers = append(slimPeers, SlimPeer{
							Addr:      p["addr"],
							SubVer:    p["subver"],
							Version:   p["version"],
							ConnTime:  p["conntime"],
							BytesSent: p["bytessent"],
							BytesRecv: p["bytesrecv"],
							Inbound:   p["inbound"],
						})
					}
					node.Peers = slimPeers
				}

				nodes = append(nodes, node)
			}

			c.JSON(http.StatusOK, gin.H{"nodes": nodes})
		})

		// Wipe all indexed data for a single coin (blocks, txs, addresses)
		admin.POST("/wipe/:symbol", func(c *gin.Context) {
			symbol := c.Param("symbol")
			tx := db.DB.Begin()
			tx.Where("network = ?", symbol).Delete(&models.TransactionInput{})
			tx.Where("network = ?", symbol).Delete(&models.TransactionOutput{})
			tx.Where("network = ?", symbol).Delete(&models.Transaction{})
			tx.Where("network = ?", symbol).Delete(&models.Block{})
			tx.Where("network = ?", symbol).Delete(&models.Address{})
			tx.Model(&models.Network{}).Where("symbol = ?", symbol).Updates(map[string]interface{}{
				"last_height": 0, "last_hash": "",
			})
			tx.Commit()
			c.JSON(http.StatusOK, gin.H{"status": "wiped", "network": symbol})
		})

		// --- Advertisement Admin Routes ---
		admin.GET("/ads", func(c *gin.Context) {
			var ads []models.Advertisement
			db.DB.Order("placement ASC").Find(&ads)
			c.JSON(http.StatusOK, ads)
		})

		admin.POST("/ads", func(c *gin.Context) {
			var ad models.Advertisement
			if err := c.ShouldBindJSON(&ad); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
				return
			}
			if ad.Placement == "" {
				c.JSON(http.StatusBadRequest, gin.H{"error": "placement is required"})
				return
			}
			// Upsert: if placement already exists, update it
			var existing models.Advertisement
			if err := db.DB.Where("placement = ?", ad.Placement).First(&existing).Error; err == nil {
				db.DB.Model(&existing).Updates(map[string]interface{}{
					"name":      ad.Name,
					"ad_code":   ad.AdCode,
					"is_active": ad.IsActive,
				})
				c.JSON(http.StatusOK, existing)
				return
			}
			db.DB.Create(&ad)
			c.JSON(http.StatusOK, ad)
		})

		admin.PATCH("/ads/:id", func(c *gin.Context) {
			id := c.Param("id")
			var updates map[string]interface{}
			if err := c.ShouldBindJSON(&updates); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
				return
			}
			db.DB.Model(&models.Advertisement{}).Where("id = ?", id).Updates(updates)
			var ad models.Advertisement
			db.DB.First(&ad, id)
			c.JSON(http.StatusOK, ad)
		})

		admin.DELETE("/ads/:id", func(c *gin.Context) {
			id := c.Param("id")
			db.DB.Delete(&models.Advertisement{}, id)
			c.JSON(http.StatusOK, gin.H{"status": "deleted"})
		})

		// --- Settings Admin Routes ---
		admin.GET("/settings", func(c *gin.Context) {
			var settings []models.Setting
			db.DB.Find(&settings)
			c.JSON(http.StatusOK, settings)
		})

		admin.POST("/settings", func(c *gin.Context) {
			var req map[string]string
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
				return
			}
			for k, v := range req {
				var setting models.Setting
				if err := db.DB.Where("key = ?", k).First(&setting).Error; err == nil {
					db.DB.Model(&setting).Update("value", v)
				} else {
					db.DB.Create(&models.Setting{Key: k, Value: v})
				}
			}
			c.JSON(http.StatusOK, gin.H{"status": "ok"})
		})

		admin.POST("/upload", func(c *gin.Context) {
			file, err := c.FormFile("file")
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{"error": "No file uploaded"})
				return
			}

			// Validate extension
			ext := strings.ToLower(filepath.Ext(file.Filename))
			if ext != ".jpg" && ext != ".jpeg" && ext != ".png" && ext != ".ico" && ext != ".svg" {
				c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid file type"})
				return
			}

			// Generate filename
			filename := fmt.Sprintf("%d%s", time.Now().UnixNano(), ext)
			savePath := filepath.Join("uploads", filename)

			if err := c.SaveUploadedFile(file, savePath); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to save file"})
				return
			}

			// Return relative URL
			c.JSON(http.StatusOK, gin.H{"url": fmt.Sprintf("/api/uploads/%s", filename)})
		})
	}


	// --- Public Settings Endpoint ---
	r.GET("/api/settings", func(c *gin.Context) {
		var settings []models.Setting
		db.DB.Find(&settings)
		resp := make(map[string]string)
		for _, s := range settings {
			resp[s.Key] = s.Value
		}
		c.JSON(http.StatusOK, resp)
	})


	// --- Public Ad Endpoint (no auth) ---
	r.GET("/api/ads/:placement", func(c *gin.Context) {
		placement := c.Param("placement")
		var ad models.Advertisement
		if err := db.DB.Where("placement = ? AND is_active = ?", placement, true).First(&ad).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "no ad for this placement"})
			return
		}
		c.JSON(http.StatusOK, ad)
	})

	// Public login endpoint (no auth required)
	r.POST("/api/admin/login", func(c *gin.Context) {
		var req struct {
			Password string `json:"password"`
		}
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}
		if isAdminPassword(req.Password) {
			c.JSON(http.StatusOK, gin.H{"status": "ok", "token": config.AppConfig.AdminPassword})
		} else {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid password"})
		}
	})

	port := config.AppConfig.Port
	log.Printf("Multi-Chain Explorer Backend v2.0 starting at :%s", port)
	r.Run(":" + port)
}

// --- Reindex progress tracking ---
type ReindexProgress struct {
	Network   string
	From, To  int64
	Current   int64
	StartedAt time.Time
}

var (
	reindexStatus = make(map[string]*ReindexProgress)
	reindexMu     sync.Mutex
)

func handleManualReindex(rpc *blockchain.MultiChainClient, network string, from, to int64) {
	s := scanner.NewScanner(rpc)
	for h := from; h <= to; h++ {
		reindexMu.Lock()
		if p, ok := reindexStatus[network]; ok {
			p.Current = h
		}
		reindexMu.Unlock()

		hash, err := rpc.GetBlockHash(network, h)
		if err == nil {
			blockVerbose, err := rpc.GetBlockVerbose(network, hash)
			if err == nil {
				s.ProcessBlockDetails(network, blockVerbose)
			}
		}
	}
	log.Printf("[Admin] Reindex complete for %s: blocks %d-%d", network, from, to)
}

// isAdminPassword reports whether s is the configured admin password.
// It always fails when none is configured, so an empty token never grants access.
func isAdminPassword(s string) bool {
	admin := config.AppConfig.AdminPassword
	return admin != "" && s == admin
}

// adminAuthMiddleware checks for the admin password in the Authorization header.
func adminAuthMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		token := c.GetHeader("Authorization")
		if token == "" {
			token = c.GetHeader("X-Admin-Token")
		}
		if token == "" {
			token = c.Query("token")
		}
		if !isAdminPassword(token) {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
			return
		}
		c.Next()
	}
}

// getServerStats returns basic server resource usage.
func getServerStats() gin.H {
	var memStats runtime.MemStats
	runtime.ReadMemStats(&memStats)

	return gin.H{
		"goroutines":     runtime.NumGoroutine(),
		"go_version":     runtime.Version(),
		"num_cpu":        runtime.NumCPU(),
		"alloc_mb":       memStats.Alloc / 1024 / 1024,
		"total_alloc_mb": memStats.TotalAlloc / 1024 / 1024,
		"sys_mb":         memStats.Sys / 1024 / 1024,
		"gc_cycles":      memStats.NumGC,
		"uptime_seconds": time.Since(startTime).Seconds(),
	}
}

var startTime = time.Now()

func identifyMiner(network string, block models.Block, rpc *blockchain.MultiChainClient) map[string]interface{} {
	return map[string]interface{}{"name": "Unknown Miner", "link": ""}
}

func decodeOpReturnFromRPC(network string, txHash string, voutIndex uint32, rpc *blockchain.MultiChainClient) string {
	return ""
}

func decodeCoinbaseText(scriptSig string) string {
	data, err := hex.DecodeString(scriptSig)
	if err != nil {
		return ""
	}
	var res strings.Builder
	for _, b := range data {
		if b >= 32 && b <= 126 {
			res.WriteByte(b)
		}
	}
	return res.String()
}
