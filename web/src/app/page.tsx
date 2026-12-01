"use client";

import { AdBanner } from "@/components/AdBanner";
import { Navbar } from "@/components/Navbar";
import { NewsSection } from "@/components/NewsSection";
import { config } from "@/lib/config";
import { CoinInfo, abbreviateNumber } from "@/lib/types";
import {
  ChevronRight,
  Database
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

export default function Home() {
  const [coins, setCoins] = useState<CoinInfo[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchCoins = async () => {
      try {
        const res = await fetch(`${config.apiUrl}/coins`);
        if (res.ok) {
          const data = await res.json();
          setCoins(data || []);
        }
      } catch (err) {
        console.error("Failed to fetch coins:", err);
      } finally {
        setIsLoading(false);
      }
    };
    fetchCoins();
  }, []);

  return (
    <main className="min-h-screen bg-background text-foreground font-sans selection:bg-primary/10">
      <Navbar showLinks={false} />

      {/* Hero Section */}
      <section className="relative pt-24 pb-20 border-b border-white/5 overflow-hidden">
        {/* Subtle grid background */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#8080800a_1px,transparent_1px),linear-gradient(to_bottom,#8080800a_1px,transparent_1px)] bg-[size:24px_24px]"></div>

        <div className="container relative z-10 mx-auto px-6 max-w-5xl">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/[0.03] border border-white/10 w-fit mb-8">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-[10px] font-bold text-[#888] uppercase tracking-widest">Network Status Operational</span>
          </div>

          <h1 className="text-5xl md:text-7xl font-medium tracking-tight text-white mb-6 leading-[1.05]">
            Multi-Chain Data. <br />
            <span className="text-[#555]">Synchronized.</span>
          </h1>

          <p className="text-lg text-[#888] max-w-2xl font-light leading-relaxed">
            A high-performance block explorer built for scale. Search blocks, transactions, and addresses across the entire decentralized ecosystem in real-time.
          </p>

          <div className="mt-12 flex items-center gap-8">
            <div className="flex flex-col">
              <span className="text-[10px] text-[#555] uppercase tracking-widest mb-1.5 font-bold">Networks Indexed</span>
              <span className="text-3xl font-mono text-white">{isLoading ? "-" : coins.length}</span>
            </div>
            <div className="w-px h-10 bg-white/10" />
            <div className="flex flex-col">
              <span className="text-[10px] text-[#555] uppercase tracking-widest mb-1.5 font-bold">Global Uptime</span>
              <span className="text-3xl font-mono text-emerald-500">99.9%</span>
            </div>
          </div>
        </div>
      </section>

      {/* Ad Banner */}
      <div className="container mx-auto px-6 max-w-5xl">
        <AdBanner placement="home" />
      </div>

      {/* Networks List */}
      <section className="py-20">
        <div className="container mx-auto px-6 max-w-5xl">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xs font-bold text-[#888] uppercase tracking-widest">Supported Networks</h2>
            <a
              href="mailto:support@kriptokyng.com"
              className="text-[10px] font-bold uppercase tracking-wider text-[#555] hover:text-white border border-white/10 hover:border-white/20 rounded-lg px-3 py-1.5 transition-colors"
            >
              List your coin
            </a>
          </div>

          <div className="border border-white/5 rounded-2xl bg-white/[0.01] overflow-hidden divide-y divide-white/5">
            {isLoading ? (
              <div className="p-12 text-center text-sm text-[#555] flex flex-col items-center gap-3">
                <Database className="w-6 h-6 animate-pulse opacity-50" />
                Synchronizing nodes...
              </div>
            ) : coins.length > 0 ? (
              coins.map((coin) => (
                <Link
                  key={coin.symbol}
                  href={`/${coin.symbol}`}
                  className="group flex flex-col md:flex-row md:items-center justify-between p-6 hover:bg-white/[0.03] transition-colors"
                >
                  <div className="flex items-center gap-5 mb-4 md:mb-0">
                    {coin.logo_url ? (
                      <img src={coin.logo_url} alt={coin.name} className="w-12 h-12 rounded-full object-cover border border-white/10 bg-black" />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-xl">
                        {coin.icon}
                      </div>
                    )}
                    <div>
                      <div className="flex items-center gap-3">
                        <h3 className="text-lg font-medium text-white">{coin.name}</h3>
                        <span className="text-[10px] font-bold font-mono bg-white/10 text-white/70 px-2 py-0.5 rounded uppercase tracking-wider">
                          {coin.symbol}
                        </span>
                        {coin.current_price > 0 && (
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-emerald-400">
                              ${coin.current_price.toLocaleString()}
                            </span>
                            {coin.price_change_24h !== 0 && (
                              <span className={`text-[10px] font-bold ${coin.price_change_24h > 0 ? "text-emerald-500" : "text-rose-500"}`}>
                                {coin.price_change_24h > 0 ? "▲" : "▼"}{Math.abs(coin.price_change_24h).toFixed(1)}%
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
                        <span className="text-xs text-[#888] font-mono">
                          Height: {coin.last_height?.toLocaleString() || "Syncing..."}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-10 md:gap-16">
                    <div className="hidden sm:block">
                      <div className="text-[10px] text-[#555] uppercase tracking-widest mb-1.5 font-bold">Indexed Blocks</div>
                      <div className="text-sm font-mono text-[#ededed]">{abbreviateNumber(coin.block_count)}</div>
                    </div>
                    <div className="hidden sm:block">
                      <div className="text-[10px] text-[#555] uppercase tracking-widest mb-1.5 font-bold">Transactions</div>
                      <div className="text-sm font-mono text-[#ededed]">{abbreviateNumber(coin.tx_count)}</div>
                    </div>
                    <div className="hidden lg:block">
                      <div className="text-[10px] text-[#555] uppercase tracking-widest mb-1.5 font-bold">Addresses</div>
                      <div className="text-sm font-mono text-[#ededed]">{abbreviateNumber(coin.addr_count)}</div>
                    </div>

                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#888] group-hover:text-white transition-colors">
                      <span className="hidden md:inline">Explore</span>
                      <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                    </div>
                  </div>
                </Link>
              ))
            ) : (
              <div className="p-12 text-center text-sm text-[#555]">
                No networks configured.
              </div>
            )}
          </div>
        </div>
      </section>

      {/* News Section */}
      <section className="border-t border-white/5 bg-black/20">
        <div className="container mx-auto px-6 max-w-[1400px]">
          <NewsSection />
        </div>
      </section>

    </main>
  );
}

