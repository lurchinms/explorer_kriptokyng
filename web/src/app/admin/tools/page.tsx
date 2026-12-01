"use client";
import { useEffect, useState, useCallback } from "react";
import { RefreshCcw, Trash2 } from "lucide-react";
import { config } from "@/lib/config";

interface Net { id:number; name:string; symbol:string; }
interface ReindexInfo { network:string; from:number; to:number; current:number; percent:number; elapsed_s:number; }

export default function AdminToolsPage() {
  const [nets, setNets] = useState<Net[]>([]);
  const [busy, setBusy] = useState(false);
  const [reIdx, setReIdx] = useState({ net: "", from: "", to: "" });
  const [reProg, setReProg] = useState<Record<string, ReindexInfo>>({});

  const load = useCallback(async () => {
    const tk = sessionStorage.getItem("atk");
    if (!tk) return;
    try {
      const hd = { "X-Admin-Token": tk };
      const [n, r] = await Promise.all([
        fetch(`${config.apiUrl}/admin/networks`, { headers: hd }),
        fetch(`${config.apiUrl}/admin/reindex/status`, { headers: hd })
      ]);
      if (n.ok) setNets(await n.json());
      if (r.ok) setReProg(await r.json());
    } catch (e) { console.error(e); }
  }, []);

  useEffect(() => {
    load();
    const i = setInterval(load, 8000);
    return () => clearInterval(i);
  }, [load]);

  const hd = (): Record<string, string> => ({ "Content-Type": "application/json", "X-Admin-Token": sessionStorage.getItem("atk") || "" });

  const wipe = async (s: string) => { if (!confirm(`WIPE ALL DATA for ${s}? This deletes all blocks, txs, and addresses.`)) return; await fetch(`${config.apiUrl}/admin/wipe/${s}`, { method: "POST", headers: hd() }); load(); };
  const reindex = async () => { if (!reIdx.net) return; setBusy(true); await fetch(`${config.apiUrl}/admin/reindex`, { method: "POST", headers: hd(), body: JSON.stringify({ network: reIdx.net, from: parseInt(reIdx.from) || 0, to: parseInt(reIdx.to) || 0 }) }); setBusy(false); load(); };

  return (
    <>
      <div className="rounded-lg bg-white/[0.02] border border-white/[0.05] p-5 space-y-4">
        <h3 className="text-xs font-bold text-white/30 uppercase flex items-center gap-1.5"><RefreshCcw className="w-3.5 h-3.5" />Manual Re-index</h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <select value={reIdx.net} onChange={e => setReIdx({ ...reIdx, net: e.target.value })} className="h-9 bg-white/5 border border-white/10 rounded px-2 text-xs text-white outline-none">
            <option value="">Select Network</option>
            {nets.map(n => <option key={n.id} value={n.symbol}>{n.name} ({n.symbol})</option>)}
          </select>
          <input placeholder="From block" value={reIdx.from} onChange={e => setReIdx({ ...reIdx, from: e.target.value })} className="h-9 bg-white/5 border border-white/10 rounded px-2 text-xs text-white outline-none" />
          <input placeholder="To block" value={reIdx.to} onChange={e => setReIdx({ ...reIdx, to: e.target.value })} className="h-9 bg-white/5 border border-white/10 rounded px-2 text-xs text-white outline-none" />
          <button onClick={reindex} disabled={!reIdx.net || busy} className="h-9 bg-amber-500 hover:bg-amber-600 disabled:opacity-30 text-black font-bold rounded text-xs">Start Re-index</button>
        </div>

        {/* Active reindex jobs */}
        {Object.keys(reProg).length > 0 && <div className="space-y-2 pt-2">
          <p className="text-[9px] font-bold text-white/25 uppercase">Active Jobs</p>
          {Object.values(reProg).map((j: any) => (
            <div key={j.network} className="flex items-center gap-3 bg-white/[0.03] rounded px-3 py-2">
              <span className="text-xs font-bold uppercase text-amber-400">{j.network}</span>
              <div className="flex-1 h-1.5 bg-white/5 rounded-full overflow-hidden"><div className="h-full bg-amber-500/70 rounded-full transition-all" style={{ width: `${j.percent}%` }} /></div>
              <span className="text-[10px] text-white/30">{j.percent?.toFixed(1)}% — Block {j.current?.toLocaleString()} / {j.to?.toLocaleString()}</span>
              <span className="text-[10px] text-white/20">{Math.floor(j.elapsed_s)}s</span>
            </div>
          ))}
        </div>}
      </div>

      <div className="rounded-lg bg-white/[0.02] border border-white/[0.05] p-5 space-y-3">
        <h3 className="text-xs font-bold text-white/30 uppercase flex items-center gap-1.5"><Trash2 className="w-3.5 h-3.5" />Data Management</h3>
        <p className="text-[10px] text-white/20">Wipe indexed data for a specific coin. This removes all blocks, transactions, and addresses from the database and resets the sync height.</p>
        <div className="flex flex-wrap gap-2">
          {nets.map(n => (
            <button key={n.id} onClick={() => wipe(n.symbol)} className="px-3 py-1.5 rounded border border-rose-500/20 text-rose-400 text-[10px] font-bold hover:bg-rose-500/10 flex items-center gap-1">
              <Trash2 className="w-2.5 h-2.5" />Wipe {n.symbol.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
