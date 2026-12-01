"use client";
import { useEffect, useState } from "react";
import { Megaphone, Plus, Trash2, Save, Eye, EyeOff, Code, Info } from "lucide-react";
import { config } from "@/lib/config";

interface Ad {
  id: number;
  name: string;
  placement: string;
  ad_code: string;
  is_active: boolean;
  created_at: number;
  updated_at: number;
}

const PLACEMENTS = [
  { value: "home", label: "Homepage", desc: "Between hero section and network list" },
  { value: "network_dashboard", label: "Network Dashboard", desc: "Between stats bar and latest blocks/txs" },
  { value: "blocks_list", label: "Blocks List", desc: "Below navbar on the blocks listing page" },
  { value: "block_detail", label: "Block Detail", desc: "Below navbar on individual block pages" },
  { value: "txs_list", label: "Transactions List", desc: "Below navbar on the transactions listing page" },
  { value: "tx_detail", label: "Transaction Detail", desc: "Below navbar on individual transaction pages" },
  { value: "address_detail", label: "Address Detail", desc: "Below navbar on address profile pages" },
  { value: "analytics", label: "Analytics", desc: "Below navbar on the analytics page" },
  { value: "mempool", label: "Mempool", desc: "Below navbar on the mempool page" },
  { value: "api_docs", label: "API Documentation", desc: "Below navbar on the API docs page" },
];

