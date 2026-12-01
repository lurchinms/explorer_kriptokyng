"use client";

import { useEffect, useState, use } from "react";
import { Clock, Database, Zap, Box, ArrowRight, ShieldCheck, Hash, Blocks, ChevronRight } from "lucide-react";
import Link from "next/link";
import { config } from "@/lib/config";
import { Block, CoinInfo, satoshiToDisplay, timeAgo } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Navbar } from "@/components/Navbar";
import { AdBanner } from "@/components/AdBanner";

export default function BlockDetail({ params }: { params: Promise<{ network: string; id: string }> }) {
  const { network, id } = use(params);
  const [block, setBlock] = useState<Block | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [coinInfo, setCoinInfo] = useState<CoinInfo | null>(null);
  const [activeTab, setActiveTab] = useState<"overview" | "transactions">("overview");
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => { setIsMounted(true); }, []);

  const themeColor = coinInfo?.color || "#3b82f6";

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
    const fetchBlock = async () => {
      try {
        const res = await fetch(`${config.apiUrl}/${network}/block/${id}`);
        if (!res.ok) throw new Error("Failed to fetch block");
        const data = await res.json();
        setBlock(data);
      } catch (e) {
        console.error(e);
      } finally {
        setIsLoading(false);
      }
    };
    fetchBlock();
  }, [id, network]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#0a0b0f] flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-2 border-white/10 border-t-white/40 rounded-full animate-spin mx-auto" />
          <p className="text-white/30 text-xs uppercase tracking-wider font-bold">Loading Block #{id}</p>
        </div>
      </div>
    );
  }

  if (!block) {
    return (
      <div className="min-h-screen bg-[#0a0b0f] flex items-center justify-center">
        <div className="text-center space-y-4">
          <Database className="w-12 h-12 text-white/10 mx-auto" />
          <p className="text-white/40 font-bold">Block Not Found</p>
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
        <AdBanner placement="block_detail" />
      </div>

      {/* Block Header */}
      <div className="border-b border-white/5">
        <div className="container mx-auto px-6 py-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <div
                  className="w-12 h-12 rounded-xl flex items-center justify-center"
                  style={{ background: `${themeColor}15`, border: `1px solid ${themeColor}30` }}
                >
                  <Box className="w-6 h-6" style={{ color: themeColor }} />
                </div>
                <div>
                  <h1 className="text-3xl font-black tracking-tight">
                    Block <span style={{ color: themeColor }}>#{block.number.toLocaleString()}</span>
                  </h1>
                  <p className="text-xs font-mono text-white/30 break-all select-all mt-1">{block.hash}</p>
                </div>
              </div>
            </div>
            <Badge
              variant="outline"
              className="text-[10px] font-bold h-7 px-3 w-fit"
              style={{ borderColor: `${themeColor}40`, color: themeColor }}
            >
              {coinInfo?.name || network.toUpperCase()} NETWORK
            </Badge>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-8 space-y-6">
        {/* Stats Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            {
              icon: <Clock className="w-4 h-4" />,
              label: "Block Time",
              value: isMounted ? new Date(block.timestamp * 1000).toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : "---",
              sub: isMounted ? timeAgo(block.timestamp) : "",
            },
            {
              icon: <Zap className="w-4 h-4" />,
              label: "Transactions",
              value: block.tx_count.toString(),
              sub: "in this block",
            },
            {
              icon: <Box className="w-4 h-4" />,
              label: "Block Size",
              value: block.size > 1048576
                ? `${(block.size / 1048576).toFixed(2)} MB`
                : `${(block.size / 1024).toFixed(1)} KB`,
              sub: `${block.weight} weight`,
            },
            {
              icon: <Hash className="w-4 h-4" />,
              label: "Difficulty",
              value: block.difficulty ? block.difficulty.toLocaleString(undefined, { maximumFractionDigits: 2 }) : "N/A",
              sub: `version 0x${block.version.toString(16)}`,
            },
          ].map((stat, i) => (
            <div key={i} className="rounded-xl bg-white/[0.02] border border-white/[0.06] p-5 space-y-2">
              <div className="flex items-center gap-2 text-[10px] font-bold text-white/30 uppercase tracking-wider">
                {stat.icon}
                {stat.label}
              </div>
              <p className="text-sm font-bold">{stat.value}</p>
              {stat.sub && <p className="text-[11px] text-white/20">{stat.sub}</p>}
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 border-b border-white/5 pb-px">
          {(["overview", "transactions"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2.5 text-xs font-bold uppercase tracking-wider transition-colors relative ${
                activeTab === tab
                  ? "text-white"
                  : "text-white/30 hover:text-white/60"
              }`}
            >
              {tab}
              {activeTab === tab && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5" style={{ backgroundColor: themeColor }} />
              )}
            </button>
          ))}
        </div>

        {/* Tab Content: Overview */}
        {activeTab === "overview" && (
          <div className="rounded-xl bg-white/[0.02] border border-white/[0.06] overflow-hidden">
            <div className="divide-y divide-white/5">
              {[
                { label: "Block Hash", value: block.hash, mono: true },
                { label: "Parent Hash", value: block.parent_hash, mono: true, link: true },
                { label: "Merkle Root", value: block.merkle_root, mono: true },
                { label: "Bits", value: block.bits, mono: true },
                { label: "Nonce", value: block.nonce.toLocaleString() },
                { label: "Version", value: `0x${block.version.toString(16)} (${block.version})` },
              ].map((row, i) => (
                <div key={i} className="grid grid-cols-12 gap-4 px-5 py-3.5 items-start">
                  <div className="col-span-3 text-[11px] font-semibold text-white/30 uppercase tracking-wider pt-0.5">
                    {row.label}
                  </div>
                  <div className="col-span-9">
                    {row.link && row.value ? (
                      <Link
                        href={`/${network}/blocks/${row.value}`}
                        className={`text-sm break-all ${row.mono ? "font-mono" : ""}`}
                        style={{ color: themeColor }}
                      >
                        {row.value}
                      </Link>
                    ) : (
                      <span className={`text-sm break-all ${row.mono ? "font-mono text-white/60" : ""}`}>
                        {row.value || "N/A"}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab Content: Transactions */}
        {activeTab === "transactions" && (
          <div className="rounded-xl bg-white/[0.02] border border-white/[0.06] overflow-hidden">
            <div className="px-5 py-3 border-b border-white/5 flex items-center justify-between">
              <span className="text-xs font-bold text-white/40">{block.transactions?.length || 0} transactions</span>
            </div>
            <div className="divide-y divide-white/[0.03]">
              {block.transactions && block.transactions.length > 0 ? (
                block.transactions.map((tx) => (
                  <Link
                    key={tx.hash}
                    href={`/${network}/tx/${tx.hash}`}
                    className="flex items-center justify-between px-5 py-3.5 hover:bg-white/[0.02] transition-colors group"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-mono truncate max-w-[400px]" style={{ color: themeColor }}>
                        {tx.hash}
                      </p>
                      <p className="text-[11px] text-white/30 mt-1">
                        {tx.input_count || "?"} inputs → {tx.output_count || "?"} outputs
                      </p>
                    </div>
                    <div className="flex items-center gap-3 ml-4">
                      <div className="text-right">
                        <p className="text-xs font-medium">
                          {satoshiToDisplay(tx.total_output || 0)} <span className="text-white/30">{coinInfo?.coin_name || network.toUpperCase()}</span>
                        </p>
                        {tx.fee > 0 && (
                          <p className="text-[10px] text-white/20">
                            fee: {satoshiToDisplay(tx.fee)}
                          </p>
                        )}
                      </div>
                      <ArrowRight className="w-4 h-4 text-white/20 group-hover:text-white/50 transition-colors" />
                    </div>
                  </Link>
                ))
              ) : (
                <div className="py-16 text-center text-white/20 text-xs">
                  No transaction records found for this block.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
