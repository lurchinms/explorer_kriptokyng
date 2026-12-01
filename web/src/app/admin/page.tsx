"use client";
import { useEffect, useState, useCallback } from "react";
import { Database, Zap, Users, Activity, HardDrive, Cpu, Clock, Server, Globe, RefreshCcw } from "lucide-react";
import { config } from "@/lib/config";

interface NetStat { symbol: string; name: string; is_enabled: boolean; last_height: number; block_count: number; tx_count: number; addr_count: number; sync_percent: number; }
interface SrvStat { goroutines: number; go_version: string; num_cpu: number; alloc_mb: number; sys_mb: number; gc_cycles: number; uptime_seconds: number; }
interface Stats { total_blocks: number; total_txs: number; total_addresses: number; active_networks: number; networks: NetStat[]; server: SrvStat; }

const fmt = (n?: number) => n?.toLocaleString() ?? "...";
const uptime = (s: number) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h > 0 ? `${h}h ${m}m` : `${m}m`; };

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  
  const load = useCallback(async () => {
    const tk = sessionStorage.getItem("atk");
    if (!tk) return;
    try {
      const res = await fetch(`${config.apiUrl}/admin/stats`, { headers: { "X-Admin-Token": tk } });
      if (res.ok) setStats(await res.json());
    } catch (e) { console.error(e); }
  }, []);

  useEffect(() => {
    load();
    const i = setInterval(load, 8000);
    return () => clearInterval(i);
  }, [load]);

  const sv = stats?.server;

  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[{ i: Database, l: "Blocks", v: stats?.total_blocks }, { i: Zap, l: "Transactions", v: stats?.total_txs }, { i: Users, l: "Addresses", v: stats?.total_addresses }, { i: Globe, l: "Networks", v: stats?.active_networks }].map((s, i) => (
          <div key={i} className="rounded-lg bg-white/[0.02] border border-white/[0.05] p-4">
            <div className="flex items-center gap-1.5 text-[9px] font-bold text-white/25 uppercase mb-1"><s.i className="w-3 h-3" />{s.l}</div>
            <p className="text-xl font-black">{fmt(s.v)}</p>
          </div>
        ))}
      </div>

      {sv && <div className="rounded-lg bg-white/[0.02] border border-white/[0.05] p-4">
        <h3 className="text-[9px] font-bold text-white/25 uppercase mb-3 flex items-center gap-1.5"><Server className="w-3 h-3" />Server</h3>
        <div className="grid grid-cols-3 md:grid-cols-6 gap-3">
          {[{ i: Cpu, l: "CPUs", v: sv.num_cpu }, { i: HardDrive, l: "RAM", v: `${sv.alloc_mb}MB` }, { i: Activity, l: "Goroutines", v: sv.goroutines }, { i: RefreshCcw, l: "GC", v: sv.gc_cycles }, { i: Clock, l: "Uptime", v: uptime(sv.uptime_seconds) }, { i: Zap, l: "Go", v: sv.go_version.replace("go", "") }].map((x, i) => (
            <div key={i} className="text-center"><x.i className="w-3.5 h-3.5 text-white/15 mx-auto mb-1" /><p className="text-xs font-bold">{x.v}</p><p className="text-[8px] text-white/20 uppercase">{x.l}</p></div>
          ))}
        </div>
      </div>}

      {/* Per-coin stats */}
      <div className="rounded-lg bg-white/[0.02] border border-white/[0.05] overflow-hidden">
        <div className="px-4 py-3 border-b border-white/5"><h3 className="text-[9px] font-bold text-white/25 uppercase">Network Overview</h3></div>
        {stats?.networks?.map(n => (
          <div key={n.symbol} className="flex items-center justify-between px-4 py-3 border-b border-white/[0.03] last:border-0">
            <div><span className="font-bold text-sm">{n.name}</span> <span className="text-[10px] text-white/20 uppercase ml-1">{n.symbol}</span>
              <span className={`ml-2 text-[8px] px-1.5 py-0.5 rounded ${n.is_enabled ? "bg-emerald-500/10 text-emerald-400" : "bg-white/5 text-white/30"}`}>{n.is_enabled ? "ACTIVE" : "OFF"}</span>
            </div>
            <div className="flex items-center gap-6 text-[10px] text-white/30">
              <span>Blocks: {n.block_count.toLocaleString()}</span><span>TXs: {n.tx_count.toLocaleString()}</span><span>Addrs: {n.addr_count.toLocaleString()}</span>
              <div className="w-20 h-1.5 bg-white/5 rounded-full overflow-hidden"><div className="h-full bg-amber-500/60 rounded-full" style={{ width: `${n.sync_percent}%` }} /></div>
              <span className="w-12 text-right">{n.sync_percent.toFixed(1)}%</span>
            </div>
          </div>
        ))}
        {!stats?.networks?.length && <div className="py-6 text-center text-white/15 text-xs">Loading data...</div>}
      </div>
    </>
  );
}

// Ensure RefreshCcw is imported for the server GC icon. Wait, I'll add it to imports above.
