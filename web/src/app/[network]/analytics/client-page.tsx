"use client";

import { useEffect, useState, use } from "react";
import Link from "next/link";
import {
  AreaChart, Area, LineChart, Line, BarChart, Bar,
  XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid
} from "recharts";
import { Blocks, TrendingUp, Activity, BarChart3, ArrowLeft } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { AdBanner } from "@/components/AdBanner";
import { config } from "@/lib/config";

interface DiffPoint { number: number; timestamp: number; difficulty: number; }
interface DailyVolume { day: string; tx_count: number; volume: number; }
interface DailyBlocks { day: string; count: number; avg_difficulty: number; }

export default function AnalyticsPage({ params }: { params: Promise<{ network: string }> }) {
  const { network } = use(params);
  const [data, setData] = useState<{
    difficulty_chart: DiffPoint[];
    daily_volume: DailyVolume[];
    daily_blocks: DailyBlocks[];
  } | null>(null);
  const [coinInfo, setCoinInfo] = useState<any>(null);
  const [days, setDays] = useState(30);

  useEffect(() => {
    // Fetch coin info for header
    fetch(`${config.apiUrl}/coins`)
      .then(r => r.json())
      .then(coins => {
        const match = coins.find((c: any) => c.symbol.toLowerCase() === network.toLowerCase());
        if (match) setCoinInfo(match);
      });

    fetch(`${config.apiUrl}/${network}/analytics?days=${days}`)
      .then(r => r.json())
      .then(setData)
      .catch(console.error);
  }, [network, days]);

  const formatDate = (day: string) => {
    const d = new Date(day);
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  const formatNumber = (n: number) => {
    if (n >= 1e9) return (n / 1e9).toFixed(2) + "B";
    if (n >= 1e6) return (n / 1e6).toFixed(2) + "M";
    if (n >= 1e3) return (n / 1e3).toFixed(1) + "K";
    return n.toFixed(2);
  };

  return (
    <main className="min-h-screen bg-background text-foreground">
      <Navbar network={network} coinInfo={coinInfo} />

      {/* Ad Banner */}
      <div className="container mx-auto px-6">
        <AdBanner placement="analytics" />
      </div>

      <div className="container mx-auto px-6 py-8 max-w-6xl">
        {/* Period Selector */}
        <div className="flex items-center gap-2 mb-8">
          {[7, 30, 90, 365].map((d) => (
            <button
              key={d}
              onClick={() => setDays(d)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                days === d
                  ? "bg-blue-500/20 text-blue-400 border border-blue-500/30"
                  : "bg-white/5 text-white/40 border border-white/5 hover:bg-white/10"
              }`}
            >
              {d === 365 ? "1Y" : d === 90 ? "3M" : d === 30 ? "1M" : "7D"}
            </button>
          ))}
        </div>

        {!data ? (
          <div className="text-center text-white/20 py-20">Loading analytics...</div>
        ) : (
          <div className="grid gap-6">
            {/* Difficulty Chart */}
            <div className="rounded-2xl bg-white/[0.02] border border-white/[0.06] p-6">
              <div className="flex items-center gap-2 mb-6">
                <TrendingUp className="w-5 h-5 text-emerald-500" />
                <h2 className="text-lg font-bold">Mining Difficulty</h2>
              </div>
              <ResponsiveContainer width="100%" height={300}>
                <AreaChart data={data.difficulty_chart}>
                  <defs>
                    <linearGradient id="diffGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis
                    dataKey="number"
                    tick={{ fontSize: 10, fill: "rgba(255,255,255,0.3)" }}
                    tickFormatter={(v) => `#${(v / 1000).toFixed(0)}K`}
                  />
                  <YAxis
                    tick={{ fontSize: 10, fill: "rgba(255,255,255,0.3)" }}
                    tickFormatter={formatNumber}
                  />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#1a1b23", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 12, fontSize: 12 }}
                    labelStyle={{ color: "rgba(255,255,255,0.5)" }}
                    formatter={(v: unknown) => [formatNumber(Number(v)), "Difficulty"]}
                    labelFormatter={(v) => `Block #${v}`}
                  />
                  <Area type="monotone" dataKey="difficulty" stroke="#10b981" fill="url(#diffGrad)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            {/* Daily Transaction Volume */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-2xl bg-white/[0.02] border border-white/[0.06] p-6">
                <div className="flex items-center gap-2 mb-6">
                  <Activity className="w-5 h-5 text-blue-500" />
                  <h2 className="text-lg font-bold">Daily Transactions</h2>
                </div>
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={data.daily_volume || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                    <XAxis dataKey="day" tick={{ fontSize: 10, fill: "rgba(255,255,255,0.3)" }} tickFormatter={formatDate} />
                    <YAxis tick={{ fontSize: 10, fill: "rgba(255,255,255,0.3)" }} />
                    <Tooltip
                      contentStyle={{ backgroundColor: "#1a1b23", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 12, fontSize: 12 }}
                      formatter={(v: unknown) => [Number(v).toLocaleString(), "Transactions"]}
                      labelFormatter={(v: unknown) => formatDate(String(v))}
                    />
                    <Bar dataKey="tx_count" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="rounded-2xl bg-white/[0.02] border border-white/[0.06] p-6">
                <div className="flex items-center gap-2 mb-6">
                  <Blocks className="w-5 h-5 text-purple-500" />
                  <h2 className="text-lg font-bold">Daily Blocks</h2>
                </div>
                <ResponsiveContainer width="100%" height={250}>
                  <LineChart data={data.daily_blocks || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                    <XAxis dataKey="day" tick={{ fontSize: 10, fill: "rgba(255,255,255,0.3)" }} tickFormatter={formatDate} />
                    <YAxis tick={{ fontSize: 10, fill: "rgba(255,255,255,0.3)" }} />
                    <Tooltip
                      contentStyle={{ backgroundColor: "#1a1b23", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 12, fontSize: 12 }}
                      formatter={(v: unknown) => [Number(v).toLocaleString(), "Blocks"]}
                      labelFormatter={(v: unknown) => formatDate(String(v))}
                    />
                    <Line type="monotone" dataKey="count" stroke="#a855f7" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
