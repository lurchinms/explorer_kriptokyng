"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { FaGithub } from "react-icons/fa";
import { config } from "@/lib/config";

export function Footer() {
  const [settings, setSettings] = useState<any>({});

  useEffect(() => {
    fetch(`${config.apiUrl}/settings`)
      .then(r => r.json())
      .then(d => setSettings(d))
      .catch(() => {});
  }, []);

  const footerText = "Developed by Kriptokyng";
  const footerLink = "https://github.com/lurchinms";

  return (
    <footer className="border-t border-border bg-background py-8 mt-auto">
      <div className="container mx-auto px-6">
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex flex-col items-center md:items-start gap-1">
            <p className="text-xs font-bold text-foreground/50 uppercase tracking-widest">
              Developed by <Link href={footerLink} target="_blank" className="text-foreground hover:text-primary transition-colors">Soosho</Link>
            </p>
            <p className="text-[10px] text-muted-foreground">
              &copy; {new Date().getFullYear()} {settings.site_name || "Kriptokyng"}. All rights reserved.
            </p>
          </div>
          
          <div className="flex items-center gap-6">
            <Link href="/api-docs" className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground hover:text-foreground transition-colors">
              API Documentation
            </Link>
            <Link href={footerLink} target="_blank" className="text-muted-foreground hover:text-foreground transition-colors">
              <FaGithub className="w-5 h-5" />
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}

