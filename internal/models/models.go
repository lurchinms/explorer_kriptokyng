package models

import (
	"time"

	"gorm.io/gorm"
)

// Block represents a single block on any supported chain.
// Composite unique index on (network, number) and (network, hash) ensures
// multi-chain isolation without collisions.
type Block struct {
	ID           uint           `gorm:"primaryKey" json:"id"`
	Number       int64          `gorm:"index:idx_block_net_num,unique,composite:net_num" json:"number"`
	Hash         string         `gorm:"index:idx_block_net_hash,unique,composite:net_hash;size:80" json:"hash"`
	ParentHash   string         `gorm:"size:80" json:"parent_hash"`
	MerkleRoot   string         `gorm:"size:80" json:"merkle_root"`
	Timestamp    int64          `json:"timestamp"`
	Size         int32          `json:"size"`
	Weight       int32          `json:"weight"`
	Version      int32          `json:"version"`
	Bits         string         `gorm:"size:20" json:"bits"`
	Nonce        uint32         `json:"nonce"`
	Difficulty   float64        `json:"difficulty"`
	TxCount      int            `json:"tx_count"`
	Network      string         `gorm:"index:idx_block_net_num,unique,composite:net_num;index:idx_block_net_hash,unique,composite:net_hash;index:idx_block_network;size:10" json:"network"`
	IsIndexed    bool           `gorm:"default:false;index" json:"is_indexed"`
	Transactions []Transaction  `gorm:"foreignKey:BlockHash,Network;references:Hash,Network" json:"transactions,omitempty"`
	CreatedAt    int64          `json:"created_at"`
	UpdatedAt    int64          `json:"updated_at"`
	DeletedAt    gorm.DeletedAt `gorm:"index" json:"-"`
}

func (b *Block) BeforeCreate(tx *gorm.DB) error {
	now := time.Now().Unix()
	b.CreatedAt = now
	b.UpdatedAt = now
	return nil
}

func (b *Block) BeforeUpdate(tx *gorm.DB) error {
	b.UpdatedAt = time.Now().Unix()
	return nil
}

// Transaction represents a single transaction in a block.
type Transaction struct {
	ID          uint                `gorm:"primaryKey" json:"id"`
	Hash        string              `gorm:"index:idx_tx_net_hash,unique,composite:net_hash;size:80" json:"hash"`
	BlockHash   string              `gorm:"index;size:80" json:"block_hash"`
	BlockHeight int64               `gorm:"index:idx_tx_net_height,composite:net_height" json:"block_height"`
	Size        int32               `json:"size"`
	Weight      int32               `json:"weight"`
	Version     int32               `json:"version"`
	Fee         int64               `json:"fee"`          // In satoshis
	TotalInput  int64               `json:"total_input"`   // In satoshis
	TotalOutput int64               `json:"total_output"`  // In satoshis
	IsCoinbase  bool                `gorm:"default:false" json:"is_coinbase"`
	Timestamp   int64               `json:"timestamp"`
	Network     string              `gorm:"index:idx_tx_net_hash,unique,composite:net_hash;index:idx_tx_net_height,composite:net_height;size:10" json:"network"`
	InputCount  int                 `json:"input_count"`
	OutputCount int                 `json:"output_count"`
	Inputs      []TransactionInput  `gorm:"foreignKey:TxHash,Network;references:Hash,Network" json:"inputs,omitempty"`
	Outputs     []TransactionOutput `gorm:"foreignKey:TxHash,Network;references:Hash,Network" json:"outputs,omitempty"`
	CreatedAt   int64               `json:"created_at"`
	UpdatedAt   int64               `json:"updated_at"`
	DeletedAt   gorm.DeletedAt      `gorm:"index" json:"-"`
}

func (t *Transaction) BeforeCreate(tx *gorm.DB) error {
	now := time.Now().Unix()
	t.CreatedAt = now
	t.UpdatedAt = now
	return nil
}

