"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Blocks } from "lucide-react";
import { config } from "@/lib/config";
import { Badge } from "@/components/ui/badge";

interface NavbarProps {
  network?: string;
  coinInfo?: {
    name: string;
    symbol: string;
    logo_url?: string;
    icon?: string;
    current_price?: number;
  } | null;
  showLinks?: boolean;
}

export function Navbar({ network, coinInfo, showLinks = true }: NavbarProps) {
  const [settings, setSettings] = useState<any>({});

  useEffect(() => {
    fetch(`${config.apiUrl}/settings`)
      .then(r => r.json())
      .then(d => setSettings(d))
      .catch(() => {});
  }, []);

  const siteName = settings.site_name || config.siteName;

  return (
    <nav className="border-b border-white/5 bg-background/80 backdrop-blur-md sticky top-0 z-50">
      <div className="container mx-auto px-6 h-14 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2 group">
            <Blocks className="w-5 h-5 text-white/40 group-hover:text-white transition-colors" />
            <span className="text-sm font-semibold text-white/60 group-hover:text-white transition-colors">
              {siteName}
            </span>
          </Link>

          {network && (
            <>
              <div className="h-4 w-px bg-white/10" />
              <div className="flex items-center gap-2">
                {coinInfo?.logo_url ? (
                  <img src={coinInfo.logo_url} alt={coinInfo.name || network} className="w-5 h-5 rounded-full object-cover" />
                ) : (
                  <span className="text-lg">{coinInfo?.icon}</span>
                )}
                <span className="font-bold text-white">{coinInfo?.name || network.toUpperCase()}</span>
                {coinInfo?.current_price && coinInfo.current_price > 0 && (
                  <Badge className="ml-2 bg-white/5 border-white/10 text-[10px] text-white/50 font-bold">
                    ${coinInfo.current_price.toLocaleString()}
                  </Badge>
                )}
              </div>
            </>
          )}
        </div>

        <div className="flex items-center gap-4">
          {showLinks && network && (
            <div className="hidden lg:flex items-center gap-1 text-xs font-medium">
              <Link href={`/${network}/blocks`} className="px-3 py-1.5 rounded-md text-white/40 hover:text-white hover:bg-white/5 transition-colors">
                Blocks
              </Link>
              <Link href={`/${network}/txs`} className="px-3 py-1.5 rounded-md text-white/40 hover:text-white hover:bg-white/5 transition-colors">
                Transactions
              </Link>
              <Link href={`/${network}/analytics`} className="px-3 py-1.5 rounded-md text-white/40 hover:text-white hover:bg-white/5 transition-colors">
                Analytics
              </Link>
              <Link href={`/${network}/mempool`} className="px-3 py-1.5 rounded-md text-white/40 hover:text-white hover:bg-white/5 transition-colors">
                Mempool
              </Link>
            </div>
          )}
          
          <div className="flex items-center gap-4">
            {network && (
              <Link href="/" className="text-xs text-white/40 hover:text-white transition-colors font-medium">
                All Chains
              </Link>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}
