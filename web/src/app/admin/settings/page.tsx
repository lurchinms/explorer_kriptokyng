"use client";
import { useEffect, useState } from "react";
import { Settings, Save, Info, Globe, Type, Hash, Link as LinkIcon, Plus, Activity } from "lucide-react";
import { config } from "@/lib/config";

interface Setting {
  id: number;
  key: string;
  value: string;
}

export default function SettingsPage() {
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  const token = typeof window !== "undefined" ? sessionStorage.getItem("atk") : "";

  const fetchSettings = () => {
    fetch(`${config.apiUrl}/admin/settings`, {
      headers: { Authorization: token || "" },
    })
      .then((r) => r.json())
      .then((d: Setting[]) => {
        const map: Record<string, string> = {};
        d.forEach(s => map[s.key] = s.value);
        setSettings(map);
      })
      .catch(() => {});
  };

  useEffect(() => { fetchSettings(); }, []);

  const handleUpload = async (file: File, key: string) => {
    const formData = new FormData();
    formData.append("file", file);

    try {
      setSaving(true);
      const res = await fetch(`${config.apiUrl}/admin/upload`, {
        method: "POST",
        headers: { Authorization: token || "" },
        body: formData,
      });
      const data = await res.json();
      if (data.url) {
        updateKey(key, data.url);
        setMsg("File uploaded! Don't forget to save changes.");
      } else {
        setMsg(data.error || "Upload failed");
      }
    } catch {
      setMsg("Upload connection failed");
    } finally {
      setSaving(false);
    }
  };

  const saveSettings = async () => {

    setSaving(true);
    setMsg("");
    try {
      const res = await fetch(`${config.apiUrl}/admin/settings`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: token || "" },
        body: JSON.stringify(settings),
      });
      if (res.ok) {
        setMsg("Settings saved successfully!");
      } else {
        setMsg("Failed to save settings");
      }
    } catch {
      setMsg("Connection failed");
    } finally {
      setSaving(false);
    }
  };

  const updateKey = (key: string, value: string) => {
    setSettings(prev => ({ ...prev, [key]: value }));
  };

  return (
    <div className="max-w-4xl space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center">
            <Settings className="w-5 h-5 text-blue-500" />
          </div>
          <div>
            <h1 className="text-xl font-bold">Site Configuration</h1>
            <p className="text-sm text-muted-foreground">Manage SEO, branding, and global site settings</p>
          </div>
        </div>
        <button
          onClick={saveSettings}
          disabled={saving}
          className="px-4 py-2 rounded-lg bg-blue-500 hover:bg-blue-600 text-white text-sm font-bold transition-colors flex items-center gap-2 disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          {saving ? "Saving..." : "Save Changes"}
        </button>
      </div>

      {msg && (
        <div className={`p-4 rounded-xl border ${msg.includes("success") ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400" : "bg-rose-500/10 border-rose-500/20 text-rose-400"} text-sm font-bold`}>
          {msg}
        </div>
      )}

      {/* Main Settings Form */}
      <div className="grid grid-cols-1 gap-6">
        
        {/* General Branding */}
        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-border bg-white/[0.02] flex items-center gap-2">
            <Globe className="w-4 h-4 text-blue-400" />
            <h2 className="text-sm font-bold">General Branding</h2>
          </div>
          <div className="p-6 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1.5 flex items-center gap-2">
                  <Type className="w-3 h-3" /> Site Name
                </label>
                <input
                  value={settings.site_name || ""}
                  onChange={(e) => updateKey("site_name", e.target.value)}
                  placeholder="e.g. Kriptokyng"
                  className="w-full h-11 px-4 bg-accent/50 border border-border rounded-xl text-sm outline-none focus:border-blue-500/50"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1.5 flex items-center gap-2">
                  <Hash className="w-3 h-3" /> Site Tagline
                </label>
                <input
                  value={settings.site_tag || ""}
                  onChange={(e) => updateKey("site_tag", e.target.value)}
                  placeholder="e.g. Multi-Chain Blockchain Explorer"
                  className="w-full h-11 px-4 bg-accent/50 border border-border rounded-xl text-sm outline-none focus:border-blue-500/50"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Visual Branding */}
        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-border bg-white/[0.02] flex items-center gap-2">
            <Globe className="w-4 h-4 text-purple-400" />
            <h2 className="text-sm font-bold">Visual Branding</h2>
          </div>
          <div className="p-6 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="block text-xs font-bold text-muted-foreground uppercase tracking-wider">
                  Favicon URL (.ico or .png)
                </label>
                <div className="flex gap-2">
                  <input
                    value={settings.favicon_url || ""}
                    onChange={(e) => updateKey("favicon_url", e.target.value)}
                    placeholder="/favicon.ico"
                    className="flex-1 h-11 px-4 bg-accent/50 border border-border rounded-xl text-sm outline-none focus:border-purple-500/50"
                  />
                  <label className="h-11 px-4 bg-white/5 border border-white/10 rounded-xl flex items-center justify-center cursor-pointer hover:bg-white/10 transition-colors">
                    <Plus className="w-4 h-4 text-muted-foreground" />
                    <input 
                      type="file" 
                      className="hidden" 
                      accept=".ico,.png,.jpg,.jpeg,.svg"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleUpload(file, "favicon_url");
                      }} 
                    />
                  </label>
                </div>
              </div>
              <div className="space-y-2">
                <label className="block text-xs font-bold text-muted-foreground uppercase tracking-wider">
                  OpenGraph Image URL
                </label>
                <div className="flex gap-2">
                  <input
                    value={settings.og_image_url || ""}
                    onChange={(e) => updateKey("og_image_url", e.target.value)}
                    placeholder="https://..."
                    className="flex-1 h-11 px-4 bg-accent/50 border border-border rounded-xl text-sm outline-none focus:border-purple-500/50"
                  />
                  <label className="h-11 px-4 bg-white/5 border border-white/10 rounded-xl flex items-center justify-center cursor-pointer hover:bg-white/10 transition-colors">
                    <Plus className="w-4 h-4 text-muted-foreground" />
                    <input 
                      type="file" 
                      className="hidden" 
                      accept=".png,.jpg,.jpeg"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleUpload(file, "og_image_url");
                      }} 
                    />
                  </label>
                </div>
              </div>
            </div>
            <p className="text-[10px] text-muted-foreground">
              Tip: Use absolute URLs for OpenGraph images to ensure they work correctly on all social platforms.
            </p>
          </div>
        </div>

        {/* SEO Configuration */}
        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-border bg-white/[0.02] flex items-center gap-2">
            <Hash className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-bold">SEO & Tracking</h2>
          </div>
          <div className="p-6 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1.5">
                  Site Meta Description
                </label>
                <textarea
                  value={settings.site_description || ""}
                  onChange={(e) => updateKey("site_description", e.target.value)}
                  rows={2}
                  placeholder="Describe your site for search engines..."
                  className="w-full px-4 py-3 bg-accent/50 border border-border rounded-xl text-sm outline-none focus:border-emerald-500/50 resize-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1.5">
                  Site Meta Keywords
                </label>
                <input
                  value={settings.site_keywords || ""}
                  onChange={(e) => updateKey("site_keywords", e.target.value)}
                  placeholder="blockchain, explorer, crypto..."
                  className="w-full h-11 px-4 bg-accent/50 border border-border rounded-xl text-sm outline-none focus:border-emerald-500/50"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1.5 flex items-center gap-2">
                  <Activity className="w-3 h-3" /> Google Analytics ID
                </label>
                <input
                  value={settings.google_analytics_id || ""}
                  onChange={(e) => updateKey("google_analytics_id", e.target.value)}
                  placeholder="G-XXXXXXXXXX"
                  className="w-full h-11 px-4 bg-accent/50 border border-border rounded-xl text-sm outline-none focus:border-blue-500/50"
                />
              </div>
            </div>
          </div>
        </div>

      </div>

      <div className="bg-blue-500/5 border border-blue-500/20 rounded-xl p-4 flex items-start gap-3">
        <Info className="w-5 h-5 text-blue-400 mt-0.5 shrink-0" />
        <div className="text-sm text-blue-300/80">
          <p>Changing these settings will update the meta tags and branding globally across the site. Search engines will see these changes next time they crawl your site.</p>
        </div>
      </div>
    </div>
  );
}
