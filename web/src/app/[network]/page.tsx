import { Metadata } from "next";
import { config } from "@/lib/config";
import CoinExplorerClient from "./client-page";

type Props = {
  params: Promise<{ network: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { network } = await params;
  const networkUpper = network.toUpperCase();

  // Try to fetch coin info for better SEO if needed, or just use naming convention
  return {
    title: `${networkUpper} Explorer | ${config.siteName}`,
    description: `Real-time blockchain explorer for ${networkUpper}. View latest blocks, transactions, and address statistics on the Kriptokyng multi-chain platform.`,
    keywords: `${networkUpper}, block explorer, blockchain, crypto, ${config.siteKeywords}`,
    openGraph: {
      title: `${networkUpper} Blockchain Explorer`,
      description: `Track transactions and blocks on the ${networkUpper} network.`,
      images: [`/api/og?network=${network}`],
    }
  };
}

export default async function Page({ params }: Props) {
  return <CoinExplorerClient params={params} />;
}
