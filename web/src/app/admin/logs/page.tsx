"use client";
import { useEffect, useState, useRef } from "react";
import { Terminal, Play, Square, Trash2 } from "lucide-react";
import { config } from "@/lib/config";

export default function LogsPage() {
  const [logs, setLogs] = useState<string[]>([]);
  const [isStreaming, setIsStreaming] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);
  const eventSourceRef = useRef<EventSource | null>(null);

  const connect = () => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
    }
    const token = sessionStorage.getItem("atk");
    const es = new EventSource(`${config.apiUrl}/admin/logs/stream?token=${token}`);
    
    es.onmessage = (event) => {
      const newLines = event.data.split('\n');
      setLogs((prev) => [...prev, ...newLines].slice(-1000)); // Keep last 1000 lines
    };
    
    es.onerror = () => {
      // Keep trying to reconnect automatically (EventSource default behavior)
    };
    
    eventSourceRef.current = es;
    setIsStreaming(true);
  };

  const disconnect = () => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    setIsStreaming(false);
  };

  useEffect(() => {
    connect();
    return () => disconnect();
  }, []);

  useEffect(() => {
    if (isStreaming && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logs, isStreaming]);

  const clearLogs = () => setLogs([]);

  return (
    <div className="space-y-4 h-full flex flex-col">
      <div className="flex items-center justify-between bg-card p-4 rounded-xl border border-border shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
            <Terminal className="w-5 h-5 text-emerald-500" />
          </div>
          <div>
            <h1 className="text-xl font-bold">Backend Logs</h1>
            <p className="text-sm text-muted-foreground">Real-time journalctl stream</p>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          {isStreaming ? (
            <button onClick={disconnect} className="flex items-center gap-2 px-3 py-1.5 bg-rose-500/20 text-rose-400 border border-rose-500/30 rounded-lg text-sm hover:bg-rose-500/30 transition">
              <Square className="w-4 h-4 fill-current" /> Stop
            </button>
          ) : (
            <button onClick={connect} className="flex items-center gap-2 px-3 py-1.5 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-lg text-sm hover:bg-emerald-500/30 transition">
              <Play className="w-4 h-4 fill-current" /> Stream
            </button>
          )}
          <button onClick={clearLogs} className="flex items-center gap-2 px-3 py-1.5 bg-accent text-muted-foreground border border-border rounded-lg text-sm hover:bg-accent/80 transition">
            <Trash2 className="w-4 h-4" /> Clear
          </button>
        </div>
      </div>

      <div 
        ref={scrollRef}
        className="bg-black rounded-xl border border-border p-4 font-mono text-[11px] overflow-y-auto custom-scrollbar relative h-[70vh] min-h-[400px]"
      >
        {!isStreaming && (
          <div className="sticky top-0 right-0 left-0 bg-rose-500/10 text-rose-400 text-center py-1 text-[10px] uppercase font-bold border-b border-rose-500/20 mb-2 rounded-sm backdrop-blur-sm z-10">
            Streaming Paused
          </div>
        )}
        <div className="space-y-1">
          {logs.map((log, i) => (
            <div key={i} className="text-emerald-500/90 hover:bg-white/5 px-2 py-0.5 rounded break-all whitespace-pre-wrap leading-relaxed">
              {log}
            </div>
          ))}
          {logs.length === 0 && (
            <div className="text-muted-foreground/20 text-center py-10">Waiting for logs...</div>
          )}
        </div>
      </div>
    </div>
  );
}
