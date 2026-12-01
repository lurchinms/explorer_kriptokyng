"use client";

import { useEffect, useState, use } from "react";
import {
  ArrowRight, ArrowDown, Clock, Zap, Box, Hash, Blocks, ChevronRight,
  Wallet, ExternalLink, Copy, CheckCircle
} from "lucide-react";
import Link from "next/link";
import { config } from "@/lib/config";
import { Transaction, CoinInfo, satoshiToDisplay, timeAgo } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Navbar } from "@/components/Navbar";
import { AdBanner } from "@/components/AdBanner";

export default function TransactionDetail({ params }: { params: Promise<{ network: string; hash: string }> }) {
  const { network, hash } = use(params);
  const [tx, setTx] = useState<Transaction | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [coinInfo, setCoinInfo] = useState<CoinInfo | null>(null);
  const [isMounted, setIsMounted] = useState(false);
  const [copiedHash, setCopiedHash] = useState(false);

  useEffect(() => { setIsMounted(true); }, []);

  const themeColor = coinInfo?.color || "#3b82f6";
  const coinSymbol = coinInfo?.coin_name || network.toUpperCase();

  useEffect(() => {
    fetch(`${config.apiUrl}/coins`)
      .then(res => res.json())
      .then((coins: CoinInfo[]) => {
        const match = coins.find(c => c.symbol === network);
        if (match) setCoinInfo(match);
      })
      .catch(console.error);
  }, [network]);

  useEffect(() => {
    const fetchTx = async () => {
      try {
        const res = await fetch(`${config.apiUrl}/${network}/tx/${hash}`);
        if (!res.ok) throw new Error("Failed to fetch transaction");
        const data = await res.json();
        setTx(data);
      } catch (e) {
        console.error(e);
      } finally {
        setIsLoading(false);
      }
    };
    fetchTx();
  }, [hash, network]);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedHash(true);
    setTimeout(() => setCopiedHash(false), 2000);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#0a0b0f] flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-2 border-white/10 border-t-white/40 rounded-full animate-spin mx-auto" />
          <p className="text-white/30 text-xs uppercase tracking-wider font-bold">Loading Transaction...</p>
        </div>
      </div>
    );
  }

  if (!tx) {
    return (
      <div className="min-h-screen bg-[#0a0b0f] flex items-center justify-center">
        <div className="text-center space-y-4">
          <Zap className="w-12 h-12 text-white/10 mx-auto" />
          <p className="text-white/40 font-bold">Transaction Not Found</p>
          <Link href={`/${network}`} className="text-sm underline" style={{ color: themeColor }}>
            Back to Explorer
          </Link>
        </div>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-background text-foreground">
      <Navbar network={network} coinInfo={coinInfo} />

      {/* Ad Banner */}
      <div className="container mx-auto px-6">
        <AdBanner placement="tx_detail" />
      </div>

      {/* TX Header */}
      <div className="border-b border-white/5">
        <div className="container mx-auto px-6 py-8">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center"
                style={{ background: `${themeColor}15`, border: `1px solid ${themeColor}30` }}
              >
                <Zap className="w-5 h-5" style={{ color: themeColor }} />
              </div>
              <h1 className="text-2xl font-black tracking-tight">Transaction</h1>
              {tx.is_coinbase && (
                <Badge className="text-[9px] font-bold bg-amber-500/10 text-amber-400 border-amber-500/20">
                  COINBASE
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-2">
              <p className="text-xs font-mono text-white/40 break-all select-all">{tx.hash}</p>
              <button
                onClick={() => copyToClipboard(tx.hash)}
                className="text-white/20 hover:text-white/50 transition-colors flex-shrink-0"
              >
                {copiedHash ? <CheckCircle className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-8 space-y-6">
        {/* Summary Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            {
              icon: <Box className="w-4 h-4" />,
              label: "In Block",
              value: `#${tx.block_height.toLocaleString()}`,
              link: `/${network}/blocks/${tx.block_height}`,
            },
            {
              icon: <Clock className="w-4 h-4" />,
              label: "Timestamp",
              value: isMounted ? new Date(tx.timestamp * 1000).toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : "---",
              sub: isMounted ? timeAgo(tx.timestamp) : "",
            },
            {
              icon: <Zap className="w-4 h-4" />,
              label: "Fee",
              value: `${satoshiToDisplay(tx.fee)} ${coinSymbol}`,
              sub: coinInfo?.current_price && coinInfo.current_price > 0 
                ? `≈ $${((tx.fee / 1e8) * coinInfo.current_price).toLocaleString(undefined, { maximumFractionDigits: 4 })}` 
                : tx.size > 0 ? `${(tx.fee / tx.size).toFixed(1)} sat/byte` : "",
            },
            {
              icon: <Hash className="w-4 h-4" />,
              label: "Size",
              value: `${tx.size.toLocaleString()} bytes`,
              sub: tx.weight > 0 ? `${tx.weight} weight` : "",
            },
          ].map((stat, i) => (
            <div key={i} className="rounded-xl bg-white/[0.02] border border-white/[0.06] p-5 space-y-2">
              <div className="flex items-center gap-2 text-[10px] font-bold text-white/30 uppercase tracking-wider">
                {stat.icon}
                {stat.label}
              </div>
              {stat.link ? (
                <Link href={stat.link} className="text-sm font-bold block" style={{ color: themeColor }}>
                  {stat.value}
                </Link>
              ) : (
                <p className="text-sm font-bold">{stat.value}</p>
              )}
              {stat.sub && <p className="text-[11px] text-white/20">{stat.sub}</p>}
            </div>
          ))}
        </div>

        {/* Value Summary */}
        <div className="rounded-xl bg-white/[0.02] border border-white/[0.06] p-5">
          <div className="grid grid-cols-3 gap-6">
            <div className="space-y-1">
              <p className="text-[10px] font-bold text-white/30 uppercase tracking-wider">Total Input</p>
              <p className="text-lg font-bold">
                {satoshiToDisplay(tx.total_input)} <span className="text-sm text-white/30">{coinSymbol}</span>
              </p>
              {coinInfo?.current_price && coinInfo.current_price > 0 && (
                <p className="text-[11px] text-white/20 font-mono">
                  ≈ ${((tx.total_input / 1e8) * coinInfo.current_price).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                </p>
              )}
            </div>
            <div className="space-y-1">
              <p className="text-[10px] font-bold text-white/30 uppercase tracking-wider">Total Output</p>
              <p className="text-lg font-bold">
                {satoshiToDisplay(tx.total_output)} <span className="text-sm text-white/30">{coinSymbol}</span>
              </p>
              {coinInfo?.current_price && coinInfo.current_price > 0 && (
                <p className="text-[11px] text-white/20 font-mono">
                  ≈ ${((tx.total_output / 1e8) * coinInfo.current_price).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                </p>
              )}
            </div>
            <div className="space-y-1">
              <p className="text-[10px] font-bold text-white/30 uppercase tracking-wider">Fee</p>
              <p className="text-lg font-bold text-rose-400">
                {satoshiToDisplay(tx.fee)} <span className="text-sm text-rose-400/50">{coinSymbol}</span>
              </p>
            </div>
          </div>
        </div>

        {/* Inputs/Outputs Flow Visualization */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Inputs */}
          <div className="rounded-xl bg-white/[0.02] border border-white/[0.06] overflow-hidden">
            <div className="px-5 py-3 border-b border-white/5 flex items-center justify-between">
              <span className="text-xs font-bold text-white/40 uppercase tracking-wider">
                Inputs ({tx.inputs?.length || tx.input_count})
              </span>
              <Badge variant="outline" className="text-[9px] border-white/10 text-white/30">VIN</Badge>
            </div>
            <div className="divide-y divide-white/[0.03] max-h-[400px] overflow-y-auto">
              {tx.is_coinbase ? (
                <div className="px-5 py-4 flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-amber-500/10 flex items-center justify-center">
                    <Zap className="w-4 h-4 text-amber-400" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-amber-400">Coinbase</p>
                    <p className="text-[11px] text-white/30">Newly generated coins</p>
                  </div>
                </div>
              ) : tx.inputs && tx.inputs.length > 0 ? (
                tx.inputs.map((input, i) => (
                  <div key={i} className="px-5 py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      {input.address ? (
                        <Link
                          href={`/${network}/address/${input.address}`}
                          className="text-xs font-mono truncate block hover:underline"
                          style={{ color: themeColor }}
                        >
                          {input.address}
                        </Link>
                      ) : (
                        <span className="text-xs text-white/30 italic">Unknown</span>
                      )}
                      <p className="text-[10px] text-white/20 mt-1">
                        from {input.prev_tx_hash?.slice(0, 16)}...:{input.prev_vout_index}
                      </p>
                    </div>
                    <span className="text-xs font-bold whitespace-nowrap text-rose-400">
                      -{satoshiToDisplay(input.value)} {coinSymbol}
                    </span>
                  </div>
                ))
              ) : (
                <div className="py-8 text-center text-white/20 text-xs">No input data available</div>
              )}
            </div>
          </div>

          {/* Outputs */}
          <div className="rounded-xl bg-white/[0.02] border border-white/[0.06] overflow-hidden">
            <div className="px-5 py-3 border-b border-white/5 flex items-center justify-between">
              <span className="text-xs font-bold text-white/40 uppercase tracking-wider">
                Outputs ({tx.outputs?.length || tx.output_count})
              </span>
              <Badge variant="outline" className="text-[9px] border-white/10 text-white/30">VOUT</Badge>
            </div>
            <div className="divide-y divide-white/[0.03] max-h-[400px] overflow-y-auto">
              {tx.outputs && tx.outputs.length > 0 ? (
                tx.outputs.map((output, i) => (
                  <div key={i} className="px-5 py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      {output.address ? (
                        <Link
                          href={`/${network}/address/${output.address}`}
                          className="text-xs font-mono truncate block hover:underline"
                          style={{ color: themeColor }}
                        >
                          {output.address}
                        </Link>
                      ) : (
                        <span className="text-xs text-white/30 italic">OP_RETURN / Unspendable</span>
                      )}
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-[10px] text-white/20">#{output.vout_index}</span>
                        {output.is_spent ? (
                          <Badge className="text-[8px] h-4 px-1.5 bg-rose-500/10 text-rose-400 border-rose-500/20">
                            SPENT
                          </Badge>
                        ) : (
                          <Badge className="text-[8px] h-4 px-1.5 bg-emerald-500/10 text-emerald-400 border-emerald-500/20">
                            UTXO
                          </Badge>
                        )}
                        {output.script_type && (
                          <span className="text-[9px] text-white/15 uppercase">{output.script_type}</span>
                        )}
                      </div>
                    </div>
                    <span className="text-xs font-bold whitespace-nowrap text-emerald-400">
                      +{satoshiToDisplay(output.value)} {coinSymbol}
                    </span>
                  </div>
                ))
              ) : (
                <div className="py-8 text-center text-white/20 text-xs">No output data available</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
