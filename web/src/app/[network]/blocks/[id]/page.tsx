import { Metadata } from "next";
import { config } from "@/lib/config";
import BlockDetailClient from "./client-page";

type Props = {
  params: Promise<{ network: string; id: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { network, id } = await params;
  const networkUpper = network.toUpperCase();

  return {
    title: `Block #${id} | ${networkUpper} | ${config.siteName}`,
    description: `Details for block ${id} on the ${networkUpper} network. View timestamp, transaction count, size, and difficulty.`,
  };
}

export default async function Page({ params }: Props) {
  return <BlockDetailClient params={params} />;
}
