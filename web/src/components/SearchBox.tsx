"use client";

import { useState, useEffect } from "react";
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

interface SearchBoxProps {
  currentNetwork?: string;
}

export function SearchBox({ currentNetwork = "ltc" }: SearchBoxProps) {
  const [query, setQuery] = useState("");
  const router = useRouter();

  const themeColor = currentNetwork === "bch" ? "#0AC18E" : "#345D9D";

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;

    const val = query.trim();
    if (!isNaN(Number(val))) {
      router.push(`/${currentNetwork}/blocks/${val}`);
    } else if (val.length === 64) {
      router.push(`/${currentNetwork}/tx/${val}`);
    } else if (val.length >= 26 && val.length <= 64 || val.includes(":")) {
      router.push(`/${currentNetwork}/address/${val}`);
    }
    setQuery("");
  };

  return (
    <form onSubmit={handleSearch} className="relative w-full max-w-4xl mx-auto flex gap-0 rounded-md overflow-hidden shadow-2xl">
      <div className="relative flex-1">
        <div className="absolute left-4 top-1/2 -translate-y-1/2 flex items-center gap-3">
          <Search className="w-5 h-5 text-slate-400" />
        </div>
        <Input
          type="text"
          placeholder={`Search for block height, transaction hash or address on ${currentNetwork.toUpperCase()}...`}
          className="pl-12 h-14 bg-white border-none focus-visible:ring-0 text-slate-800 text-lg placeholder:text-slate-300 rounded-none"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <Button 
        type="submit" 
        size="lg" 
        className="h-14 px-8 font-black uppercase tracking-widest rounded-none border-none hover:opacity-90 transition-opacity"
        style={{ backgroundColor: themeColor, color: "white" }}
      >
        Search
      </Button>
    </form>
  );
}
