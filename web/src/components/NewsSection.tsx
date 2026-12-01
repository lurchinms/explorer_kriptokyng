"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, Clock, Newspaper } from "lucide-react";
import { config } from "@/lib/config";

interface NewsItem {
  title: string;
  link: string;
  description: string;
  pub_date: string;
  source: string;
  image: string;
}

export function NewsSection() {
  const [news, setNews] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${config.apiUrl}/news`)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setNews(data.slice(0, 16)); // Display top 16 news items
        }
      })
      .catch((err) => console.error("Failed to fetch news:", err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="w-full py-12 animate-pulse">
        <div className="h-8 w-48 bg-white/10 rounded mb-8"></div>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {[...Array(16)].map((_, i) => (
            <div key={i} className="h-64 bg-white/5 rounded-2xl border border-white/5"></div>
          ))}
        </div>
      </div>
    );
  }

  if (news.length === 0) {
    return null;
  }

  return (
    <div className="w-full py-12">
      <div className="flex items-center gap-3 mb-8">
        <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center">
          <Newspaper className="w-5 h-5 text-blue-400" />
        </div>
        <div>
          <h2 className="text-xl font-bold">Latest Crypto News</h2>
          <p className="text-sm text-muted-foreground">Aggregated from top publishers</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
        {news.map((item, index) => (
          <Link
            key={index}
            href={item.link}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex flex-col bg-card border border-border rounded-2xl overflow-hidden hover:border-blue-500/30 transition-all duration-300 hover:shadow-[0_0_20px_rgba(59,130,246,0.1)] hover:-translate-y-1"
          >
            {item.image ? (
              <div className="w-full h-40 overflow-hidden bg-white/5">
                <img
                  src={item.image}
                  alt={item.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  onError={(e) => {
                    (e.target as HTMLImageElement).style.display = "none";
                  }}
                />
              </div>
            ) : (
              <div className="w-full h-40 bg-gradient-to-br from-blue-500/10 to-purple-500/10 flex items-center justify-center">
                <Newspaper className="w-10 h-10 text-white/20" />
              </div>
            )}
            
            <div className="p-5 flex flex-col flex-grow">
              <div className="flex items-center gap-2 mb-3">
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded bg-white/5 text-muted-foreground">
                  {item.source}
                </span>
                <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {new Date(item.pub_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                </span>
              </div>
              
              <h3 className="font-bold text-sm leading-tight mb-2 group-hover:text-blue-400 transition-colors line-clamp-2">
                {item.title}
              </h3>
              
              <p className="text-xs text-muted-foreground line-clamp-2 mb-4 flex-grow">
                {item.description.replace(/<[^>]*>?/gm, '')}
              </p>
              
              <div className="mt-auto flex items-center text-xs font-bold text-blue-500/70 group-hover:text-blue-400 transition-colors">
                Read Article <ExternalLink className="w-3 h-3 ml-1" />
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