func (t *Transaction) BeforeUpdate(tx *gorm.DB) error {
	t.UpdatedAt = time.Now().Unix()
	return nil
}

// TransactionInput represents a single input (vin) of a transaction.
type TransactionInput struct {
	ID            uint   `gorm:"primaryKey" json:"id"`
	TxHash        string `gorm:"index;size:80" json:"tx_hash"`
	PrevTxHash    string `gorm:"size:80" json:"prev_tx_hash"`
	PrevVoutIndex uint32 `json:"prev_vout_index"`
	Address       string `gorm:"index:idx_input_net_addr,composite:net_addr;size:100" json:"address"`
	Value         int64  `json:"value"` // In satoshis
	Network       string `gorm:"index:idx_input_net_addr,composite:net_addr;size:10" json:"network"`
	ScriptSig     string `gorm:"type:text" json:"script_sig,omitempty"`
}

// TransactionOutput represents a single output (vout) of a transaction.
type TransactionOutput struct {
	ID            uint   `gorm:"primaryKey" json:"id"`
	TxHash        string `gorm:"index;size:80" json:"tx_hash"`
	VoutIndex     uint32 `json:"vout_index"`
	Address       string `gorm:"index:idx_output_net_addr,composite:net_addr;size:100" json:"address"`
	Value         int64  `json:"value"` // In satoshis
	Network       string `gorm:"index:idx_output_net_addr,composite:net_addr;size:10" json:"network"`
	ScriptType    string `gorm:"size:30" json:"script_type,omitempty"`
	IsSpent       bool   `gorm:"default:false;index" json:"is_spent"`
	SpentByTxHash string `gorm:"size:80" json:"spent_by_tx_hash,omitempty"`
}

// Address represents an aggregated address record with balance and tx count.
type Address struct {
	ID            uint           `gorm:"primaryKey" json:"id"`
	Address       string         `gorm:"index:idx_addr_net_addr,unique,composite:net_addr;size:100" json:"address"`
	Balance       int64          `json:"balance"` // In satoshis
	TotalReceived int64          `json:"total_received"`
	TotalSent     int64          `json:"total_sent"`
	TxCount       int            `json:"tx_count"`
	Network       string         `gorm:"index:idx_addr_net_addr,unique,composite:net_addr;size:10" json:"network"`
	FirstSeenAt   int64          `json:"first_seen_at"`
	LastSeenAt    int64          `json:"last_seen_at"`
	CreatedAt     int64          `json:"created_at"`
	UpdatedAt     int64          `json:"updated_at"`
	DeletedAt     gorm.DeletedAt `gorm:"index" json:"-"`
}

func (a *Address) BeforeCreate(tx *gorm.DB) error {
	now := time.Now().Unix()
	a.CreatedAt = now
	a.UpdatedAt = now
	return nil
}

func (a *Address) BeforeUpdate(tx *gorm.DB) error {
	a.UpdatedAt = time.Now().Unix()
	return nil
}

