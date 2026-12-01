"use client";

import { useState } from "react";
import Link from "next/link";
import { Blocks, Code2, Copy, Check, ChevronDown, ChevronUp, ExternalLink } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { config } from "@/lib/config";

interface Endpoint {
  method: string;
  path: string;
  description: string;
  params?: { name: string; type: string; description: string }[];
  exampleResponse?: string;
}

const endpoints: Record<string, Endpoint[]> = {
  "General": [
    {
      method: "GET", path: "/api/health",
      description: "Check if the API is online",
      exampleResponse: `{ "status": "ok", "version": "2.0.0" }`
    },
    {
      method: "GET", path: "/api/coins",
      description: "List all supported networks with stats",
      exampleResponse: `[{ "symbol": "BC2", "name": "BitcoinII", "last_height": 53000, "block_count": 53000, "tx_count": 120000 }]`
    },
  ],
  "Blockchain Data": [
    {
      method: "GET", path: "/api/:network/stats",
      description: "Get network statistics",
      params: [{ name: "network", type: "string", description: "Network symbol (e.g. BC2, WJK)" }],
    },
    {
      method: "GET", path: "/api/:network/blocks",
      description: "List blocks with pagination",
      params: [
        { name: "network", type: "string", description: "Network symbol" },
        { name: "page", type: "integer", description: "Page number (default: 1)" },
        { name: "limit", type: "integer", description: "Results per page (max: 100)" },
      ],
    },
    {
      method: "GET", path: "/api/:network/block/:id",
      description: "Get block by height or hash",
      params: [
        { name: "network", type: "string", description: "Network symbol" },
        { name: "id", type: "string", description: "Block height or hash" },
      ],
    },
    {
      method: "GET", path: "/api/:network/txs",
      description: "List transactions with pagination",
      params: [
        { name: "network", type: "string", description: "Network symbol" },
        { name: "page", type: "integer", description: "Page number" },
        { name: "limit", type: "integer", description: "Results per page" },
      ],
    },
    {
      method: "GET", path: "/api/:network/tx/:hash",
      description: "Get transaction details by hash",
      params: [{ name: "hash", type: "string", description: "Transaction hash (64 chars)" }],
    },
    {
      method: "GET", path: "/api/:network/address/:address",
      description: "Get address details with transaction history",
      params: [{ name: "address", type: "string", description: "Wallet address" }],
    },
    {
      method: "GET", path: "/api/:network/address/:address/stats",
      description: "Get address balance history & chart data",
      params: [
        { name: "address", type: "string", description: "Wallet address" },
        { name: "interval", type: "string", description: "monthly or weekly" },
      ],
    },
    {
      method: "GET", path: "/api/:network/richlist",
      description: "Get top addresses by balance",
      params: [
        { name: "page", type: "integer", description: "Page number" },
        { name: "limit", type: "integer", description: "Results per page" },
      ],
    },
  ],
  "Analytics & Live Data": [
    {
      method: "GET", path: "/api/:network/analytics",
      description: "Get network analytics (difficulty, daily tx volume, block production)",
      params: [{ name: "days", type: "integer", description: "Lookback period in days (default: 30, max: 365)" }],
    },
    {
      method: "GET", path: "/api/:network/mempool",
      description: "Get current mempool (unconfirmed transactions)",
    },
    {
      method: "GET", path: "/api/:network/search",
      description: "Predictive search across blocks, transactions, and addresses",
      params: [{ name: "q", type: "string", description: "Search query (min 2 chars)" }],
    },
  ],
};

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
      className="text-white/20 hover:text-white/60 transition-colors"
    >
      {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
    </button>
  );
}

function EndpointCard({ ep }: { ep: Endpoint }) {
  const [expanded, setExpanded] = useState(false);
  const fullUrl = `${config.apiUrl.replace("/api", "")}${ep.path}`;

  return (
    <div className="rounded-lg bg-white/[0.02] border border-white/[0.06] overflow-hidden">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full px-4 py-3 flex items-center justify-between hover:bg-white/[0.02] transition-colors"
      >
        <div className="flex items-center gap-3">
          <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
            ep.method === "GET" ? "bg-emerald-500/10 text-emerald-400" : "bg-blue-500/10 text-blue-400"
          }`}>{ep.method}</span>
          <code className="text-sm font-mono text-white/70">{ep.path}</code>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-white/30 hidden md:block">{ep.description}</span>
          {expanded ? <ChevronUp className="w-4 h-4 text-white/30" /> : <ChevronDown className="w-4 h-4 text-white/30" />}
        </div>
      </button>

      {expanded && (
        <div className="border-t border-white/5 px-4 py-4 space-y-4">
          <p className="text-sm text-white/60">{ep.description}</p>

          {/* URL */}
          <div>
            <div className="text-[10px] uppercase tracking-wider text-white/30 font-bold mb-1">Full URL</div>
            <div className="flex items-center gap-2 bg-black/50 rounded-lg px-3 py-2">
              <code className="text-xs font-mono text-emerald-400 flex-1 truncate">{fullUrl}</code>
              <CopyButton text={fullUrl} />
            </div>
          </div>

          {/* Parameters */}
          {ep.params && ep.params.length > 0 && (
            <div>
              <div className="text-[10px] uppercase tracking-wider text-white/30 font-bold mb-2">Parameters</div>
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-white/30 border-b border-white/5">
                    <th className="text-left py-1.5 font-bold uppercase tracking-wider">Name</th>
                    <th className="text-left py-1.5 font-bold uppercase tracking-wider">Type</th>
                    <th className="text-left py-1.5 font-bold uppercase tracking-wider">Description</th>
                  </tr>
                </thead>
                <tbody>
                  {ep.params.map(p => (
                    <tr key={p.name} className="border-b border-white/5">
                      <td className="py-1.5 font-mono text-blue-400">{p.name}</td>
                      <td className="py-1.5 text-white/40">{p.type}</td>
                      <td className="py-1.5 text-white/60">{p.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Example Response */}
          {ep.exampleResponse && (
            <div>
              <div className="text-[10px] uppercase tracking-wider text-white/30 font-bold mb-1">Example Response</div>
              <pre className="bg-black/50 rounded-lg px-3 py-2 text-xs font-mono text-white/60 overflow-x-auto">
                {ep.exampleResponse}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function ApiDocsPage() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <Navbar showLinks={false} />

      <div className="container mx-auto px-6 py-12 max-w-4xl">
        <div className="mb-10">
          <div className="flex items-center gap-3 mb-4">
            <Code2 className="w-8 h-8 text-blue-500" />
            <h1 className="text-3xl font-black">Public API</h1>
          </div>
          <p className="text-white/50 leading-relaxed max-w-2xl">
            Access blockchain data programmatically. All endpoints return JSON. No authentication is required for public endpoints. Rate limiting applies.
          </p>
          <div className="flex items-center gap-2 mt-4 bg-white/[0.03] border border-white/10 rounded-lg px-3 py-2 w-fit">
            <span className="text-[10px] uppercase tracking-wider text-white/30 font-bold">Base URL</span>
            <code className="text-sm font-mono text-emerald-400">{config.apiUrl}</code>
            <CopyButton text={config.apiUrl} />
          </div>
        </div>

        {Object.entries(endpoints).map(([section, eps]) => (
          <div key={section} className="mb-8">
            <h2 className="text-xs font-bold text-white/40 uppercase tracking-widest mb-3">{section}</h2>
            <div className="space-y-2">
              {eps.map((ep, i) => <EndpointCard key={i} ep={ep} />)}
            </div>
          </div>
        ))}


      </div>
    </main>
  );
}
