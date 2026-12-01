"use client";
import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { config } from "@/lib/config";
import CoinForm, { CoinData } from "../../components/CoinForm";
import { Activity } from "lucide-react";

export default function EditCoinPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const [initialData, setInitialData] = useState<CoinData | null>(null);
  const [error, setError] = useState("");

  const token = typeof window !== "undefined" ? sessionStorage.getItem("atk") || "" : "";
  const hd = useCallback((): Record<string, string> => ({ "Content-Type": "application/json", "X-Admin-Token": token }), [token]);

  useEffect(() => {
    if (!token) {
      router.push("/admin");
      return;
    }

    const fetchCoin = async () => {
      try {
        const res = await fetch(`${config.apiUrl}/admin/networks`, { headers: hd() });
        if (res.ok) {
          const nets: CoinData[] = await res.json();
          const coin = nets.find(n => n.id?.toString() === id);
          if (coin) {
            setInitialData(coin);
          } else {
            setError("Coin not found");
          }
        } else {
            setError("Failed to load coin data");
        }
      } catch (e) {
        console.error(e);
        setError("Connection failed");
      }
    };

    fetchCoin();
  }, [id, hd, token, router]);

  if (error) {
    return <div className="min-h-screen bg-[#0a0b0f] text-white flex items-center justify-center">
        <div className="text-center">
            <p className="text-rose-400 mb-4">{error}</p>
            <button onClick={() => router.push("/admin")} className="px-4 py-2 border border-white/10 rounded-lg hover:bg-white/5 transition">Return to Admin</button>
        </div>
    </div>;
  }

  if (!initialData) {
    return <div className="min-h-screen bg-[#0a0b0f] text-white flex items-center justify-center">
        <div className="flex items-center gap-2 text-amber-500">
            <Activity className="w-5 h-5 animate-pulse" /> Loading coin data...
        </div>
    </div>;
  }

  return <CoinForm initial={initialData} isNew={false} />;
}
