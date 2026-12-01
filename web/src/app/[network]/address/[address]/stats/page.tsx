"use client";

import { useEffect, useState, use } from "react";
import {
  Wallet, TrendingUp, TrendingDown, Clock, Blocks, ChevronRight, Activity, ArrowUpRight
} from "lucide-react";
import Link from "next/link";
import { config } from "@/lib/config";
import { CoinInfo, satoshiToDisplay } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import {
  ComposedChart,
  Area,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

type DataPoint = {
  timestamp: number;
  balance: number;
  credit: number;
  debit: number;
};

const formatValue = (val: number) => {
  if (val >= 1000000000) return (val / 1000000000).toFixed(2) + "B";
  if (val >= 1000000) return (val / 1000000).toFixed(2) + "M";
  if (val >= 1000) return (val / 1000).toFixed(2) + "K";
  return val.toFixed(2);
};

type StatsData = {
  address: string;
  balance: number;
  total_received: number;
  total_sent: number;
  ath_balance: number;
  chart_data: DataPoint[];
};

export default function AddressStats({ params }: { params: Promise<{ network: string; address: string }> }) {
  const { network, address: addressHash } = use(params);
  const [stats, setStats] = useState<StatsData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [interval, setIntervalVal] = useState<"weekly" | "monthly">("monthly");
  const [coinInfo, setCoinInfo] = useState<CoinInfo | null>(null);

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
    const fetchStats = async () => {
      setIsLoading(true);
      try {
        const res = await fetch(`${config.apiUrl}/${network}/address/${addressHash}/stats?interval=${interval}`);
        if (!res.ok) throw new Error("Failed to fetch address stats");
        const data = await res.json();
        setStats(data);
      } catch (e) {
        console.error(e);
      } finally {
        setIsLoading(false);
      }
    };
    fetchStats();
  }, [addressHash, network, interval]);

  if (isLoading && !stats) {
    return (
      <div className="min-h-screen bg-[#0a0b0f] flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-2 border-white/10 border-t-white/40 rounded-full animate-spin mx-auto" />
          <p className="text-white/30 text-xs uppercase tracking-wider font-bold">Loading Stats...</p>
        </div>
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="min-h-screen bg-[#0a0b0f] flex items-center justify-center">
        <div className="text-center space-y-4">
          <Activity className="w-12 h-12 text-white/10 mx-auto" />
          <p className="text-white/40 font-bold">Stats Not Found</p>
          <Link href={`/${network}`} className="text-sm underline" style={{ color: themeColor }}>
            Back to Explorer
          </Link>
        </div>
      </div>
    );
  }

  // Format chart data for Recharts
  const formattedChartData = stats.chart_data.map((point) => {
    const date = point.timestamp > 0 ? new Date(point.timestamp * 1000) : new Date();
    const cleanNum = (s: string) => parseFloat(s.replace(/,/g, ''));
    
    let timeLabel = date.toLocaleString(undefined, { month: 'short', year: 'numeric' });
    if (interval === "weekly") {
      timeLabel = `Wk of ${date.toLocaleString(undefined, { month: 'short', day: 'numeric' })}`;
    }

    return {
      time: timeLabel,
      balanceDisp: cleanNum(satoshiToDisplay(point.balance)),
      creditDisp: cleanNum(satoshiToDisplay(point.credit)),
      debitDisp: cleanNum(satoshiToDisplay(point.debit)),
    };
  });

  return (
    <main className="min-h-screen bg-[#0a0b0f] text-white">
      {/* Nav */}
      <nav className="border-b border-white/5">
        <div className="container mx-auto px-6 h-14 flex items-center gap-2 text-sm">
          <Link href="/" className="text-white/40 hover:text-white transition-colors">
            <Blocks className="w-5 h-5" />
          </Link>
          <ChevronRight className="w-3.5 h-3.5 text-white/20" />
          <Link href={`/${network}`} className="text-white/40 hover:text-white transition-colors">
            {coinInfo?.name || network.toUpperCase()}
          </Link>
          <ChevronRight className="w-3.5 h-3.5 text-white/20" />
          <Link href={`/${network}/address/${addressHash}`} className="text-white/40 hover:text-white transition-colors">
            Address
          </Link>
          <ChevronRight className="w-3.5 h-3.5 text-white/20" />
          <span className="font-bold text-white/60">Stats</span>
        </div>
      </nav>

      {/* Header */}
      <div className="border-b border-white/5 bg-white/[0.01]">
        <div className="container mx-auto px-6 py-10">
          <div className="flex items-start gap-4">
            <div
              className="w-12 h-12 rounded-xl flex items-center justify-center mt-1"
              style={{ background: `${themeColor}15`, border: `1px solid ${themeColor}30` }}
            >
              <Activity className="w-6 h-6" style={{ color: themeColor }} />
            </div>
            <div>
              <div className="flex items-center gap-3 mb-2">
                <h1 className="text-3xl font-black tracking-tight">Address Analytics</h1>
                <div className="flex items-center gap-2">
                  <Badge className="text-[10px] font-bold uppercase tracking-widest bg-white/5 text-white/50 border-white/10">
                    {coinSymbol}
                  </Badge>
                  {coinInfo?.current_price && coinInfo.current_price > 0 && (
                    <Badge className="text-[10px] font-bold bg-white/5 border-white/10 text-white/40">
                      ${coinInfo.current_price.toLocaleString()}
                      {coinInfo.price_change_24h !== 0 && (
                        <span className={`ml-1 ${coinInfo.price_change_24h > 0 ? "text-emerald-500" : "text-rose-500"}`}>
                          {coinInfo.price_change_24h > 0 ? "▲" : "▼"}{Math.abs(coinInfo.price_change_24h).toFixed(1)}%
                        </span>
                      )}
                    </Badge>
                  )}
                </div>
              </div>
              <p className="text-sm font-mono text-white/50 break-all select-all">{addressHash}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-8 space-y-6">
        {/* KPI Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl bg-white/[0.02] border border-white/[0.06] p-6 space-y-3 relative overflow-hidden">
            <div className="absolute top-0 right-0 p-6 opacity-5">
              <Wallet className="w-16 h-16" />
            </div>
            <div className="flex items-center gap-2 text-[10px] font-bold text-white/40 uppercase tracking-widest">
              Current Balance
            </div>
            <div>
              <p className="text-2xl font-black" style={{ color: themeColor }}>
                {satoshiToDisplay(stats.balance)}
              </p>
              <div className="flex items-center gap-2 mt-1">
                <p className="text-xs font-medium text-white/30">{coinSymbol}</p>
                {coinInfo?.current_price && coinInfo.current_price > 0 && (
                  <p className="text-[10px] text-white/20 font-mono">
                    ≈ ${((stats.balance / 1e8) * coinInfo.current_price).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-white/[0.02] border border-white/[0.06] p-6 space-y-3 relative overflow-hidden">
            <div className="absolute top-0 right-0 p-6 opacity-5">
              <ArrowUpRight className="w-16 h-16" />
            </div>
            <div className="flex items-center gap-2 text-[10px] font-bold text-white/40 uppercase tracking-widest">
              All-Time High Balance
            </div>
            <div>
              <p className="text-2xl font-black text-amber-400">
                {satoshiToDisplay(stats.ath_balance)}
              </p>
              <div className="flex items-center gap-2 mt-1">
                <p className="text-xs font-medium text-white/30">{coinSymbol}</p>
                {coinInfo?.current_price && coinInfo.current_price > 0 && (
                  <p className="text-[10px] text-white/20 font-mono">
                    ≈ ${((stats.ath_balance / 1e8) * coinInfo.current_price).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-white/[0.02] border border-white/[0.06] p-6 space-y-3 relative overflow-hidden">
            <div className="absolute top-0 right-0 p-6 opacity-5 text-emerald-500">
              <TrendingUp className="w-16 h-16" />
            </div>
            <div className="flex items-center gap-2 text-[10px] font-bold text-emerald-500/60 uppercase tracking-widest">
              Total Credits (Received)
            </div>
            <div>
              <p className="text-2xl font-black text-emerald-400">
                +{satoshiToDisplay(stats.total_received)}
              </p>
              <p className="text-xs font-medium text-white/30 mt-1">{coinSymbol}</p>
            </div>
          </div>

          <div className="rounded-2xl bg-white/[0.02] border border-white/[0.06] p-6 space-y-3 relative overflow-hidden">
            <div className="absolute top-0 right-0 p-6 opacity-5 text-rose-500">
              <TrendingDown className="w-16 h-16" />
            </div>
            <div className="flex items-center gap-2 text-[10px] font-bold text-rose-500/60 uppercase tracking-widest">
              Total Debits (Sent)
            </div>
            <div>
              <p className="text-2xl font-black text-rose-400">
                -{satoshiToDisplay(stats.total_sent)}
              </p>
              <p className="text-xs font-medium text-white/30 mt-1">{coinSymbol}</p>
            </div>
          </div>
        </div>

        {/* Chart */}
        <div className="rounded-2xl bg-white/[0.02] border border-white/[0.06] p-6">
          <div className="mb-6 flex items-center justify-between">
            <h2 className="text-lg font-bold">Address Growth & Activity</h2>
            <div className="flex items-center gap-2">
              <div className="flex bg-white/5 rounded-lg p-1 border border-white/10">
                <button
                  onClick={() => setIntervalVal("weekly")}
                  className={`px-3 py-1 rounded-md text-[10px] font-bold uppercase tracking-widest transition-all ${
                    interval === "weekly" ? "bg-white/10 text-white shadow-lg" : "text-white/40 hover:text-white/60"
                  }`}
                >
                  Weekly
                </button>
                <button
                  onClick={() => setIntervalVal("monthly")}
                  className={`px-3 py-1 rounded-md text-[10px] font-bold uppercase tracking-widest transition-all ${
                    interval === "monthly" ? "bg-white/10 text-white shadow-lg" : "text-white/40 hover:text-white/60"
                  }`}
                >
                  Monthly
                </button>
              </div>
              <Badge className="bg-white/5 text-white/50 border-white/10 hidden sm:block">Full History</Badge>
            </div>
          </div>
          
          <div className="h-[450px] w-full">
            {formattedChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={formattedChartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorBalance" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={themeColor} stopOpacity={0.2} />
                      <stop offset="95%" stopColor={themeColor} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#ffffff08" vertical={false} />
                  <XAxis 
                    dataKey="time" 
                    stroke="#ffffff30" 
                    fontSize={10} 
                    tickLine={false} 
                    axisLine={false} 
                    minTickGap={40}
                  />
                  <YAxis 
                    yAxisId="left"
                    stroke="#ffffff30" 
                    fontSize={10} 
                    tickLine={false} 
                    axisLine={false} 
                    tickFormatter={formatValue}
                  />
                  <YAxis 
                    yAxisId="right"
                    orientation="right"
                    stroke="#ffffff05" 
                    fontSize={10} 
                    tickLine={false} 
                    axisLine={false} 
                    tickFormatter={formatValue}
                  />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: '#0a0b0f', 
                      borderColor: '#ffffff1a', 
                      borderRadius: '16px',
                      color: '#fff',
                      fontSize: '12px',
                      boxShadow: '0 20px 40px rgba(0,0,0,0.4)'
                    }}
                    itemStyle={{ fontWeight: 'bold' }}
                    formatter={(value: any, name: any) => [formatValue(Number(value)), name]}
                  />
                  <Area 
                    yAxisId="left"
                    type="monotone" 
                    dataKey="balanceDisp" 
                    name="Balance"
                    stroke={themeColor} 
                    strokeWidth={3}
                    fillOpacity={1} 
                    fill="url(#colorBalance)" 
                    activeDot={{ r: 6, stroke: themeColor, strokeWidth: 2 }}
                  />
                  {/* Overlay bars on secondary axis to prevent scaling issues */}
                  <Bar 
                    yAxisId="right" 
                    dataKey="creditDisp" 
                    name="Received" 
                    fill="#10b981" 
                    radius={[4, 4, 0, 0]} 
                    opacity={0.4} 
                    barSize={interval === "weekly" ? 10 : 25} 
                  />
                  <Bar 
                    yAxisId="right" 
                    dataKey="debitDisp" 
                    name="Sent" 
                    fill="#f43f5e" 
                    radius={[4, 4, 0, 0]} 
                    opacity={0.4} 
                    barSize={interval === "weekly" ? 10 : 25} 
                  />
                </ComposedChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-white/20 text-sm">
                Not enough data points to generate chart.
              </div>
            )}
          </div>
        </div>

      </div>
    </main>
  );
}
