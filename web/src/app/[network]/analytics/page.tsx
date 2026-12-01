import { Metadata } from "next";
import { config } from "@/lib/config";
import AnalyticsClient from "./client-page";

type Props = {
  params: Promise<{ network: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { network } = await params;
  const networkUpper = network.toUpperCase();

  return {
    title: `${networkUpper} Analytics | ${config.siteName}`,
    description: `Comprehensive blockchain analytics for ${networkUpper}. Track transaction volume, block size trends, and difficulty history.`,
  };
}

export default async function Page({ params }: Props) {
  return <AnalyticsClient params={params} />;
}
