import { config } from "./config";

export interface SiteSettings {
  site_name: string;
  site_tag: string;
  site_description: string;
  site_keywords: string;
  favicon_url: string;
  og_image_url: string;
  google_analytics_id: string;
  footer_text: string;
  footer_link: string;
}

export async function getSiteSettings(): Promise<SiteSettings> {
  try {
    const res = await fetch(`${config.apiUrl}/settings`, { 
      next: { revalidate: 0 } // No cache for testing immediate updates
    });
    if (!res.ok) throw new Error("Failed to fetch settings");
    return await res.json();
  } catch (err) {
    console.error("Error fetching settings:", err);
    return {
      site_name: config.siteName,
      site_tag: "Multi-Chain Blockchain Explorer",
      site_description: config.siteDescription,
      site_keywords: config.siteKeywords,
      favicon_url: "/favicon.ico",
      og_image_url: "",
      google_analytics_id: "",
      footer_text: "Developed by Soosho",
      footer_link: "https://github.com/soosho",
    };
  }
}



