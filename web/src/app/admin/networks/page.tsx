"use client";

import { useState, useEffect } from "react";
import { Plus, Settings, Check, X, Shield, Activity, Save } from "lucide-react";
import { config } from "@/lib/config";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

interface Network {
  id: number;
  name: string;
  symbol: string;
  rpc_host: string;
  rpc_port: string;
  rpc_user: string;
  rpc_pass: string;
  is_enabled: boolean;
}

export default function AdminNetworks() {
  const [networks, setNetworks] = useState<Network[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [newNetwork, setNewNetwork] = useState({
    name: "",
    symbol: "",
    rpc_host: "127.0.0.1",
    rpc_port: "",
    rpc_user: "",
    rpc_pass: "",
    is_enabled: true
  });

  const fetchNetworks = async () => {
    try {
      const res = await fetch(`${config.apiUrl}/admin/networks`);
      const data = await res.json();
      setNetworks(data || []);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchNetworks();
  }, []);

  const toggleNetwork = async (id: number, currentStatus: boolean) => {
    try {
      await fetch(`${config.apiUrl}/admin/networks/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_enabled: !currentStatus })
      });
      fetchNetworks();
    } catch (e) {
      console.error(e);
    }
  };

  const addNetwork = async () => {
    try {
      await fetch(`${config.apiUrl}/admin/networks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newNetwork)
      });
      setNewNetwork({ name: "", symbol: "", rpc_host: "127.0.0.1", rpc_port: "", rpc_user: "", rpc_pass: "", is_enabled: true });
      fetchNetworks();
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="min-h-screen bg-transparent p-8">
      <div className="max-w-6xl mx-auto space-y-8">
        
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-4xl font-black flex items-center gap-3">
              <Shield className="w-10 h-10 text-primary" />
              Coin Management
            </h1>
            <p className="text-muted-foreground mt-1 text-lg">Add, configure, and monitor multi-chain indexers from a single panel.</p>
          </div>
          
          <Dialog>
            <DialogTrigger
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 bg-primary text-primary-foreground shadow-xl shadow-primary/20 hover:bg-primary/90 h-10 px-8"
            >
              <Plus className="w-5 h-5 mr-2" />
              Add New Coin
            </DialogTrigger>


            <DialogContent className="sm:max-w-[500px] border-muted bg-card/95 backdrop-blur-xl">
              <DialogHeader>
                <DialogTitle className="text-2xl font-black">Configure Network</DialogTitle>
              </DialogHeader>
              <div className="grid gap-6 py-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase text-muted-foreground">Coin Name</label>
                    <Input placeholder="e.g. Dogecoin" value={newNetwork.name} onChange={e => setNewNetwork({...newNetwork, name: e.target.value})} />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase text-muted-foreground">Symbol</label>
                    <Input placeholder="e.g. doge" value={newNetwork.symbol} onChange={e => setNewNetwork({...newNetwork, symbol: e.target.value.toLowerCase()})} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase text-muted-foreground">RPC Host</label>
                    <Input value={newNetwork.rpc_host} onChange={e => setNewNetwork({...newNetwork, rpc_host: e.target.value})} />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase text-muted-foreground">RPC Port</label>
                    <Input placeholder="9332" value={newNetwork.rpc_port} onChange={e => setNewNetwork({...newNetwork, rpc_port: e.target.value})} />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase text-muted-foreground">RPC Credentials</label>
                  <div className="grid grid-cols-2 gap-4">
                    <Input placeholder="Username" value={newNetwork.rpc_user} onChange={e => setNewNetwork({...newNetwork, rpc_user: e.target.value})} />
                    <Input placeholder="Password" type="password" value={newNetwork.rpc_pass} onChange={e => setNewNetwork({...newNetwork, rpc_pass: e.target.value})} />
                  </div>
                </div>
                <Button onClick={addNetwork} className="w-full font-bold h-12 text-lg">
                  Initialize Indexer
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        {/* Network List */}
        <Card className="border-muted bg-card/50 backdrop-blur-md shadow-2xl overflow-hidden">
          <CardHeader className="bg-muted/30 border-b border-muted/50 p-6">
            <CardTitle className="text-xl font-bold flex items-center gap-2">
              <Activity className="w-5 h-5 text-primary" />
              Active Indexers
            </CardTitle>
            <CardDescription>Manage your blockchain nodes and monitor high-frequency syncing.</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader className="bg-muted/10">
                <TableRow>
                  <TableHead className="pl-6 h-12 font-bold uppercase text-[10px] tracking-widest">Network</TableHead>
                  <TableHead className="h-12 font-bold uppercase text-[10px] tracking-widest">Symbol</TableHead>
                  <TableHead className="h-12 font-bold uppercase text-[10px] tracking-widest">RPC Node</TableHead>
                  <TableHead className="h-12 font-bold uppercase text-[10px] tracking-widest">Status</TableHead>
                  <TableHead className="text-right pr-6 h-12 font-bold uppercase text-[10px] tracking-widest">Visibility</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={5} className="h-32 text-center text-muted-foreground italic">
                      Fetching indexer configuration...
                    </TableCell>
                  </TableRow>
                ) : networks.map((net) => (
                  <TableRow key={net.id} className="hover:bg-primary/5 transition-colors group">
                    <TableCell className="pl-6 font-bold py-5">
                      <div className="flex items-center gap-3">
                        <div className={`w-2 h-2 rounded-full ${net.is_enabled ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
                        {net.name}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="font-mono font-black uppercase text-[10px] px-2 py-0">
                        {net.symbol}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-[11px] text-muted-foreground">
                      {net.rpc_host}:{net.rpc_port}
                    </TableCell>
                    <TableCell>
                      {net.is_enabled ? (
                        <Badge className="bg-emerald-500/10 text-emerald-500 border-emerald-500/20 text-[10px] font-bold">
                          SYNCING
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="text-[10px] font-bold opacity-50">
                          PAUSED
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right pr-6">
                      <div className="flex items-center justify-end gap-3">
                        <Switch 
                          checked={net.is_enabled} 
                          onCheckedChange={() => toggleNetwork(net.id, net.is_enabled)}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

      </div>
    </div>
  );
}
