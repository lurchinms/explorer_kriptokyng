"use client";

import { useEffect, useState, use } from "react";
import {
  Wallet, Clock, Zap, ArrowRight, Blocks, ChevronRight, ChevronLeft,
  TrendingUp, TrendingDown, Copy, CheckCircle
} from "lucide-react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { config } from "@/lib/config";
import {
  Address, CoinInfo,
  satoshiToDisplay, timeAgo, abbreviateNumber
} from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Navbar } from "@/components/Navbar";
import { AdBanner } from "@/components/AdBanner";

export default function AddressDetail({ params }: { params: Promise<{ network: string; address: string }> }) {
  const { network, address: addressHash } = use(params);
  const [addressData, setAddressData] = useState<Address | null>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [coinInfo, setCoinInfo] = useState<CoinInfo | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [isMounted, setIsMounted] = useState(false);
  const [copiedAddr, setCopiedAddr] = useState(false);

  useEffect(() => { setIsMounted(true); }, []);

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
    const fetchAddress = async () => {
      setIsLoading(true);
      try {
        const res = await fetch(`${config.apiUrl}/${network}/address/${addressHash}?page=${page}&limit=25`);
        if (!res.ok) throw new Error("Failed to fetch address");
        const data = await res.json();
        setAddressData(data.address);
        setHistory(data.history || []);
        if (data.meta) {
          setTotalPages(data.meta.total_pages);
        }
      } catch (e) {
        console.error(e);
      } finally {
        setIsLoading(false);
      }
    };
    fetchAddress();
  }, [addressHash, network, page]);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedAddr(true);
    setTimeout(() => setCopiedAddr(false), 2000);
  };

  if (isLoading && !addressData) {
    return (
      <div className="min-h-screen bg-[#0a0b0f] flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-2 border-white/10 border-t-white/40 rounded-full animate-spin mx-auto" />
          <p className="text-white/30 text-xs uppercase tracking-wider font-bold">Loading Address...</p>
        </div>
      </div>
    );
  }

  if (!addressData) {
    return (
      <div className="min-h-screen bg-[#0a0b0f] flex items-center justify-center">
        <div className="text-center space-y-4">
          <Wallet className="w-12 h-12 text-white/10 mx-auto" />
          <p className="text-white/40 font-bold">Address Not Found</p>
          <p className="text-white/20 text-xs">This address has not been seen on the {coinSymbol} network.</p>
          <Link href={`/${network}`} className="text-sm underline" style={{ color: themeColor }}>
            Back to Explorer
          </Link>
        </div>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-background text-foreground">
      <Navbar network={network} coinInfo={coinInfo} />

      {/* Ad Banner */}
      <div className="container mx-auto px-6">
        <AdBanner placement="address_detail" />
      </div>

      {/* Address Header - Premium Design */}
      <div className="relative border-b border-white/5 overflow-hidden">
        {/* Subtle grid and ambient glow */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#8080800a_1px,transparent_1px),linear-gradient(to_bottom,#8080800a_1px,transparent_1px)] bg-[size:24px_24px]"></div>
        <div 
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[400px] h-[200px] rounded-full blur-[100px] pointer-events-none opacity-20" 
          style={{ backgroundColor: themeColor }} 
        />
        
        <div className="container relative z-10 mx-auto px-6 py-8">
          <div className="flex flex-col lg:flex-row items-center gap-6 bg-white/[0.03] border border-white/10 rounded-[1.5rem] p-6 lg:p-8 backdrop-blur-xl shadow-xl relative overflow-hidden">
            
            {/* Decorative slash pattern */}
            <div className="absolute -top-16 -right-16 w-48 h-48 bg-white/[0.02] rounded-full blur-2xl"></div>

            {/* QR Code Column */}
            <div className="flex-shrink-0 z-10">
              <div className="p-2.5 bg-white rounded-2xl shadow-[0_10px_30px_rgba(0,0,0,0.3)] md:-rotate-2 md:hover:rotate-0 transition-transform duration-500 ease-out">
                <div className="rounded-xl overflow-hidden border-2 border-white">
                  <QRCodeSVG value={addressHash || ""} size={96} level="M" />
                </div>
              </div>
            </div>

            {/* Details Column */}
            <div className="flex-1 space-y-4 text-center lg:text-left z-10 w-full">
              <div className="flex items-center justify-center lg:justify-start">
                <div className="flex items-center gap-2">
                  <div className="px-3 py-1 rounded-full bg-black/40 border border-white/10 text-[10px] font-bold uppercase tracking-widest text-white/70 flex items-center gap-1.5 backdrop-blur-md">
                    <Wallet className="w-3 h-3" style={{ color: themeColor }} />
                    {coinSymbol} Network Address
                  </div>
                  {coinInfo?.current_price && coinInfo.current_price > 0 && (
                    <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20 text-[10px] font-bold">
                      ${coinInfo.current_price.toLocaleString()}
                    </Badge>
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <h1 className="text-xl md:text-2xl lg:text-3xl font-mono font-black tracking-tight text-white break-all leading-snug drop-shadow-md">
                  {addressHash}
                </h1>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start pt-2">
                <button
                  onClick={() => copyToClipboard(addressHash)}
                  className="flex items-center justify-center gap-2 w-full sm:w-auto px-6 py-2.5 rounded-xl bg-white text-black text-sm font-bold transition-all hover:scale-105 active:scale-95 shadow-[0_0_15px_rgba(255,255,255,0.1)]"
                >
                  {copiedAddr ? <CheckCircle className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                  {copiedAddr ? "Copied to Clipboard!" : "Copy Address"}
                </button>
              </div>
            </div>

          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-8 space-y-6">
        {/* Balance Summary */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="rounded-xl bg-white/[0.02] border border-white/[0.06] p-5 space-y-2">
            <div className="flex items-center gap-2 text-[10px] font-bold text-white/30 uppercase tracking-wider">
              <Wallet className="w-4 h-4" />
              Balance
            </div>
            <p className="text-xl font-black" style={{ color: themeColor }}>
              {satoshiToDisplay(addressData.balance)}
            </p>
            <div className="flex items-center gap-2">
              <p className="text-[11px] text-white/20">{coinSymbol}</p>
              {coinInfo?.current_price && coinInfo.current_price > 0 && (
                <p className="text-[10px] text-white/10 font-mono">
                  ≈ ${((addressData.balance / 1e8) * coinInfo.current_price).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                </p>
              )}
            </div>
          </div>
          <div className="rounded-xl bg-white/[0.02] border border-white/[0.06] p-5 space-y-2">
            <div className="flex items-center gap-2 text-[10px] font-bold text-white/30 uppercase tracking-wider">
              <TrendingUp className="w-4 h-4" />
              Total Received
            </div>
            <p className="text-sm font-bold text-emerald-400">
              +{satoshiToDisplay(addressData.total_received)}
            </p>
            <div className="flex items-center gap-2">
              <p className="text-[11px] text-white/20">{coinSymbol}</p>
              {coinInfo?.current_price && coinInfo.current_price > 0 && (
                <p className="text-[10px] text-white/10 font-mono">
                  ≈ ${((addressData.total_received / 1e8) * coinInfo.current_price).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                </p>
              )}
            </div>
          </div>
          <div className="rounded-xl bg-white/[0.02] border border-white/[0.06] p-5 space-y-2">
            <div className="flex items-center gap-2 text-[10px] font-bold text-white/30 uppercase tracking-wider">
              <TrendingDown className="w-4 h-4" />
              Total Sent
            </div>
            <p className="text-sm font-bold text-rose-400">
              -{satoshiToDisplay(addressData.total_sent)}
            </p>
            <div className="flex items-center gap-2">
              <p className="text-[11px] text-white/20">{coinSymbol}</p>
              {coinInfo?.current_price && coinInfo.current_price > 0 && (
                <p className="text-[10px] text-white/10 font-mono">
                  ≈ ${((addressData.total_sent / 1e8) * coinInfo.current_price).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                </p>
              )}
            </div>
          </div>
          <div className="rounded-xl bg-white/[0.02] border border-white/[0.06] p-5 space-y-2">
            <div className="flex items-center gap-2 text-[10px] font-bold text-white/30 uppercase tracking-wider">
              <Zap className="w-4 h-4" />
              Transactions
            </div>
            <p className="text-sm font-bold">{addressData.tx_count.toLocaleString()}</p>
            <p className="text-[11px] text-white/20">
              {addressData.first_seen_at && isMounted
                ? `Since ${new Date(addressData.first_seen_at * 1000).toLocaleDateString()}`
                : ""}
            </p>
          </div>
        </div>

        {/* Transaction History */}
        <div className="rounded-xl bg-white/[0.02] border border-white/[0.06] overflow-hidden">
          <div className="px-5 py-3 border-b border-white/5 flex items-center justify-between">
            <span className="text-xs font-bold text-white/40 uppercase tracking-wider">
              Transaction History
            </span>
            <span className="text-[10px] text-white/20">
              Most recent outputs involving this address
            </span>
          </div>
          <div className="divide-y divide-white/[0.03]">
            {history.length > 0 ? (
              history.map((entry: any, i: number) => (
                <div key={i} className="flex items-center justify-between px-5 py-3.5 hover:bg-white/[0.02] transition-colors">
                  <div className="min-w-0">
                    <Link
                      href={`/${network}/tx/${entry.tx_hash}`}
                      className="text-xs font-mono truncate block hover:underline max-w-[300px]"
                      style={{ color: themeColor }}
                    >
                      {entry.tx_hash}
                    </Link>
                    <div className="flex items-center gap-2 mt-1">
                      {entry.direction === "in" && (
                        <span className="text-[10px] text-white/20">vout #{entry.vout_index}</span>
                      )}
                      {entry.direction === "in" ? (
                        entry.is_spent ? (
                          <Badge className="text-[8px] h-4 px-1.5 bg-rose-500/10 text-rose-400 border-rose-500/20">
                            SPENT
                          </Badge>
                        ) : (
                          <Badge className="text-[8px] h-4 px-1.5 bg-emerald-500/10 text-emerald-400 border-emerald-500/20">
                            UTXO
                          </Badge>
                        )
                      ) : (
                        <Badge className="text-[8px] h-4 px-1.5 bg-amber-500/10 text-amber-400 border-amber-500/20">
                          SENT
                        </Badge>
                      )}
                    </div>
                  </div>
                  <span className={`text-xs font-bold whitespace-nowrap ml-4 ${
                    (entry.direction === "out" || (entry.direction === "in" && entry.is_spent)) ? "text-rose-400" : "text-emerald-400"
                  }`}>
                    {(entry.direction === "out" || (entry.direction === "in" && entry.is_spent)) ? "-" : "+"}{satoshiToDisplay(entry.value)} {coinSymbol}
                  </span>
                </div>
              ))
            ) : (
              <div className="py-16 text-center text-white/20 text-xs">
                No transaction history found for this address.
              </div>
            )}
          </div>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-4">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1 || isLoading}
              onClick={() => setPage(p => p - 1)}
              className="border-white/10 text-white/60"
            >
              <ChevronLeft className="w-4 h-4 mr-1" /> Previous
            </Button>
            <span className="text-sm font-bold text-white/30">
              Page {page} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages || isLoading}
              onClick={() => setPage(p => p + 1)}
              className="border-white/10 text-white/60"
            >
              Next <ChevronRight className="w-4 h-4 ml-1" />
            </Button>
          </div>
        )}
      </div>
    </main>
  );
}
