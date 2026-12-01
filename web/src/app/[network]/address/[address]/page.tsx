import { Metadata } from "next";
import { config } from "@/lib/config";
import AddressDetailClient from "./client-page";

type Props = {
  params: Promise<{ network: string; address: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { network, address } = await params;
  const networkUpper = network.toUpperCase();

  return {
    title: `${address.substring(0, 8)}... | ${networkUpper} Address | ${config.siteName}`,
    description: `Balance, transaction history, and detailed statistics for address ${address} on the ${networkUpper} blockchain.`,
  };
}

export default async function Page({ params }: Props) {
  return <AddressDetailClient params={params} />;
}