export default function AdsPage() {
  const [ads, setAds] = useState<Ad[]>([]);
  const [editingPlacement, setEditingPlacement] = useState<string | null>(null);
  const [formName, setFormName] = useState("");
  const [formCode, setFormCode] = useState("");
  const [formActive, setFormActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  const token = typeof window !== "undefined" ? sessionStorage.getItem("atk") : "";

  const fetchAds = () => {
    fetch(`${config.apiUrl}/admin/ads`, {
      headers: { Authorization: token || "" },
    })
      .then((r) => r.json())
      .then((d) => setAds(Array.isArray(d) ? d : []))
      .catch(() => {});
  };

  useEffect(() => { fetchAds(); }, []);

  const getAdForPlacement = (placement: string) => ads.find((a) => a.placement === placement);

  const startEdit = (placement: string) => {
    const existing = getAdForPlacement(placement);
    setEditingPlacement(placement);
    setFormName(existing?.name || PLACEMENTS.find(p => p.value === placement)?.label || "");
    setFormCode(existing?.ad_code || "");
    setFormActive(existing?.is_active ?? true);
    setMsg("");
  };

  const saveAd = async () => {
    if (!editingPlacement) return;
    setSaving(true);
    setMsg("");
    try {
      const res = await fetch(`${config.apiUrl}/admin/ads`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: token || "" },
        body: JSON.stringify({
          name: formName,
          placement: editingPlacement,
          ad_code: formCode,
          is_active: formActive,
        }),
      });
      if (res.ok) {
        setMsg("Saved successfully!");
        setEditingPlacement(null);
        fetchAds();
      } else {
        const d = await res.json();
        setMsg(d.error || "Failed to save");
      }
    } catch {
      setMsg("Connection failed");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (ad: Ad) => {
    await fetch(`${config.apiUrl}/admin/ads/${ad.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: token || "" },
      body: JSON.stringify({ is_active: !ad.is_active }),
    });
    fetchAds();
  };

  const deleteAd = async (ad: Ad) => {
    if (!confirm(`Delete ad "${ad.name}"?`)) return;
    await fetch(`${config.apiUrl}/admin/ads/${ad.id}`, {
      method: "DELETE",
      headers: { Authorization: token || "" },
    });
    fetchAds();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-violet-500/10 border border-violet-500/20 flex items-center justify-center">
            <Megaphone className="w-5 h-5 text-violet-500" />
          </div>
          <div>
            <h1 className="text-xl font-bold">Advertisements</h1>
            <p className="text-sm text-muted-foreground">Manage ad code placements across the explorer</p>
          </div>
        </div>
      </div>

      {/* Info Box */}
      <div className="bg-blue-500/5 border border-blue-500/20 rounded-xl p-4 flex items-start gap-3">
        <Info className="w-5 h-5 text-blue-400 mt-0.5 shrink-0" />
        <div className="text-sm text-blue-300/80 space-y-1">
          <p className="font-bold text-blue-300">How it works</p>
          <p>Each placement slot shows <strong>1 ad per page</strong>. Paste any HTML/JavaScript ad code (e.g. Google AdSense, custom banners, affiliate codes). The code will be injected and executed on the corresponding page.</p>
        </div>
      </div>

      {/* Placements Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {PLACEMENTS.map((p) => {
          const ad = getAdForPlacement(p.value);
          return (
            <div
              key={p.value}
              className={`rounded-xl border p-4 transition-colors ${
                ad?.is_active
                  ? "bg-emerald-500/5 border-emerald-500/20"
                  : ad
                  ? "bg-rose-500/5 border-rose-500/20"
                  : "bg-card border-border"
              }`}
            >
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h3 className="text-sm font-bold">{p.label}</h3>
                  <p className="text-[11px] text-muted-foreground mt-0.5">{p.desc}</p>
                </div>
                {ad && (
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => toggleActive(ad)}
                      className={`p-1.5 rounded-md transition-colors ${
                        ad.is_active
                          ? "bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30"
                          : "bg-rose-500/20 text-rose-400 hover:bg-rose-500/30"
                      }`}
                      title={ad.is_active ? "Disable" : "Enable"}
                    >
                      {ad.is_active ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      onClick={() => deleteAd(ad)}
                      className="p-1.5 rounded-md bg-white/5 text-muted-foreground hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                      title="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {ad ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                    <Code className="w-3 h-3" />
                    <span className="font-mono">{ad.ad_code.length} chars of ad code</span>
                    <span>•</span>
                    <span className={ad.is_active ? "text-emerald-400" : "text-rose-400"}>
                      {ad.is_active ? "Active" : "Disabled"}
                    </span>
                  </div>
                  <button
                    onClick={() => startEdit(p.value)}
                    className="w-full py-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-bold text-muted-foreground hover:text-foreground transition-colors"
                  >
                    Edit Ad Code
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => startEdit(p.value)}
                  className="w-full py-2.5 rounded-lg border border-dashed border-white/10 hover:border-violet-500/40 text-xs font-bold text-muted-foreground hover:text-violet-400 transition-colors flex items-center justify-center gap-2"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Ad Code
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Edit Modal */}
      {editingPlacement && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-border">
              <h2 className="text-lg font-bold">
                {getAdForPlacement(editingPlacement) ? "Edit" : "Add"} Ad — {PLACEMENTS.find(p => p.value === editingPlacement)?.label}
              </h2>
              <p className="text-xs text-muted-foreground mt-1">
                {PLACEMENTS.find(p => p.value === editingPlacement)?.desc}
              </p>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1.5">
                  Internal Name
                </label>
                <input
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g. Homepage AdSense Banner"
                  className="w-full h-10 px-3 bg-accent/50 border border-border rounded-lg text-sm outline-none focus:border-violet-500/50"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1.5">
                  Ad Code (HTML / JavaScript)
                </label>
                <textarea
                  value={formCode}
                  onChange={(e) => setFormCode(e.target.value)}
                  placeholder={`Paste your ad code here, e.g.:\n<ins class="adsbygoogle" ...\n<script>(adsbygoogle = ...).push({});</script>`}
                  rows={10}
                  className="w-full px-3 py-2 bg-accent/50 border border-border rounded-lg text-sm font-mono outline-none focus:border-violet-500/50 resize-y"
                />
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setFormActive(!formActive)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    formActive
                      ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                      : "bg-rose-500/20 text-rose-400 border border-rose-500/30"
                  }`}
                >
                  {formActive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  {formActive ? "Active" : "Disabled"}
                </button>
              </div>
              {msg && <p className={`text-xs font-bold ${msg.includes("success") ? "text-emerald-400" : "text-rose-400"}`}>{msg}</p>}
            </div>
            <div className="p-6 border-t border-border flex items-center justify-end gap-3">
              <button
                onClick={() => setEditingPlacement(null)}
                className="px-4 py-2 rounded-lg text-sm font-bold text-muted-foreground hover:text-foreground bg-white/5 hover:bg-white/10 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={saveAd}
                disabled={saving || !formCode.trim()}
                className="px-4 py-2 rounded-lg text-sm font-bold bg-violet-500 hover:bg-violet-600 text-white transition-colors disabled:opacity-50 flex items-center gap-2"
              >
                <Save className="w-4 h-4" />
                {saving ? "Saving..." : "Save Ad"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
