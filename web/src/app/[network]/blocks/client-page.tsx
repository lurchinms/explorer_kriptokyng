"use client";

import { useEffect, useState, useCallback, use } from "react";
import { Database, ChevronLeft, ChevronRight, RefreshCcw, Clock, Box, Blocks } from "lucide-react";
import Link from "next/link";
import { config } from "@/lib/config";
import { Block, PaginatedResponse, CoinInfo, timeAgo } from "@/lib/types";
import { Button } from "@/components/ui/button";

import { Navbar } from "@/components/Navbar";
import { AdBanner } from "@/components/AdBanner";

export default function BlocksGallery({ params }: { params: Promise<{ network: string }> }) {
  const { network } = use(params);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [coinInfo, setCoinInfo] = useState<CoinInfo | null>(null);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => { setIsMounted(true); }, []);

  const themeColor = coinInfo?.color || "#3b82f6";

  useEffect(() => {
    fetch(`${config.apiUrl}/coins`)
      .then(res => res.json())
      .then((coins: CoinInfo[]) => {
        const match = coins.find(c => c.symbol === network);
        if (match) setCoinInfo(match);
      })
      .catch(console.error);
  }, [network]);

  const fetchBlocks = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`${config.apiUrl}/${network}/blocks?page=${page}&limit=25`);
      const data: PaginatedResponse<Block> = await res.json();
      setBlocks(data.data || []);
      setTotalPages(data.meta.total_pages);
      setTotal(data.meta.total);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  }, [page, network]);

  useEffect(() => {
    fetchBlocks();
  }, [fetchBlocks]);

  return (
    <main className="min-h-screen bg-background text-foreground">
      <Navbar network={network} coinInfo={coinInfo} />

      {/* Ad Banner */}
      <div className="container mx-auto px-6">
        <AdBanner placement="blocks_list" />
      </div>

      <div className="container mx-auto px-6 py-8 space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-3xl font-black tracking-tight flex items-center gap-3">
              <Database className="w-8 h-8" style={{ color: themeColor }} />
              Block Explorer
            </h1>
            <p className="text-sm text-white/40">
              Browsing {total.toLocaleString()} indexed blocks on {coinInfo?.name || network.toUpperCase()}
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
              onClick={fetchBlocks}
              disabled={isLoading}
              className="text-white font-bold"
              style={{ backgroundColor: themeColor }}
            >
              <RefreshCcw className={`w-4 h-4 mr-2 ${isLoading ? "animate-spin" : ""}`} />
              {isLoading ? "Syncing..." : "Refresh"}
            </Button>
          </div>
        </div>

        {/* Table */}
        <div className="rounded-xl bg-white/[0.02] border border-white/[0.06] overflow-hidden">
          {/* Table Header */}
          <div className="grid grid-cols-12 gap-4 px-5 py-3 border-b border-white/5 text-[10px] font-bold uppercase tracking-wider text-white/30">
            <div className="col-span-2">Height</div>
            <div className="col-span-4">Hash</div>
            <div className="col-span-2">Time</div>
            <div className="col-span-2">Transactions</div>
            <div className="col-span-2 text-right">Size</div>
          </div>

          {/* Rows */}
          {isLoading ? (
            <div className="py-32 text-center text-white/20 text-xs animate-pulse">
              Retrieving block data...
            </div>
          ) : blocks.length > 0 ? (
            blocks.map((block) => (
              <Link
                key={block.hash}
                href={`/${network}/blocks/${block.number}`}
                className="grid grid-cols-12 gap-4 px-5 py-3.5 border-b border-white/[0.03] hover:bg-white/[0.03] transition-colors items-center group"
              >
                <div className="col-span-2">
                  <span className="text-sm font-bold" style={{ color: themeColor }}>
                    #{block.number.toLocaleString()}
                  </span>
                </div>
                <div className="col-span-4">
                  <span className="text-xs font-mono text-white/40 truncate block">
                    {block.hash}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-xs text-white/40">
                    {isMounted ? timeAgo(block.timestamp) : "---"}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-xs font-medium">{block.tx_count} txns</span>
                </div>
                <div className="col-span-2 text-right">
                  <span className="text-xs text-white/40">{(block.size / 1024).toFixed(1)} KB</span>
                </div>
              </Link>
            ))
          ) : (
            <div className="py-20 text-center text-white/20 text-xs">No blocks found</div>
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
