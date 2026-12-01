import { Metadata } from "next";
import { config } from "@/lib/config";
import TransactionDetailClient from "./client-page";

type Props = {
  params: Promise<{ network: string; hash: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { network, hash } = await params;
  const networkUpper = network.toUpperCase();

  return {
    title: `Transaction ${hash.substring(0, 8)}... | ${networkUpper} | ${config.siteName}`,
    description: `View transaction details for hash ${hash} on the ${networkUpper} blockchain. Check inputs, outputs, fees, and confirmations.`,
  };
}

export default async function Page({ params }: Props) {
  return <TransactionDetailClient params={params} />;
}
