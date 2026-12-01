"use client";

import { useEffect, useState } from "react";
import { Server, Wifi, WifiOff, HardDrive, Cpu, Clock, ArrowDownUp, ChevronDown, ChevronUp } from "lucide-react";
import { config } from "@/lib/config";

interface NodeData {
  symbol: string;
  name: string;
  rpc_host: string;
  rpc_port: string;
  online: boolean;
  block_height: number;
  peer_count: number;
  mining_info: Record<string, unknown> | null;
  network_info: Record<string, unknown> | null;
  peers: Array<Record<string, unknown>> | null;
}

export default function NodeHealthPage() {
  const [nodes, setNodes] = useState<NodeData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [expandedNode, setExpandedNode] = useState<string | null>(null);

  const fetchHealth = () => {
    const token = sessionStorage.getItem("atk");
    fetch(`${config.apiUrl}/admin/node-health`, {
      headers: { Authorization: token || "" },
    })
      .then(r => r.json())
      .then(data => {
        setNodes(data.nodes || []);
        setIsLoading(false);
      })
      .catch(console.error);
  };

  useEffect(() => {
    fetchHealth();
    const interval = setInterval(fetchHealth, 15000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center">
            <Server className="w-5 h-5 text-cyan-500" />
          </div>
          <div>
            <h1 className="text-xl font-bold">Node Health</h1>
            <p className="text-sm text-white/40">RPC node status & diagnostics</p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs text-white/30">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          Auto-refreshing
        </div>
      </div>

      {isLoading ? (
        <div className="text-center text-white/20 py-20">Loading node health...</div>
      ) : (
        <div className="space-y-4">
          {nodes.map((node) => (
            <div key={node.symbol} className="rounded-xl bg-[#11131a] border border-white/5 overflow-hidden">
              {/* Node Header */}
              <button
                onClick={() => setExpandedNode(expandedNode === node.symbol ? null : node.symbol)}
                className="w-full px-5 py-4 flex items-center justify-between hover:bg-white/[0.02] transition-colors"
              >
                <div className="flex items-center gap-4">
                  <div className={`w-3 h-3 rounded-full ${node.online ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" : "bg-rose-500"}`} />
                  <div className="text-left">
                    <div className="font-bold">{node.name} <span className="text-white/30 text-xs ml-1">{node.symbol}</span></div>
                    <div className="text-xs text-white/30 mt-0.5">{node.rpc_host}:{node.rpc_port}</div>
                  </div>
                </div>
                <div className="flex items-center gap-6">
                  <div className="text-right hidden md:block">
                    <div className="text-[10px] uppercase tracking-widest text-white/30 font-bold">Height</div>
                    <div className="text-sm font-mono">{node.block_height?.toLocaleString() || "—"}</div>
                  </div>
                  <div className="text-right hidden md:block">
                    <div className="text-[10px] uppercase tracking-widest text-white/30 font-bold">Peers</div>
                    <div className="text-sm font-mono">{node.peer_count}</div>
                  </div>
                  <div className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${node.online ? "bg-emerald-500/10 text-emerald-400" : "bg-rose-500/10 text-rose-400"}`}>
                    {node.online ? "Online" : "Offline"}
                  </div>
                  {expandedNode === node.symbol ? <ChevronUp className="w-4 h-4 text-white/30" /> : <ChevronDown className="w-4 h-4 text-white/30" />}
                </div>
              </button>

              {/* Expanded Details */}
              {expandedNode === node.symbol && (
                <div className="border-t border-white/5 px-5 py-4 space-y-4">
                  {/* Mining Info */}
                  {node.mining_info && (
                    <div>
                      <h3 className="text-xs font-bold text-white/50 uppercase tracking-wider mb-2 flex items-center gap-2">
                        <HardDrive className="w-3.5 h-3.5" /> Mining Info
                      </h3>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        {Object.entries(node.mining_info).filter(([k]) => !["errors","genproclimit","generate","chain"].includes(k)).map(([key, value]) => (
                          <div key={key} className="bg-white/[0.03] rounded-lg p-3">
                            <div className="text-[10px] text-white/30 uppercase tracking-wider">{key.replace(/_/g, " ")}</div>
                            <div className="text-sm font-mono mt-1 truncate">{typeof value === "number" ? value.toLocaleString() : String(value)}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Network Info */}
                  {node.network_info && (
                    <div>
                      <h3 className="text-xs font-bold text-white/50 uppercase tracking-wider mb-2 flex items-center gap-2">
                        <Cpu className="w-3.5 h-3.5" /> Network Info
                      </h3>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        {Object.entries(node.network_info)
                          .filter(([k, v]) => typeof v !== "object" && !["warnings","localaddresses"].includes(k))
                          .map(([key, value]) => (
                            <div key={key} className="bg-white/[0.03] rounded-lg p-3">
                              <div className="text-[10px] text-white/30 uppercase tracking-wider">{key.replace(/_/g, " ")}</div>
                              <div className="text-sm font-mono mt-1 truncate">{typeof value === "number" ? value.toLocaleString() : String(value)}</div>
                            </div>
                          ))}
                      </div>
                    </div>
                  )}

                  {/* Connected Peers */}
                  {node.peers && node.peers.length > 0 && (
                    <div>
                      <h3 className="text-xs font-bold text-white/50 uppercase tracking-wider mb-2 flex items-center gap-2">
                        <ArrowDownUp className="w-3.5 h-3.5" /> Connected Peers ({node.peers.length})
                      </h3>
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="text-white/30 border-b border-white/5">
                              <th className="text-left py-2 px-3 font-bold uppercase tracking-wider">Address</th>
                              <th className="text-left py-2 px-3 font-bold uppercase tracking-wider">Client</th>
                              <th className="text-left py-2 px-3 font-bold uppercase tracking-wider">Direction</th>
                            </tr>
                          </thead>
                          <tbody>
                            {node.peers.map((peer, i) => (
                              <tr key={i} className="border-b border-white/5 hover:bg-white/[0.02]">
                                <td className="py-2 px-3 font-mono">{String(peer.addr || "")}</td>
                                <td className="py-2 px-3 text-white/50">{String(peer.subver || "").replace(/\//g, "")}</td>
                                <td className="py-2 px-3">
                                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${peer.inbound ? "bg-amber-500/10 text-amber-400" : "bg-blue-500/10 text-blue-400"}`}>
                                    {peer.inbound ? "Inbound" : "Outbound"}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