// Network represents a supported blockchain network and its RPC configuration.
type Network struct {
	ID               uint           `gorm:"primaryKey" json:"id"`
	Name             string         `gorm:"size:50" json:"name"`
	Symbol           string         `gorm:"uniqueIndex;size:10" json:"symbol"`
	CoinName         string         `gorm:"size:50" json:"coin_name"`
	Icon             string         `gorm:"size:10" json:"icon"`       // Emoji or icon identifier
	LogoURL          string         `gorm:"size:500" json:"logo_url"`  // URL to coin logo image
	Color            string         `gorm:"size:10" json:"color"`      // Hex color for UI theming
	Decimals         int            `gorm:"default:8" json:"decimals"` // Satoshi decimals (8 for BTC-like)
	RpcHost          string         `gorm:"size:100" json:"rpc_host"`
	RpcPort          string         `gorm:"size:10" json:"rpc_port"`
	RpcUser          string         `gorm:"size:255" json:"rpc_user"`
	RpcPass          string         `gorm:"size:255" json:"rpc_pass"`
	IsEnabled        bool           `gorm:"default:true" json:"is_enabled"`
	LastHeight       int64          `json:"last_height"`
	LastHash         string         `gorm:"size:80" json:"last_hash"`
	Description      string         `gorm:"type:text" json:"description"`
	Website          string         `gorm:"size:200" json:"website"`
	Github           string         `gorm:"size:200" json:"github"`
	Twitter          string         `gorm:"size:200" json:"twitter"`
	Discord          string         `gorm:"size:200" json:"discord"`
	Telegram         string         `gorm:"size:200" json:"telegram"`
	PriceAPIURL      string         `gorm:"size:500" json:"price_api_url"`      // e.g. CoinGecko, CoinMarketCap API
	CurrentPrice     float64        `gorm:"default:0" json:"current_price"`     // Last fetched price in USD (usually)
	PriceChange24h   float64        `gorm:"default:0" json:"price_change_24h"`   // 24h percentage change
	Algorithm         string         `gorm:"size:50" json:"algorithm"`           // e.g. SHA-256, Scrypt
	BlockTimeSecs     int            `gorm:"column:block_time_seconds;default:0" json:"block_time_seconds"` // Target block time
	BlockReward       float64        `gorm:"default:0" json:"block_reward"`      // Current block reward
	BlockCount        int64          `gorm:"default:0" json:"block_count"`        // Cached counter – updated by scanner
	TxCount           int64          `gorm:"default:0" json:"tx_count"`           // Cached counter – updated by scanner
	AddrCount         int64          `gorm:"default:0" json:"addr_count"`         // Cached counter – updated by scanner
	CirculatingSupply int64          `gorm:"default:0" json:"circulating_supply"` // Cached counter – updated by scanner
	CreatedAt         int64          `json:"created_at"`
	UpdatedAt        int64          `json:"updated_at"`
	DeletedAt        gorm.DeletedAt `gorm:"index" json:"-"`
}

func (n *Network) BeforeCreate(tx *gorm.DB) error {
	now := time.Now().Unix()
	n.CreatedAt = now
	n.UpdatedAt = now
	return nil
}

func (n *Network) BeforeUpdate(tx *gorm.DB) error {
	n.UpdatedAt = time.Now().Unix()
	return nil
}

// Advertisement represents an ad placement that stores raw HTML/JS ad code (e.g. AdSense).
type Advertisement struct {
	ID        uint           `gorm:"primaryKey" json:"id"`
	Name      string         `gorm:"size:100" json:"name"`           // Internal name, e.g. "Homepage Banner"
	Placement string         `gorm:"size:50;uniqueIndex" json:"placement"` // Page slot: "home", "network_dashboard", "blocks_list", "block_detail", "txs_list", "tx_detail", "address_detail", "analytics", "mempool", "api_docs"
	AdCode    string         `gorm:"type:text" json:"ad_code"`       // Raw HTML/JS ad code (e.g. AdSense snippet)
	IsActive  bool           `gorm:"default:true;index" json:"is_active"`
	CreatedAt int64          `json:"created_at"`
	UpdatedAt int64          `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

func (a *Advertisement) BeforeCreate(tx *gorm.DB) error {
	now := time.Now().Unix()
	a.CreatedAt = now
	a.UpdatedAt = now
	return nil
}

func (a *Advertisement) BeforeUpdate(tx *gorm.DB) error {
	a.UpdatedAt = time.Now().Unix()
	return nil
}

// Setting represents a site-wide configuration key-value pair.
type Setting struct {
	ID    uint   `gorm:"primaryKey" json:"id"`
	Key   string `gorm:"uniqueIndex;size:100" json:"key"` // e.g. "site_name", "site_description"
	Value string `gorm:"type:text" json:"value"`
}


