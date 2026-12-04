package services

import (
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"

	"btc-explorer/backend/internal/db"
	"btc-explorer/backend/internal/models"
)

type PriceFetcher struct {
	stopChan chan struct{}
}

func NewPriceFetcher() *PriceFetcher {
	return &PriceFetcher{
		stopChan: make(chan struct{}),
	}
}

func (pf *PriceFetcher) Start() {
	log.Println("[PriceFetcher] Starting price update service")
	ticker := time.NewTicker(5 * time.Minute)
	
	// Initial fetch
	pf.UpdateAllPrices()

	go func() {
		for {
			select {
			case <-ticker.C:
				pf.UpdateAllPrices()
			case <-pf.stopChan:
				ticker.Stop()
				return
			}
		}
	}()
}

func (pf *PriceFetcher) Stop() {
	close(pf.stopChan)
}

func (pf *PriceFetcher) UpdateAllPrices() {
	var networks []models.Network
	db.DB.Where("is_enabled = ?", true).Find(&networks)

	for _, net := range networks {
		if net.PriceAPIURL == "" {
			continue
		}

		price, change, err := pf.FetchPrice(net.PriceAPIURL)
		if err != nil {
			log.Printf("[PriceFetcher] Error fetching price for %s: %v", net.Symbol, err)
			continue
		}

		log.Printf("[PriceFetcher] Updated price for %s: $%.4f (change: %.2f%%)", net.Symbol, price, change)

		db.DB.Model(&net).Updates(map[string]interface{}{
			"current_price":    price,
			"price_change_24h": change,
		})
	}
}

func (pf *PriceFetcher) FetchPrice(url string) (float64, float64, error) {
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Get(url)
	if err != nil {
		return 0, 0, err
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return 0, 0, err
	}

	// Try parsing as generic JSON map first
	var data interface{}
	if err := json.Unmarshal(body, &data); err != nil {
		// Try parsing as raw float (some simple APIs)
		if p, err := strconv.ParseFloat(strings.TrimSpace(string(body)), 64); err == nil {
			return p, 0, nil
		}
		return 0, 0, fmt.Errorf("failed to unmarshal JSON: %v", err)
	}

	return parsePriceFromJSON(data, url)
}

func parsePriceFromJSON(data interface{}, url string) (float64, float64, error) {
	m, ok := data.(map[string]interface{})
	if !ok {
		// Check if it's an array (some tickers are arrays)
		if arr, ok := data.([]interface{}); ok && len(arr) > 0 {
			return parsePriceFromJSON(arr[0], url)
		}
		return 0, 0, fmt.Errorf("unexpected JSON format")
	}

	var price, change float64

	// Try Binance format: {"price": "..."}
	if p, ok := m["price"]; ok {
		price = toFloat(p)
	}

	// Try NonKYC / Generic format: {"last_price": "..."} or {"last": "..."}
	if price == 0 {
		if p, ok := m["last_price"]; ok {
			price = toFloat(p)
		} else if p, ok := m["last"]; ok {
			price = toFloat(p)
		}
	}

	// Try CoinGecko format: {"symbol": {"usd": ...}}
	// This one is tricky because the key is dynamic. 
	// We'll check if there's a map with "usd" inside.
	if price == 0 {
		for _, val := range m {
			if inner, ok := val.(map[string]interface{}); ok {
				if usd, ok := inner["usd"]; ok {
					price = toFloat(usd)
					if ch, ok := inner["usd_24h_change"]; ok {
						change = toFloat(ch)
					}
					break
				}
			}
		}
	}

	// Try Coinpaprika format: {"price": ..., "percent_change_24h": ...}
	if price == 0 {
		if quotes, ok := m["quotes"]; ok {
			if usd, ok := quotes.(map[string]interface{})["USD"]; ok {
				price = toFloat(usd.(map[string]interface{})["price"])
				change = toFloat(usd.(map[string]interface{})["percent_change_24h"])
			}
		}
	}

	// Final fallback for common field names
	if price == 0 {
		lookups := []string{"value", "rate", "usd", "price_usd"}
		for _, k := range lookups {
			if p, ok := m[k]; ok {
				price = toFloat(p)
				break
			}
		}
	}

	// Look for change if not found
	if change == 0 {
		changeLookups := []string{"change_24h", "percent_change_24h", "price_change_percentage_24h"}
		for _, k := range changeLookups {
			if c, ok := m[k]; ok {
				change = toFloat(c)
				break
			}
		}
	}

	if price == 0 {
		return 0, 0, fmt.Errorf("could not find price field in JSON")
	}

	return price, change, nil
}

func toFloat(v interface{}) float64 {
	switch val := v.(type) {
	case float64:
		return val
	case string:
		p, _ := strconv.ParseFloat(val, 64)
		return p
	case int:
		return float64(val)
	case int64:
		return float64(val)
	default:
		return 0
	}
}
