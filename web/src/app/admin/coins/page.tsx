"use client";
import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Plus, Power, PowerOff, Trash2, Pencil, RefreshCcw } from "lucide-react";
import { FaGlobe, FaGithub, FaTwitter, FaDiscord, FaTelegram } from "react-icons/fa";
import { config } from "@/lib/config";

interface NetStat { symbol:string; name:string; is_enabled:boolean; last_height:number; block_count:number; tx_count:number; addr_count:number; sync_percent:number; }
interface Stats { networks:NetStat[]; }
interface Net { id:number; name:string; symbol:string; coin_name:string; icon:string; logo_url:string; color:string; decimals:number; rpc_host:string; rpc_port:string; rpc_user:string; rpc_pass:string; is_enabled:boolean; last_height:number; description:string; website:string; github:string; twitter:string; discord:string; telegram:string; price_api_url:string; algorithm:string; block_time_seconds:number; block_reward:number; }

export default function AdminCoinsPage() {
  const router = useRouter();
  const [stats, setStats] = useState<Stats | null>(null);
  const [nets, setNets] = useState<Net[]>([]);

  const load = useCallback(async () => {
    const tk = sessionStorage.getItem("atk");
    if (!tk) return;
    try {
      const hd = { "X-Admin-Token": tk };
      const [s, n] = await Promise.all([
        fetch(`${config.apiUrl}/admin/stats`, { headers: hd }),
        fetch(`${config.apiUrl}/admin/networks`, { headers: hd })
      ]);
      if (s.ok) setStats(await s.json());
      if (n.ok) setNets(await n.json());
    } catch (e) { console.error(e); }
  }, []);

  useEffect(() => {
    load();
    const i = setInterval(load, 8000);
    return () => clearInterval(i);
  }, [load]);

  const hd = (): Record<string, string> => ({ "Content-Type": "application/json", "X-Admin-Token": sessionStorage.getItem("atk") || "" });

  const del = async (id: number, s: string) => { if (!confirm(`Delete ${s}?`)) return; await fetch(`${config.apiUrl}/admin/networks/${id}`, { method: "DELETE", headers: hd() }); load(); };
  const toggle = async (id: number, en: boolean) => { await fetch(`${config.apiUrl}/admin/networks/${id}`, { method: "PATCH", headers: hd(), body: JSON.stringify({ is_enabled: en }) }); load(); };
  const wipe = async (s: string) => { if (!confirm(`WIPE ALL DATA for ${s}? This deletes all blocks, txs, and addresses.`)) return; await fetch(`${config.apiUrl}/admin/wipe/${s}`, { method: "POST", headers: hd() }); load(); };

  return (
    <>
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-lg font-bold">Coin Management</h2>
        <button onClick={() => router.push("/admin/coins/new")} className="flex items-center gap-1 px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-black font-bold rounded text-xs"><Plus className="w-3 h-3" />Add Coin</button>
      </div>

      <div className="rounded-lg bg-white/[0.02] border border-white/[0.05] overflow-hidden divide-y divide-white/[0.03]">
        {nets.map(n => {
          const ns = stats?.networks?.find(x => x.symbol === n.symbol); return (
            <div key={n.id} className="flex items-center justify-between px-4 py-3 hover:bg-white/[0.02] transition">
              <div className="flex items-center gap-3 min-w-0">
                {n.logo_url ? <img src={n.logo_url} className="w-8 h-8 rounded-lg object-cover bg-white/5" alt={n.name} /> : <div className="w-8 h-8 rounded-lg flex items-center justify-center text-base" style={{ background: `${n.color}15`, border: `1px solid ${n.color}30` }}>{n.icon}</div>}
                <div>
                  <div className="flex items-center gap-2"><span className="font-bold text-sm">{n.name}</span><span className="text-[9px] text-white/20 uppercase">{n.symbol}</span>
                    <span className={`text-[7px] px-1 py-0.5 rounded ${n.is_enabled ? "bg-emerald-500/10 text-emerald-400" : "bg-white/5 text-white/30"}`}>{n.is_enabled ? "ACTIVE" : "OFF"}</span>
                  </div>
                  <div className="flex items-center gap-3 mt-0.5 text-[9px] text-white/20">
                    {ns && <><span>{ns.block_count.toLocaleString()} blocks</span><span>{ns.tx_count.toLocaleString()} txs</span><span>{ns.sync_percent.toFixed(1)}%</span></>}
                    {n.website && <a href={n.website} target="_blank" className="hover:text-white/40"><FaGlobe className="w-2.5 h-2.5 inline" /></a>}
                    {n.github && <a href={n.github} target="_blank" className="hover:text-white/40"><FaGithub className="w-2.5 h-2.5 inline" /></a>}
                    {n.twitter && <a href={n.twitter} target="_blank" className="hover:text-white/40"><FaTwitter className="w-2.5 h-2.5 inline" /></a>}
                    {n.discord && <a href={n.discord} target="_blank" className="hover:text-white/40"><FaDiscord className="w-2.5 h-2.5 inline" /></a>}
                    {n.telegram && <a href={n.telegram} target="_blank" className="hover:text-white/40"><FaTelegram className="w-2.5 h-2.5 inline" /></a>}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button onClick={() => router.push(`/admin/coins/${n.id}/edit`)} className="p-1.5 rounded border border-white/10 text-white/30 hover:text-white/50 hover:border-white/20" title="Edit"><Pencil className="w-3 h-3" /></button>
                <button onClick={() => toggle(n.id, !n.is_enabled)} className={`p-1.5 rounded border border-white/10 ${n.is_enabled ? "text-amber-400 hover:bg-amber-500/10" : "text-emerald-400 hover:bg-emerald-500/10"}`} title={n.is_enabled ? "Disable" : "Enable"}>
                  {n.is_enabled ? <PowerOff className="w-3 h-3" /> : <Power className="w-3 h-3" />}
                </button>
                <button onClick={() => wipe(n.symbol)} className="p-1.5 rounded border border-white/10 text-orange-400 hover:bg-orange-500/10" title="Wipe Data"><RefreshCcw className="w-3 h-3" /></button>
                <button onClick={() => del(n.id, n.symbol)} className="p-1.5 rounded border border-white/10 text-rose-400 hover:bg-rose-500/10" title="Delete"><Trash2 className="w-3 h-3" /></button>
              </div>
            </div>
          );
        })}
        {nets.length === 0 && <div className="py-10 text-center text-white/15 text-xs">No coins configured</div>}
      </div>
    </>
  );
}
