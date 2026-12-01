"use client";

import { useEffect, useState, useCallback, use } from "react";
import { Zap, ChevronLeft, ChevronRight, RefreshCcw, Clock, ArrowRight, Blocks } from "lucide-react";
import Link from "next/link";
import { config } from "@/lib/config";
import { Transaction, PaginatedResponse, CoinInfo, satoshiToDisplay, timeAgo } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

import { Navbar } from "@/components/Navbar";
import { AdBanner } from "@/components/AdBanner";

export default function TransactionsGallery({ params }: { params: Promise<{ network: string }> }) {
  const { network } = use(params);
  const [txs, setTxs] = useState<Transaction[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [coinInfo, setCoinInfo] = useState<CoinInfo | null>(null);
  const [isMounted, setIsMounted] = useState(false);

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

  const fetchTxs = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`${config.apiUrl}/${network}/txs?page=${page}&limit=25`);
      if (!res.ok) throw new Error("Failed to fetch transactions");
      const data: PaginatedResponse<Transaction> = await res.json();
      setTxs(data.data || []);
      setTotalPages(data.meta.total_pages);
      setTotal(data.meta.total);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  }, [page, network]);

  useEffect(() => {
    fetchTxs();
  }, [fetchTxs]);

  return (
    <main className="min-h-screen bg-background text-foreground">
      <Navbar network={network} coinInfo={coinInfo} />

      {/* Ad Banner */}
      <div className="container mx-auto px-6">
        <AdBanner placement="txs_list" />
      </div>

      <div className="container mx-auto px-6 py-8 space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-3xl font-black tracking-tight flex items-center gap-3">
              <Zap className="w-8 h-8 text-amber-400" />
              Transactions
            </h1>
            <p className="text-sm text-white/40">
              Browsing {total.toLocaleString()} transactions on {coinInfo?.name || network.toUpperCase()}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage(1)}
              className="border-white/10 text-white/60 hover:text-white hover:bg-white/5"
            >
              Latest
            </Button>
            <Button
              size="sm"
              onClick={fetchTxs}
              disabled={isLoading}
              className="bg-amber-500 hover:bg-amber-600 text-white font-bold"
            >
              <RefreshCcw className={`w-4 h-4 mr-2 ${isLoading ? "animate-spin" : ""}`} />
              {isLoading ? "Fetching..." : "Refresh"}
            </Button>
          </div>
        </div>

        {/* Table */}
        <div className="rounded-xl bg-white/[0.02] border border-white/[0.06] overflow-hidden">
          <div className="grid grid-cols-12 gap-4 px-5 py-3 border-b border-white/5 text-[10px] font-bold uppercase tracking-wider text-white/30">
            <div className="col-span-5">Transaction Hash</div>
            <div className="col-span-2">Block</div>
            <div className="col-span-2">I/O</div>
            <div className="col-span-3 text-right">Value</div>
          </div>

          {isLoading ? (
            <div className="py-32 text-center text-white/20 text-xs animate-pulse">
              Synchronizing transaction pool...
            </div>
          ) : txs.length > 0 ? (
            txs.map((tx) => (
              <Link
                key={tx.hash}
                href={`/${network}/tx/${tx.hash}`}
                className="grid grid-cols-12 gap-4 px-5 py-3.5 border-b border-white/[0.03] hover:bg-white/[0.03] transition-colors items-center group"
              >
                <div className="col-span-5 min-w-0">
                  <p className="text-xs font-mono truncate" style={{ color: themeColor }}>
                    {tx.hash}
                  </p>
                  <p className="text-[10px] text-white/20 mt-1">
                    {isMounted ? timeAgo(tx.timestamp) : "---"}
                    {tx.fee > 0 && (
                      <span className="ml-2 text-rose-400/60">
                        fee: {satoshiToDisplay(tx.fee)} {coinSymbol}
                      </span>
                    )}
                  </p>
                </div>
                <div className="col-span-2">
                  <span className="text-sm font-bold" style={{ color: themeColor }}>
                    #{tx.block_height.toLocaleString()}
                  </span>
                </div>
                <div className="col-span-2">
                  <div className="flex items-center gap-1">
                    <Badge variant="outline" className="text-[9px] border-white/10 text-white/40 px-1.5">
                      {tx.input_count} in
                    </Badge>
                    <ArrowRight className="w-3 h-3 text-white/15" />
                    <Badge variant="outline" className="text-[9px] border-white/10 text-white/40 px-1.5">
                      {tx.output_count} out
                    </Badge>
                  </div>
                </div>
                <div className="col-span-3 text-right">
                  <p className="text-xs font-bold">
                    {satoshiToDisplay(tx.total_output)} <span className="text-white/30">{coinSymbol}</span>
                  </p>
                </div>
              </Link>
            ))
          ) : (
            <div className="py-20 text-center text-white/20 text-xs">No transactions found</div>
          )}
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-center gap-4">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1 || isLoading}
            onClick={() => setPage((p) => p - 1)}
            className="border-white/10 text-white/60 hover:text-white"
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
            onClick={() => setPage((p) => p + 1)}
            className="border-white/10 text-white/60 hover:text-white"
          >
            Next <ChevronRight className="w-4 h-4 ml-1" />
          </Button>
        </div>
      </div>
    </main>
  );
}
