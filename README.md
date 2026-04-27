# Multi-Chain Block Explorer

A production-grade, self-hosted multi-coin block explorer for Bitcoin-like chains (BTC, BCH, LTC, DOGE, DGB, etc).

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│  Full Nodes (bitcoind-compatible RPC)                   │
│  BTC · BCH · LTC · DOGE · DGB · ...                    │
└─────────────┬───────────────────────────────────────────┘
              │ JSON-RPC
┌─────────────▼───────────────────────────────────────────┐
│  Go Backend (Gin)                                       │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  │
│  │ Network Mgr  │  │ Scanner Pool │  │ Repair Loop  │  │
│  └──────────────┘  └──────────────┘  └──────────────┘  │
│  ┌──────────────────────────────────────────────────┐   │
│  │ REST API Layer (/api/coins, /api/:coin/blocks..) │   │
│  └──────────────────────────────────────────────────┘   │
└─────────────┬───────────────────────────────────────────┘
              │
┌─────────────▼───────────────┐
│  PostgreSQL                 │
│  Composite indexes per coin │
└─────────────────────────────┘
              │
┌─────────────▼───────────────────────────────────────────┐
│  Next.js 16 Frontend (SSR)                              │
│  / ────────── Coin listing (no blockchain data)         │
│  /[coin] ──── Per-coin explorer dashboard               │
│  /[coin]/blocks ── Block list with pagination           │
│  /[coin]/blocks/[id] ── Block detail (overview + txs)   │
│  /[coin]/tx/[hash] ── TX detail (inputs/outputs flow)   │
│  /[coin]/address/[addr] ── Address balance + history    │
└─────────────────────────────────────────────────────────┘
```

## Features

- **Multi-coin support** — Add new chains via admin panel (DB-driven)
- **Dynamic network manager** — Auto-starts/stops scanners per enabled network
- **Reorg-safe scanning** — Detects and rolls back orphaned blocks
- **Idempotent indexing** — Safe re-indexing without duplicates (ON CONFLICT)
- **UTXO tracking** — Spent/unspent status on every output
- **Satoshi-precision** — All values stored as int64 satoshis (no floating point)
- **Worker pool** — Concurrent TX processing within blocks
- **Exponential backoff** — Graceful handling of RPC node failures
- **Composite indexes** — (network, hash), (network, number), (network, address)
- **Paginated API** — All list endpoints return `{ data, meta: { page, limit, total, total_pages } }`
- **Premium dark UI** — Per-coin accent colors, glow cards, micro-animations

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/health` | Health check |
| GET | `/api/coins` | List all enabled networks with stats |
| GET | `/api/:coin/stats` | Per-network statistics |
| GET | `/api/:coin/blocks` | Paginated block list |
| GET | `/api/:coin/block/:id` | Block detail (by height or hash) |
| GET | `/api/:coin/txs` | Paginated transaction list |
| GET | `/api/:coin/tx/:hash` | Transaction detail with inputs/outputs |
| GET | `/api/:coin/address/:addr` | Address detail with history |
| GET | `/api/:coin/richlist` | Top addresses by balance |
| GET | `/api/admin/networks` | All networks (including disabled) |
| POST | `/api/admin/networks` | Add a new network |
| PATCH | `/api/admin/networks/:id` | Update network config |
| POST | `/api/admin/reindex` | Trigger manual re-index |

## Quick Start

### Prerequisites
- Go 1.21+
- Node.js 18+
- PostgreSQL 15+
- At least one Bitcoin-compatible full node with RPC enabled

### Backend
```bash
cd backend
cp ../.env.example ../.env  # Configure your DB and RPC settings
go build .
./backend.exe
```

### Frontend
```bash
cd web
npm install
npm run dev
```

### Adding a New Coin
1. Start a full node for the coin with JSON-RPC enabled
2. Go to `/admin` in the UI or POST to `/api/admin/networks`:
```json
{
  "name": "Dogecoin",
  "symbol": "doge",
  "coin_name": "DOGE",
  "icon": "🐕",
  "color": "#C2A633",
  "decimals": 8,
  "rpc_host": "127.0.0.1",
  "rpc_port": "22555",
  "rpc_user": "user",
  "rpc_pass": "pass",
  "is_enabled": true,
  "description": "The people's crypto",
  "website": "https://dogecoin.com"
}
```
3. The scanner will auto-detect and start indexing within 30 seconds

## Database Schema

### Key Tables
- `blocks` — Block headers with composite unique `(network, number)` and `(network, hash)`
- `transactions` — TX records with fee/input/output totals in satoshis
- `transaction_inputs` — VIN records linked to transactions
- `transaction_outputs` — VOUT records with `is_spent` and `spent_by_tx_hash`
- `addresses` — Aggregated balances with `total_received`, `total_sent`
- `networks` — Chain configurations with UI metadata (icon, color, description)

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | Go 1.25, Gin, GORM |
| Database | PostgreSQL |
| Frontend | Next.js 16, React 19, Tailwind CSS 4, shadcn/ui |
| RPC Client | btcsuite/btcd (bitcoind-compatible) |
| Fonts | Inter |

## License

MIT
