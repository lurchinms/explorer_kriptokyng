// Block represents a block from any supported chain.
export interface Block {
    id: number;
    number: number;
    hash: string;
    parent_hash: string;
    merkle_root: string;
    timestamp: number;
    size: number;
    weight: number;
    version: number;
    bits: string;
    nonce: number;
    difficulty: number;
    tx_count: number;
    network: string;
    is_indexed: boolean;
    transactions?: Transaction[];
}

// Transaction represents a single transaction with inputs and outputs.
export interface Transaction {
    id: number;
    hash: string;
    block_hash: string;
    block_height: number;
    timestamp: number;
    fee: number;           // In satoshis
    total_input: number;   // In satoshis
    total_output: number;  // In satoshis
    is_coinbase: boolean;
    size: number;
    weight: number;
    version: number;
    network: string;
    input_count: number;
    output_count: number;
    inputs?: TransactionInput[];
    outputs?: TransactionOutput[];
}

// TransactionInput represents a vin.
export interface TransactionInput {
    id: number;
    tx_hash: string;
    prev_tx_hash: string;
    prev_vout_index: number;
    address: string;
    value: number; // In satoshis
    network: string;
}

// TransactionOutput represents a vout.
export interface TransactionOutput {
    id: number;
    tx_hash: string;
    vout_index: number;
    address: string;
    value: number; // In satoshis
    network: string;
    script_type: string;
    is_spent: boolean;
    spent_by_tx_hash: string;
}

// Address represents an aggregated address record.
export interface Address {
    id: number;
    address: string;
    balance: number;        // In satoshis
    total_received: number; // In satoshis
    total_sent: number;     // In satoshis
    tx_count: number;
    network: string;
    first_seen_at: number;
    last_seen_at: number;
}

// Network represents a supported blockchain network.
export interface Network {
    id: number;
    name: string;
    symbol: string;
    coin_name: string;
    icon: string;
    color: string;
    decimals: number;
    is_enabled: boolean;
    last_height: number;
    last_hash: string;
    description: string;
    website: string;
    logo_url: string;
    github: string;
    twitter: string;
    discord: string;
    telegram: string;
    price_api_url: string;
    current_price: number;
    price_change_24h: number;
    algorithm: string;
    block_time_seconds: number;
    block_reward: number;
}

// CoinInfo includes network metadata plus indexing statistics.
export interface CoinInfo extends Network {
    block_count: number;
    tx_count: number;
    addr_count: number;
    circulating_supply: number;
}

// PaginatedResponse matches the backend's pagination wrapper.
export interface PaginatedResponse<T> {
    data: T[];
    meta: {
        page: number;
        limit: number;
        total: number;
        total_pages: number;
    };
}

// Utility: convert satoshis to display string
export function satoshiToDisplay(satoshis: number, decimals: number = 8): string {
    const value = satoshis / Math.pow(10, decimals);
    return value.toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: decimals,
    });
}

// Utility: format satoshis to a fixed decimal string
export function formatSatoshi(satoshis: number, decimals: number = 8): string {
    return (satoshis / Math.pow(10, decimals)).toFixed(decimals);
}

// Utility: abbreviate large numbers (1000 → 1K, 1000000 → 1M)
export function abbreviateNumber(num: number): string {
    if (num >= 1e9) return (num / 1e9).toFixed(1) + "B";
    if (num >= 1e6) return (num / 1e6).toFixed(1) + "M";
    if (num >= 1e3) return (num / 1e3).toFixed(1) + "K";
    return num.toString();
}

// Utility: time ago from unix timestamp
export function timeAgo(unixTimestamp: number): string {
    const seconds = Math.floor(Date.now() / 1000 - unixTimestamp);
    if (seconds < 60) return `${seconds}s ago`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    return `${Math.floor(seconds / 86400)}d ago`;
}
