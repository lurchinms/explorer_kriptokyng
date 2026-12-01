"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, X, Wifi, WifiOff, ArrowLeft } from "lucide-react";
import { config } from "@/lib/config";

export interface CoinData {
  id?: number;
  name: string; symbol: string; coin_name: string; icon: string; logo_url: string;
  color: string; decimals: number; rpc_host: string; rpc_port: string; rpc_user: string; rpc_pass: string;
  description: string; website: string; github: string; twitter: string; discord: string; telegram: string;
  price_api_url: string; algorithm: string; block_time_seconds: number; block_reward: number; is_enabled: boolean;
}

export const emptyCoin = (): CoinData => ({
  name: "", symbol: "", coin_name: "", icon: "🪙", logo_url: "", color: "#F7931A", decimals: 8,
  rpc_host: "127.0.0.1", rpc_port: "", rpc_user: "", rpc_pass: "", description: "", website: "",
  github: "", twitter: "", discord: "", telegram: "", price_api_url: "", algorithm: "", block_time_seconds: 0,
  block_reward: 0, is_enabled: true,
});

function Field({ label, value, onChange, placeholder, type }: {
  label: string; value: string | number; onChange: (v: string) => void; placeholder?: string; type?: string;
}) {
  return (
    <div>
      <label className="text-[9px] font-bold text-white/30 uppercase block mb-1">{label}</label>
      <input
        type={type || "text"} placeholder={placeholder || label}
        value={value ?? ""} onChange={e => onChange(e.target.value)}
        className="w-full h-9 bg-white/5 border border-white/10 rounded-lg px-3 text-xs text-white outline-none focus:border-amber-500/50 transition"
      />
    </div>
  );
}

