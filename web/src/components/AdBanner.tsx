"use client";

import { useEffect, useState, useRef } from "react";
import { config } from "@/lib/config";

interface AdBannerProps {
  placement: string;
}

export function AdBanner({ placement }: AdBannerProps) {
  const [adCode, setAdCode] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch(`${config.apiUrl}/ads/${placement}`)
      .then(res => {
        if (!res.ok) return null;
        return res.json();
      })
      .then(data => {
        if (data?.ad_code) {
          setAdCode(data.ad_code);
        }
      })
      .catch(() => {});
  }, [placement]);

  useEffect(() => {
    if (!adCode || !containerRef.current) return;

    const container = containerRef.current;
    container.innerHTML = adCode;

    const scripts = container.querySelectorAll("script");
    scripts.forEach((oldScript) => {
      const newScript = document.createElement("script");
      Array.from(oldScript.attributes).forEach((attr) => {
        newScript.setAttribute(attr.name, attr.value);
      });
      if (oldScript.textContent) {
        newScript.textContent = oldScript.textContent;
      }
      oldScript.parentNode?.replaceChild(newScript, oldScript);
    });
  }, [adCode]);

  if (!adCode) return null;

  return (
    <div className="w-full flex justify-center my-8 transition-opacity duration-700 ease-in-out">
      <div
        ref={containerRef}
        className="ad-banner w-full max-w-4xl overflow-hidden rounded-lg bg-transparent min-h-[90px]"
      />
    </div>
  );
}
