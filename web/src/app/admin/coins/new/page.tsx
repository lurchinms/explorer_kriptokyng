"use client";
import CoinForm, { emptyCoin } from "../components/CoinForm";

export default function NewCoinPage() {
  return <CoinForm initial={emptyCoin()} isNew={true} />;
}
