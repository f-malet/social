"use client";

import Link from "next/link";
import { useSocBalances } from "@/hooks/useSocBalances";
import { formatTokenAmount } from "@/lib/formatTokenAmount";

export function SocBalanceLink() {
  const { soc } = useSocBalances();

  return (
    <Link
      href="/wallet"
      className="text-sm font-medium text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-50"
    >
      Portefeuille{soc !== undefined ? ` · ${formatTokenAmount(soc, 18)} SOC` : ""}
    </Link>
  );
}
