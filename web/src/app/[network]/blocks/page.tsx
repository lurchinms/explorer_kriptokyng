import { Metadata } from "next";
import { config } from "@/lib/config";
import BlocksGalleryClient from "./client-page";

type Props = {
  params: Promise<{ network: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { network } = await params;
  const networkUpper = network.toUpperCase();

  return {
    title: `${networkUpper} Blocks | ${config.siteName}`,
    description: `Explore all blocks on the ${networkUpper} blockchain. Real-time list of block height, hash, transactions, and size.`,
    keywords: `${networkUpper} blocks, ${networkUpper} explorer, blockchain blocks`,
  };
}

export default async function Page({ params }: Props) {
  return <BlocksGalleryClient params={params} />;
}
