"use client";

import { AdBanner } from "@/components/AdBanner";
import { Navbar } from "@/components/Navbar";
import { config } from "@/lib/config";
import {
  abbreviateNumber,
  Block,
  CoinInfo,
  PaginatedResponse, satoshiToDisplay, timeAgo,
  Transaction
} from "@/lib/types";
import {
  ArrowRight,
  Box,
  Database,
  Search,
  Zap
} from "lucide-react";
import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import { FaDiscord, FaGithub, FaGlobe, FaTelegram, FaTwitter } from "react-icons/fa";

export default function CoinExplorer({ params }: { params: Promise<{ network: string }> }) {
  const { network } = use(params);
  const [coinInfo, setCoinInfo] = useState<CoinInfo | null>(null);
  const [latestBlocks, setLatestBlocks] = useState<Block[]>([]);
  const [latestTxs, setLatestTxs] = useState<Transaction[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isMounted, setIsMounted] = useState(false);
  const [searchResults, setSearchResults] = useState<Array<{ type: string; value: string; label: string }>>([]);
  const [showResults, setShowResults] = useState(false);

  useEffect(() => { setIsMounted(true); }, []);

  const themeColor = coinInfo?.color || "#3b82f6";

  const fetchData = useCallback(async () => {
    try {
      const coinsRes = await fetch(`${config.apiUrl}/coins`);
      if (coinsRes.ok) {
        const coins: CoinInfo[] = await coinsRes.json();
        const match = coins.find((c) => c.symbol.toLowerCase() === network.toLowerCase());
        if (match) setCoinInfo(match);
      }

      const blocksRes = await fetch(`${config.apiUrl}/${network}/blocks?limit=10`);
      if (blocksRes.ok) {
        const blocksData: PaginatedResponse<Block> = await blocksRes.json();
        setLatestBlocks(blocksData.data || []);
      }

      const txsRes = await fetch(`${config.apiUrl}/${network}/txs?limit=10`);
      if (txsRes.ok) {
        const txsData: PaginatedResponse<Transaction> = await txsRes.json();
        setLatestTxs(txsData.data || []);
      }
    } catch (err) {
      console.error("Failed to fetch data:", err);
    }
  }, [network]);

  // Initial load (shows loading state)
  useEffect(() => {
    setIsLoading(true);
    fetchData().finally(() => setIsLoading(false));
  }, [fetchData]);

  // SSE: live updates without loading flash
  useEffect(() => {
    const url = `${config.apiUrl.replace(/^http/, "ws").replace(/\/api$/, "")}/api/${network}/events`;
    // SSE uses normal HTTP, not WebSocket — use fetch with ReadableStream or EventSource
    const es = new EventSource(`${config.apiUrl}/${network}/events`);

    es.onmessage = (evt) => {
      try {
        const block: Block = JSON.parse(evt.data);
        if (block && block.hash) {
          // Prepend new block to list, keep max 10
          setLatestBlocks(prev => [block, ...prev].slice(0, 10));
          // Also refresh txs and coin info silently in background
          fetch(`${config.apiUrl}/${network}/txs?limit=10`)
            .then(r => r.ok ? r.json() : null)
            .then(d => { if (d?.data) setLatestTxs(d.data); })
            .catch(() => { });
          fetch(`${config.apiUrl}/coins`)
            .then(r => r.ok ? r.json() : null)
            .then(coins => {
              if (coins) {
                const match = coins.find((c: CoinInfo) => c.symbol.toLowerCase() === network.toLowerCase());
                if (match) setCoinInfo(match);
              }
            })
            .catch(() => { });
        }
      } catch { }
    };

    es.onerror = () => {
      es.close();
      // Fallback: reconnect after 5s
      setTimeout(() => {
        // EventSource will be recreated on next effect run, so just trigger a fetch
        fetchData();
      }, 5000);
    };

    return () => es.close();
  }, [network, fetchData]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const val = searchQuery.trim();
    if (!val) return;

    if (!isNaN(Number(val))) {
      window.location.href = `/${network}/blocks/${val}`;
    } else if (val.length === 64) {
      window.location.href = `/${network}/tx/${val}`;
    } else if (val.length >= 26 && val.length <= 64) {
      window.location.href = `/${network}/address/${val}`;
    }
    setSearchQuery("");
    setShowResults(false);
  };

  // Predictive search
  useEffect(() => {
    if (searchQuery.length < 2) { setSearchResults([]); setShowResults(false); return; }
    const timer = setTimeout(() => {
      fetch(`${config.apiUrl}/${network}/search?q=${encodeURIComponent(searchQuery)}`)
        .then(r => r.json())
        .then(data => { setSearchResults(data.results || []); setShowResults(true); })
        .catch(() => { });
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery, network]);

  const coinSymbol = (coinInfo?.coin_name || network).toUpperCase();

  return (
    <main className="min-h-screen bg-background text-foreground relative">
      {/* Ambient glow */}
      <div className="fixed inset-0 pointer-events-none">
        <div
          className="absolute top-0 left-0 w-[600px] h-[400px] rounded-full blur-[150px] opacity-[0.04]"
          style={{ backgroundColor: themeColor }}
        />
      </div>

      <Navbar network={network} coinInfo={coinInfo} />

      {/* Search Bar */}
      <div className="relative z-10 border-b border-white/5" style={{ background: `${themeColor}05` }}>
        <div className="container mx-auto px-6 py-6">
          <form onSubmit={handleSearch} className="relative max-w-3xl mx-auto">
            <div className="absolute left-4 top-1/2 -translate-y-1/2">
              <Search className="w-5 h-5 text-white/20" />
            </div>
            <input
              type="text"
              placeholder={`Search by block height, tx hash, or address on ${coinSymbol}...`}
              className="w-full h-12 pl-12 pr-32 bg-white/[0.04] border border-white/[0.08] rounded-xl text-sm placeholder:text-white/20 focus:outline-none focus:border-white/20 focus:bg-white/[0.06] transition-all"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => searchResults.length > 0 && setShowResults(true)}
              onBlur={() => setTimeout(() => setShowResults(false), 200)}
            />
            <button
              type="submit"
              className="absolute right-2 top-1/2 -translate-y-1/2 h-8 px-5 rounded-lg text-xs font-bold uppercase tracking-wider text-white transition-opacity hover:opacity-80"
              style={{ backgroundColor: themeColor }}
            >
              Search
            </button>
            {/* Predictive Search Dropdown */}
            {showResults && searchResults.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-[#1a1b23] border border-white/10 rounded-xl overflow-hidden shadow-2xl z-50">
                {searchResults.map((r, i) => (
                  <Link
                    key={i}
                    href={r.type === "block" ? `/${network}/blocks/${r.value}` : r.type === "transaction" ? `/${network}/tx/${r.value}` : `/${network}/address/${r.value}`}
                    className="flex items-center gap-3 px-4 py-3 hover:bg-white/5 transition-colors border-b border-white/5 last:border-0"
                    onClick={() => setShowResults(false)}
                  >
                    <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${r.type === "block" ? "bg-purple-500/10 text-purple-400" :
                        r.type === "transaction" ? "bg-blue-500/10 text-blue-400" :
                          "bg-emerald-500/10 text-emerald-400"
                      }`}>{r.type}</span>
                    <span className="text-sm font-mono text-white/70 truncate">{r.label}</span>
                  </Link>
                ))}
              </div>
            )}
          </form>
        </div>
      </div>

      {/* Network Details Card */}
      {coinInfo && (
        <div className="relative z-10 border-b border-white/5 bg-white/[0.01]">
          <div className="container mx-auto px-6 py-8">
            <div className="flex flex-col md:flex-row gap-8 items-start md:items-center justify-between">
              <div className="flex items-center gap-5">
                {coinInfo.logo_url ? (
                  <img src={coinInfo.logo_url} alt={coinInfo.name} className="w-16 h-16 rounded-2xl bg-white/5 p-1 object-cover" />
                ) : (
                  <div className="w-16 h-16 rounded-2xl flex items-center justify-center text-3xl" style={{ backgroundColor: `${themeColor}15`, border: `1px solid ${themeColor}30` }}>
                    {coinInfo.icon}
                  </div>
                )}
                <div>
                  <h1 className="text-2xl font-black">{coinInfo.name} <span className="text-sm font-bold text-white/30 uppercase ml-2">{coinSymbol}</span></h1>
                  <div className="flex items-center gap-2 mt-1.5">
                    {coinInfo.current_price > 0 && (
                      <span className="text-lg font-bold text-emerald-400">
                        ${coinInfo.current_price.toLocaleString()}
                        {coinInfo.price_change_24h !== 0 && (
                          <span className={`ml-2 text-xs ${coinInfo.price_change_24h > 0 ? "text-emerald-500" : "text-rose-500"}`}>
                            {coinInfo.price_change_24h > 0 ? "▲" : "▼"}{Math.abs(coinInfo.price_change_24h).toFixed(1)}%
                          </span>
                        )}
                      </span>
                    )}
                    {coinInfo.description && <p className="text-xs text-white/50 leading-relaxed">{coinInfo.description}</p>}
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-4">
                {/* Social links */}
                <div className="flex flex-wrap gap-2">
                  {coinInfo.website && <a href={coinInfo.website} target="_blank" className="h-8 px-3 rounded bg-white/5 hover:bg-white/10 flex items-center gap-2 text-xs font-semibold text-white/60 transition-colors"><FaGlobe className="w-3.5 h-3.5" /> Website</a>}
                  {coinInfo.github && <a href={coinInfo.github} target="_blank" className="h-8 px-3 rounded bg-white/5 hover:bg-white/10 flex items-center gap-2 text-xs font-semibold text-white/60 transition-colors"><FaGithub className="w-3.5 h-3.5" /> GitHub</a>}
                  {coinInfo.twitter && <a href={coinInfo.twitter} target="_blank" className="h-8 px-3 rounded bg-white/5 hover:bg-white/10 flex items-center gap-2 text-xs font-semibold text-white/60 transition-colors"><FaTwitter className="w-3.5 h-3.5" /> Twitter</a>}
                  {coinInfo.discord && <a href={coinInfo.discord} target="_blank" className="h-8 px-3 rounded bg-white/5 hover:bg-white/10 flex items-center gap-2 text-xs font-semibold text-white/60 transition-colors"><FaDiscord className="w-3.5 h-3.5" /> Discord</a>}
                  {coinInfo.telegram && <a href={coinInfo.telegram} target="_blank" className="h-8 px-3 rounded bg-white/5 hover:bg-white/10 flex items-center gap-2 text-xs font-semibold text-white/60 transition-colors"><FaTelegram className="w-3.5 h-3.5" /> Telegram</a>}
                </div>
                {/* Network parameters */}
                <div className="flex flex-wrap gap-4 text-[10px] uppercase font-bold text-white/30">
                  {coinInfo.algorithm && <div>Alg: <span className="text-white/70">{coinInfo.algorithm}</span></div>}
                  {coinInfo.block_time_seconds > 0 && <div>Target Time: <span className="text-white/70">{coinInfo.block_time_seconds}s</span></div>}
                  {coinInfo.block_reward > 0 && <div>Reward: <span className="text-white/70">{coinInfo.block_reward} {coinSymbol}</span></div>}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Stats Bar */}
      <div className="relative z-10 border-b border-white/5">
        <div className="container mx-auto px-6 py-4">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-6">
            <div className="space-y-1">
              <p className="text-[10px] font-semibold text-white/30 uppercase tracking-wider">Block</p>
              <p className="text-lg font-bold">
                #{latestBlocks[0]?.number?.toLocaleString() || "---"}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-[10px] font-semibold text-white/30 uppercase tracking-wider">Transactions</p>
              <p className="text-lg font-bold">{coinInfo ? abbreviateNumber(coinInfo.tx_count) : "---"}</p>
            </div>
            <div className="space-y-1">
              <p className="text-[10px] font-semibold text-white/30 uppercase tracking-wider">Addresses</p>
              <p className="text-lg font-bold">{coinInfo ? abbreviateNumber(coinInfo.addr_count) : "---"}</p>
            </div>
            <div className="space-y-1">
              <p className="text-[10px] font-semibold text-white/30 uppercase tracking-wider">Supply</p>
              <p className="text-lg font-bold">
                {coinInfo ? abbreviateNumber(coinInfo.circulating_supply / 1e8) : "---"}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-[10px] font-semibold text-white/30 uppercase tracking-wider">Market Cap</p>
              <p className="text-lg font-bold">
                {coinInfo?.current_price ? `$${abbreviateNumber(coinInfo.current_price * (coinInfo.circulating_supply / 1e8))}` : "---"}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Ad Banner */}
      <div className="relative z-10 container mx-auto px-6">
        <AdBanner placement="network_dashboard" />
      </div>

      {/* Main Content */}
      <section className="relative z-10 container mx-auto px-6 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

          {/* Latest Blocks */}
          <div className="rounded-xl bg-white/[0.02] border border-white/[0.06] overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-white/30" />
                <h3 className="text-sm font-bold">Latest Blocks</h3>
              </div>
              <Link
                href={`/${network}/blocks`}
                className="text-[10px] font-bold uppercase tracking-wider hover:text-white/80 transition-colors"
                style={{ color: themeColor }}
              >
                View All →
              </Link>
            </div>
            <div className="divide-y divide-white/5">
              {isLoading ? (
                <div className="py-20 text-center text-white/20 text-xs">Loading blocks...</div>
              ) : latestBlocks.length > 0 ? (
                latestBlocks.map((block) => (
                  <div key={block.hash} className="flex items-center justify-between px-5 py-3 hover:bg-white/[0.02] transition-colors group">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 rounded-lg bg-white/[0.04] flex items-center justify-center text-white/30">
                        <Box className="w-4 h-4" />
                      </div>
                      <div>
                        <Link
                          href={`/${network}/blocks/${block.number}`}
                          className="text-sm font-bold hover:underline"
                          style={{ color: themeColor }}
                        >
                          #{block.number.toLocaleString()}
                        </Link>
                        <p className="text-[11px] text-white/30 mt-0.5">
                          {isMounted ? timeAgo(block.timestamp) : "---"}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-medium">{block.tx_count} txns</p>
                      <p className="text-[11px] text-white/30">{(block.size / 1024).toFixed(1)} KB</p>
                    </div>
                  </div>
                ))
              ) : (
                <div className="py-20 text-center text-white/20 text-xs">No blocks indexed yet</div>
              )}
            </div>
          </div>

          {/* Latest Transactions */}
          <div className="rounded-xl bg-white/[0.02] border border-white/[0.06] overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-white/30" />
                <h3 className="text-sm font-bold">Latest Transactions</h3>
              </div>
              <Link
                href={`/${network}/txs`}
                className="text-[10px] font-bold uppercase tracking-wider hover:text-white/80 transition-colors"
                style={{ color: themeColor }}
              >
                View All →
              </Link>
            </div>
            <div className="divide-y divide-white/5">
              {isLoading ? (
                <div className="py-20 text-center text-white/20 text-xs">Loading transactions...</div>
              ) : latestTxs.length > 0 ? (
                latestTxs.map((tx) => (
                  <div key={tx.hash} className="flex items-center justify-between px-5 py-3 hover:bg-white/[0.02] transition-colors group">
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="w-10 h-10 rounded-lg bg-white/[0.04] flex items-center justify-center text-white/30">
                        <ArrowRight className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <Link
                          href={`/${network}/tx/${tx.hash}`}
                          className="text-xs font-mono hover:underline block truncate max-w-[200px]"
                          style={{ color: themeColor }}
                        >
                          {tx.hash}
                        </Link>
                        <p className="text-[11px] text-white/30 mt-0.5">
                          {isMounted ? timeAgo(tx.timestamp) : "---"} • Block #{tx.block_height.toLocaleString()}
                        </p>
                      </div>
                    </div>
                    <div className="text-right whitespace-nowrap ml-4">
                      <p className="text-xs font-medium">
                        {satoshiToDisplay(tx.total_output)} <span className="text-white/30">{coinSymbol}</span>
                      </p>
                      <p className="text-[11px] text-white/30">
                        {tx.input_count}→{tx.output_count}
                      </p>
                    </div>
                  </div>
                ))
              ) : (
                <div className="py-20 text-center text-white/20 text-xs">No transactions indexed yet</div>
              )}
            </div>
          </div>
        </div>
      </section>


    </main>
  );
}
