export const config = {
  siteName: process.env.NEXT_PUBLIC_SITE_NAME || "KryptoKyng Explorer",
  siteDescription: process.env.NEXT_PUBLIC_SITE_DESCRIPTION || "A premium multi-chain block explorer",
  siteKeywords: process.env.NEXT_PUBLIC_SITE_KEYWORDS || "blockchain, explorer, crypto",
  defaultNetwork: process.env.NEXT_PUBLIC_DEFAULT_NETWORK || "bch",
  apiUrl: process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080/api",
};

