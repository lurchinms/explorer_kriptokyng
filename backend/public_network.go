package main

import "btc-explorer/backend/internal/models"

type PublicNetwork struct {
	ID                uint    `json:"id"`
	Name              string  `json:"name"`
	Symbol            string  `json:"symbol"`
	CoinName          string  `json:"coin_name"`
	Icon              string  `json:"icon"`
	LogoURL           string  `json:"logo_url"`
	Color             string  `json:"color"`
	Decimals          int     `json:"decimals"`
	IsEnabled         bool    `json:"is_enabled"`
	LastHeight        int64   `json:"last_height"`
	LastHash          string  `json:"last_hash"`
	Description       string  `json:"description"`
	Website           string  `json:"website"`
	Github            string  `json:"github"`
	Twitter           string  `json:"twitter"`
	Discord           string  `json:"discord"`
	Telegram          string  `json:"telegram"`
	PriceAPIURL       string  `json:"price_api_url"`
	CurrentPrice      float64 `json:"current_price"`
	PriceChange24h    float64 `json:"price_change_24h"`
	Algorithm         string  `json:"algorithm"`
	BlockTimeSecs     int     `json:"block_time_seconds"`
	BlockReward       float64 `json:"block_reward"`
	BlockCount        int64   `json:"block_count"`
	TxCount           int64   `json:"tx_count"`
	AddrCount         int64   `json:"addr_count"`
	CirculatingSupply int64   `json:"circulating_supply"`
}

func toPublicNetwork(n models.Network) PublicNetwork {
	return PublicNetwork{
		ID: n.ID, Name: n.Name, Symbol: n.Symbol, CoinName: n.CoinName,
		Icon: n.Icon, LogoURL: n.LogoURL, Color: n.Color, Decimals: n.Decimals,
		IsEnabled: n.IsEnabled, LastHeight: n.LastHeight, LastHash: n.LastHash,
		Description: n.Description, Website: n.Website, Github: n.Github,
		Twitter: n.Twitter, Discord: n.Discord, Telegram: n.Telegram,
		PriceAPIURL: n.PriceAPIURL, CurrentPrice: n.CurrentPrice,
		PriceChange24h: n.PriceChange24h, Algorithm: n.Algorithm,
		BlockTimeSecs: n.BlockTimeSecs, BlockReward: n.BlockReward,
		BlockCount: n.BlockCount, TxCount: n.TxCount, AddrCount: n.AddrCount,
		CirculatingSupply: n.CirculatingSupply,
	}
}
