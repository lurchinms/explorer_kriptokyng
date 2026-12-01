import { Metadata } from "next";
import { config } from "@/lib/config";
import MempoolClient from "./client-page";

type Props = {
  params: Promise<{ network: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { network } = await params;
  const networkUpper = network.toUpperCase();

  return {
    title: `${networkUpper} Mempool | ${config.siteName}`,
    description: `Monitor unconfirmed transactions in the ${networkUpper} mempool. View real-time transaction flow and pending fee estimates.`,
  };
}

export default async function Page({ params }: Props) {
  return <MempoolClient params={params} />;
}
