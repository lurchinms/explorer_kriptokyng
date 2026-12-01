"use client";

import { useEffect, useState, use } from "react";
import Link from "next/link";
import { ArrowLeft, Clock, Zap, Radio } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { AdBanner } from "@/components/AdBanner";
import { config } from "@/lib/config";

interface MempoolTx {
  hash: string;
  size: number;
  fee: number;
  time: number;
}

export default function MempoolPage({ params }: { params: Promise<{ network: string }> }) {
  const { network } = use(params);
  const [mempool, setMempool] = useState<{ count: number; transactions: MempoolTx[] } | null>(null);
  const [coinInfo, setCoinInfo] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchMempool = () => {
    fetch(`${config.apiUrl}/${network}/mempool`)
      .then(r => r.json())
      .then(data => {
        setMempool(data);
        setIsLoading(false);
      })
      .catch(console.error);
  };

  useEffect(() => {
    // Fetch coin info for header
    fetch(`${config.apiUrl}/coins`)
      .then(r => r.json())
      .then(coins => {
        const match = coins.find((c: any) => c.symbol.toLowerCase() === network.toLowerCase());
        if (match) setCoinInfo(match);
      });

    fetchMempool();
    const interval = setInterval(fetchMempool, 5000);
    return () => clearInterval(interval);
  }, [network]);

  const timeAgo = (timestamp: number) => {
    const seconds = Math.floor(Date.now() / 1000 - timestamp);
    if (seconds < 60) return `${seconds}s ago`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    return `${Math.floor(seconds / 3600)}h ago`;
  };

  return (
    <main className="min-h-screen bg-background text-foreground">
      <Navbar network={network} coinInfo={coinInfo} />

      {/* Ad Banner */}
      <div className="container mx-auto px-6">
        <AdBanner placement="mempool" />
      </div>

      <div className="container mx-auto px-6 py-8 max-w-5xl">
        {/* Stats bar */}
        <div className="flex items-center gap-6 mb-6 bg-white/[0.02] rounded-xl border border-white/[0.06] p-4">
          <div>
            <div className="text-[10px] uppercase tracking-widest text-white/30 font-bold mb-1">Unconfirmed TXs</div>
            <div className="text-2xl font-bold text-amber-400">{mempool?.count ?? "—"}</div>
          </div>
          <div className="h-10 w-px bg-white/10" />
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-xs text-white/40">Auto-refreshing every 5s</span>
          </div>
        </div>

        {/* Transaction list */}
        <div className="rounded-2xl bg-white/[0.02] border border-white/[0.06] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/5 flex items-center gap-2">
            <Zap className="w-4 h-4 text-amber-500" />
            <h2 className="text-sm font-bold">Pending Transactions</h2>
          </div>
          <div className="divide-y divide-white/5">
            {isLoading ? (
              <div className="py-20 text-center text-white/20 text-xs">Loading mempool...</div>
            ) : mempool && mempool.transactions && mempool.transactions.length > 0 ? (
              mempool.transactions.map((tx) => (
                <div key={tx.hash} className="flex items-center justify-between px-5 py-3 hover:bg-white/[0.02] transition-colors">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="w-10 h-10 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center">
                      <Clock className="w-4 h-4 text-amber-500" />
                    </div>
                    <div className="min-w-0">
                      <Link
                        href={`/${network}/tx/${tx.hash}`}
                        className="text-xs font-mono text-blue-400 hover:underline block truncate max-w-[300px] md:max-w-[500px]"
                      >
                        {tx.hash}
                      </Link>
                      <p className="text-[11px] text-white/30 mt-0.5">
                        {tx.time > 0 ? timeAgo(tx.time) : "Just now"}
                      </p>
                    </div>
                  </div>
                  <div className="text-right whitespace-nowrap ml-4">
                    <p className="text-xs font-medium">{tx.size > 0 ? `${tx.size} bytes` : "—"}</p>
                    <p className="text-[11px] text-white/30">
                      {tx.fee > 0 ? `${(tx.fee * 1e8).toFixed(0)} sat fee` : "—"}
                    </p>
                  </div>
                </div>
              ))
            ) : (
              <div className="py-20 text-center">
                <Radio className="w-8 h-8 text-white/10 mx-auto mb-3" />
                <p className="text-white/20 text-sm">Mempool is empty</p>
                <p className="text-white/10 text-xs mt-1">All transactions are confirmed</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