export default function CoinForm({ initial, isNew }: { initial: CoinData; isNew: boolean }) {
  const router = useRouter();
  const [form, setForm] = useState<CoinData>(initial);
  const [busy, setBusy] = useState(false);
  const [rpcTest, setRpcTest] = useState<{ ok?: boolean; msg?: string } | null>(null);
  const [saveMsg, setSaveMsg] = useState("");

  const token = typeof window !== "undefined" ? sessionStorage.getItem("atk") || "" : "";
  const hd = (): Record<string, string> => ({ "Content-Type": "application/json", "X-Admin-Token": token });

  const set = (k: keyof CoinData, v: string) => {
    const numFields: (keyof CoinData)[] = ["decimals", "block_time_seconds", "block_reward"];
    setForm({ ...form, [k]: numFields.includes(k) ? (parseFloat(v) || 0) : v });
  };

  const save = async () => {
    setBusy(true); setSaveMsg("");
    try {
      const url = isNew
        ? `${config.apiUrl}/admin/networks`
        : `${config.apiUrl}/admin/networks/${form.id}`;
      const method = isNew ? "POST" : "PATCH";
      const res = await fetch(url, { method, headers: hd(), body: JSON.stringify(form) });
      const data = await res.json();
      if (res.ok) {
        setSaveMsg("Saved successfully!");
        if (isNew) {
          setTimeout(() => router.push("/admin"), 800);
        }
      } else {
        setSaveMsg(`Error: ${data.error || "Failed"}`);
      }
    } catch {
      setSaveMsg("Connection failed");
    }
    setBusy(false);
  };

  const testRpc = async () => {
    setRpcTest(null);
    try {
      const r = await fetch(`${config.apiUrl}/admin/test-rpc`, {
        method: "POST", headers: hd(),
        body: JSON.stringify({ rpc_host: form.rpc_host, rpc_port: form.rpc_port, rpc_user: form.rpc_user, rpc_pass: form.rpc_pass }),
      });
      const d = await r.json();
      setRpcTest(d.success ? { ok: true, msg: `Connected! Block height: ${d.block_count}` } : { ok: false, msg: d.error });
    } catch {
      setRpcTest({ ok: false, msg: "Connection failed" });
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0b0f] text-white">
      <div className="max-w-4xl mx-auto p-6 space-y-6">

        {/* Header */}
        <div className="flex items-center gap-3">
          <button onClick={() => router.push("/admin")} className="p-2 rounded-lg border border-white/10 text-white/30 hover:text-white/60 hover:border-white/20 transition">
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl font-black">{isNew ? "Add New Coin" : `Edit: ${form.name || form.symbol}`}</h1>
            <p className="text-[10px] text-white/25 mt-0.5">{isNew ? "Configure a new blockchain network" : `ID: ${form.id} · Symbol: ${form.symbol}`}</p>
          </div>
        </div>

        {/* Basic Info */}
        <section className="rounded-xl bg-white/[0.02] border border-white/[0.06] p-5 space-y-4">
          <h2 className="text-[10px] font-bold text-amber-400/70 uppercase tracking-wider">Basic Info</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Field label="Coin Name" value={form.name} onChange={v => set("name", v)} placeholder="Bitcoin II" />
            <Field label="Symbol" value={form.symbol} onChange={v => set("symbol", v)} placeholder="bc2" />
            <Field label="Display Name" value={form.coin_name} onChange={v => set("coin_name", v)} placeholder="BC2" />
            <Field label="Icon (emoji)" value={form.icon} onChange={v => set("icon", v)} placeholder="🪙" />
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Field label="Logo URL" value={form.logo_url} onChange={v => set("logo_url", v)} placeholder="https://..." />
            <Field label="Brand Color" value={form.color} onChange={v => set("color", v)} placeholder="#F7931A" />
            <Field label="Decimals" value={form.decimals} onChange={v => set("decimals", v)} type="number" />
            <Field label="Algorithm" value={form.algorithm} onChange={v => set("algorithm", v)} placeholder="SHA-256" />
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Field label="Block Time (sec)" value={form.block_time_seconds} onChange={v => set("block_time_seconds", v)} type="number" />
            <Field label="Block Reward" value={form.block_reward} onChange={v => set("block_reward", v)} type="number" />
          </div>
        </section>

        {/* RPC Connection */}
        <section className="rounded-xl bg-white/[0.02] border border-white/[0.06] p-5 space-y-4">
          <h2 className="text-[10px] font-bold text-amber-400/70 uppercase tracking-wider">RPC Connection</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Field label="RPC Host" value={form.rpc_host} onChange={v => set("rpc_host", v)} placeholder="127.0.0.1" />
            <Field label="RPC Port" value={form.rpc_port} onChange={v => set("rpc_port", v)} placeholder="8432" />
            <Field label="RPC User" value={form.rpc_user} onChange={v => set("rpc_user", v)} placeholder="user" />
            <Field label="RPC Pass" value={form.rpc_pass} onChange={v => set("rpc_pass", v)} placeholder="pass" />
          </div>
          <div className="flex items-center gap-3">
            <button onClick={testRpc} className="flex items-center gap-1.5 text-xs font-bold text-amber-400 hover:text-amber-300 transition">
              <Wifi className="w-3.5 h-3.5" /> Test RPC Connection
            </button>
            {rpcTest && (
              <span className={`text-xs flex items-center gap-1 ${rpcTest.ok ? "text-emerald-400" : "text-rose-400"}`}>
                {rpcTest.ok ? <Check className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
                {rpcTest.msg}
              </span>
            )}
          </div>
        </section>

        {/* Links & Social */}
        <section className="rounded-xl bg-white/[0.02] border border-white/[0.06] p-5 space-y-4">
          <h2 className="text-[10px] font-bold text-amber-400/70 uppercase tracking-wider">Links & Social</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Field label="Website" value={form.website} onChange={v => set("website", v)} placeholder="https://..." />
            <Field label="GitHub" value={form.github} onChange={v => set("github", v)} placeholder="https://github.com/..." />
            <Field label="Twitter / X" value={form.twitter} onChange={v => set("twitter", v)} placeholder="https://x.com/..." />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Field label="Discord" value={form.discord} onChange={v => set("discord", v)} placeholder="https://discord.gg/..." />
            <Field label="Telegram" value={form.telegram} onChange={v => set("telegram", v)} placeholder="https://t.me/..." />
            <Field label="Price API URL" value={form.price_api_url} onChange={v => set("price_api_url", v)} placeholder="https://api.coingecko.com/..." />
          </div>
        </section>

        {/* Description */}
        <section className="rounded-xl bg-white/[0.02] border border-white/[0.06] p-5 space-y-4">
          <h2 className="text-[10px] font-bold text-amber-400/70 uppercase tracking-wider">Description</h2>
          <textarea
            placeholder="Describe this coin..." value={form.description}
            onChange={e => setForm({ ...form, description: e.target.value })}
            className="w-full h-24 bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-xs text-white outline-none resize-none focus:border-amber-500/50 transition"
          />
        </section>

        {/* Actions */}
        <div className="flex items-center gap-3">
          <button onClick={save} disabled={busy || !form.symbol || !form.rpc_port}
            className="flex items-center gap-1.5 px-5 py-2.5 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-30 text-black font-bold rounded-lg text-xs transition">
            <Check className="w-3.5 h-3.5" /> {busy ? "Saving..." : "Save Changes"}
          </button>
          <button onClick={() => router.push("/admin")} className="px-5 py-2.5 border border-white/10 text-white/40 rounded-lg text-xs hover:text-white/60 transition">
            <X className="w-3.5 h-3.5 inline mr-1" /> Cancel
          </button>
          {saveMsg && (
            <span className={`text-xs ${saveMsg.includes("Error") ? "text-rose-400" : "text-emerald-400"}`}>{saveMsg}</span>
          )}
        </div>

      </div>
    </div>
  );
}
