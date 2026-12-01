import { Metadata } from "next";
import { config } from "@/lib/config";
import TransactionsGalleryClient from "./client-page";

type Props = {
  params: Promise<{ network: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { network } = await params;
  const networkUpper = network.toUpperCase();

  return {
    title: `${networkUpper} Transactions | ${config.siteName}`,
    description: `Browse all transactions on the ${networkUpper} blockchain. View transaction hash, block height, and value in real-time.`,
    keywords: `${networkUpper} transactions, ${networkUpper} explorer, blockchain txs`,
  };
}

export default async function Page({ params }: Props) {
  return <TransactionsGalleryClient params={params} />;
}
