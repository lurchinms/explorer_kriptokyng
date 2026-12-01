"use client";

import * as React from "react";
import { Check, ChevronsUpDown } from "lucide-react";

import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { Network } from "@/lib/types";
import { config } from "@/lib/config";

interface NetworkSelectorProps {
  currentNetwork: string;
  onNetworkChange: (network: string) => void;
}

export function NetworkSelector({ currentNetwork, onNetworkChange }: NetworkSelectorProps) {
  const [networks, setNetworks] = React.useState<Network[]>([]);
  const value = currentNetwork;

  React.useEffect(() => {
    fetch(`${config.apiUrl}/admin/networks`)
      .then(res => res.json())
      .then(data => setNetworks(data.filter((n: Network) => n.is_enabled) || []))
      .catch(console.error);
  }, []);

  const getLabel = (val: string) => {
     const net = networks.find(n => n.symbol === val);
     return net ? net.name : val.toUpperCase();
  };

  const getIcon = (val: string) => {
    if (val === "ltc") return "🔵";
    if (val === "bch") return "🟢";
    return "💰";
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn(buttonVariants({ variant: "outline", size: "sm" }), "w-[180px] justify-between h-9 bg-background/50 border-muted-foreground/20 hover:bg-muted/50 cursor-pointer")}>
        <div className="flex items-center gap-2">
          <span className="text-xs">{getIcon(value)}</span>
          <span className={cn("truncate font-medium text-primary")}>
            {getLabel(value)}
          </span>
        </div>
        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[180px] bg-popover/95 backdrop-blur-sm border-muted">
        {networks.map((network) => (
          <DropdownMenuItem
            key={network.symbol}
            onSelect={() => onNetworkChange(network.symbol)}
            className="flex items-center justify-between cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <span className="text-xs">{getIcon(network.symbol)}</span>
              <span className={cn("font-medium")}>{network.name}</span>
            </div>
            {value === network.symbol && <Check className="h-4 w-4 text-primary" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

