"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { Shield, Activity, Lock, Eye, EyeOff } from "lucide-react";
import { config } from "@/lib/config";



export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [tk, setTk] = useState("");
  const [pw, setPw] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [err, setErr] = useState("");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const s = sessionStorage.getItem("atk");
    if (s) setTk(s);
  }, []);

  const login = async () => {
    setErr("");
    try {
      const r = await fetch(`${config.apiUrl}/admin/login`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: pw })
      });
      const d = await r.json();
      if (r.ok) {
        setTk(d.token);
        sessionStorage.setItem("atk", d.token);
      } else {
        setErr(d.error || "Failed");
      }
    } catch {
      setErr("Connection failed");
    }
  };

  const logout = () => {
    setTk("");
    sessionStorage.removeItem("atk");
    router.push("/admin");
  };

  if (!mounted) return null;

  if (!tk) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-full max-w-sm space-y-5">
          <div className="text-center space-y-2">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center mx-auto">
              <Shield className="w-7 h-7 text-amber-500" />
            </div>
            <h1 className="text-2xl font-black text-foreground">Admin Access</h1>
            <p className="text-muted-foreground text-xs">Enter password to continue</p>
          </div>
          <div className="space-y-3">
            <div className="relative">
              <Lock className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground/30" />
              <input type={showPw ? "text" : "password"} placeholder="Password" value={pw}
                onChange={e => setPw(e.target.value)} onKeyDown={e => e.key === "Enter" && login()}
                className="w-full h-10 pl-10 pr-10 bg-accent/50 border border-border rounded-lg text-foreground text-sm outline-none focus:border-amber-500/50" />
              <button onClick={() => setShowPw(!showPw)} className="absolute right-3 top-2.5 text-muted-foreground/30">
                {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {err && <p className="text-rose-400 text-xs text-center">{err}</p>}
            <button onClick={login} className="w-full h-10 bg-amber-500 hover:bg-amber-600 text-black font-bold rounded-lg text-sm transition">Authenticate</button>
          </div>
        </div>
      </div>
    );
  }

  const navs = [
    { name: "Dashboard", href: "/admin" },
    { name: "Coins", href: "/admin/coins" },
    { name: "Nodes", href: "/admin/nodes" },
    { name: "Ads", href: "/admin/ads" },
    { name: "Settings", href: "/admin/settings" },
    { name: "Tools", href: "/admin/tools" },
    { name: "Logs", href: "/admin/logs" }
  ];

  const isActive = (href: string) => {
    if (href === "/admin") return pathname === "/admin";
    return pathname.startsWith(href);
  };

  return (
    <div className="h-screen flex flex-col bg-background text-foreground overflow-hidden">
      {/* Top Bar */}
      <div className="border-b border-border px-6 py-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <Link href="/admin" className="flex items-center gap-2 hover:opacity-80 transition text-foreground">
            <Shield className="w-5 h-5 text-amber-500" />
            <span className="font-bold text-sm text-foreground">Admin Panel</span>
          </Link>
          <div className="flex gap-1 ml-4">
            {navs.map(t => (
              <Link key={t.name} href={t.href}
                className={`px-3 py-1 rounded text-xs font-bold transition ${isActive(t.href) ? "bg-amber-500/20 text-amber-400" : "text-muted-foreground hover:text-foreground"}`}>
                {t.name}
              </Link>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-[9px] text-emerald-400 flex items-center gap-1 font-bold uppercase tracking-widest"><Activity className="w-3 h-3" />Online</span>
            <button onClick={logout} className="text-[10px] text-muted-foreground hover:text-foreground border border-border rounded px-2 py-1 transition">Logout</button>
          </div>
        </div>
      </div>
      
      {/* Content wrapper */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-7xl mx-auto p-6">
          {children}
        </div>
      </div>
    </div>
  );
}
