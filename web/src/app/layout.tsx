import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { ThemeProvider } from "@/components/theme-provider";
import Script from "next/script";
import { config } from "@/lib/config";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800", "900"],
});

export const dynamic = "force-dynamic";
export const revalidate = 0;


import { getSiteSettings } from "@/lib/settings";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  const siteName = settings.site_name || "Kriptokyng";
  const siteTag = settings.site_tag || "Multi-Chain Explorer";
  
  // Cache busting timestamp
  const ts = Date.now();
  
  const favicon = settings.favicon_url ? `${settings.favicon_url}?v=${ts}` : "/favicon.ico";
  const ogImage = settings.og_image_url ? `${settings.og_image_url}?v=${ts}` : "";

  return {
    title: {
      template: `%s | ${siteName}`,
      default: `${siteName} — ${siteTag}`,
    },
    description: settings.site_description,
    keywords: settings.site_keywords,
    icons: {
      icon: favicon,
      shortcut: favicon,
      apple: favicon,
    },
    openGraph: {
      title: `${siteName} — ${siteTag}`,
      description: settings.site_description,
      images: ogImage ? [{ url: ogImage }] : [],
    },
    manifest: "/manifest.json",
  };
}





import { Footer } from "@/components/Footer";

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const settings = await getSiteSettings();
  const gaId = settings.google_analytics_id;

  return (
    <html lang="en" suppressHydrationWarning className={`${inter.variable} h-full antialiased`}>
      <head>
        {gaId && (
          <>
            <Script
              async
              src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`}
              strategy="afterInteractive"
            />
            <Script id="google-analytics" strategy="afterInteractive">
              {`
                window.dataLayer = window.dataLayer || [];
                function gtag(){dataLayer.push(arguments);}
                gtag('js', new Date());
                gtag('config', '${gaId}');
              `}
            </Script>
          </>
        )}
        <Script 
          async 
          src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-3060302300389997" 
          crossOrigin="anonymous" 
          strategy="afterInteractive" 
        />
        <meta name="theme-color" content="#0a0b0f" />
        <link rel="manifest" href="/manifest.json" />
      </head>

      <body className="min-h-full flex flex-col bg-background text-foreground">
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          forcedTheme="dark"
          disableTransitionOnChange
        >
          {children}
          <Footer />
        </ThemeProvider>
        {/* SW Disabled to prevent stale content caching */}
        {/* <Script id="sw-register" strategy="afterInteractive">
          {`if ('serviceWorker' in navigator) { navigator.serviceWorker.register('/sw.js').catch(() => {}); }`}
        </Script> */}
      </body>
    </html>
  );
}

