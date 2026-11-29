"use client";

import { useQueryClient } from "@tanstack/react-query";
import { hardhat } from "@reown/appkit/networks";
import { useEffect, useRef } from "react";
import type { Hash } from "viem";
import { useAccount, useWaitForTransactionReceipt, useWriteContract } from "wagmi";
import { usdcContract } from "@/config/usdcContract";
import { useSocBalances } from "@/hooks/useSocBalances";
import { formatTokenAmount } from "@/lib/formatTokenAmount";
import { getContractErrorMessage } from "@/lib/getContractErrorMessage";

const PANEL_CLASSES =
  "rounded-xl border border-zinc-200 bg-white p-4 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400";
const USDC_DECIMALS = 6;
// 100 USDC in USDC units (6 decimals).
const TEST_USDC_AMOUNT = 100_000_000n;

// Local chain only: MockUSDC lets anyone mint. Circle's USDC has its own faucet.
function TestUsdcButton() {
  const { address } = useAccount();
  const queryClient = useQueryClient();
  const { queryKey } = useSocBalances();
  const { mutate, data: hash, isPending, error } = useWriteContract();
  const receipt = useWaitForTransactionReceipt({ hash });
  // The balances' queryKey is a new array on each render: without this, the effect
  // would refresh the balances again after every refresh.
  const refreshedHash = useRef<Hash | undefined>(undefined);

  useEffect(() => {
    if (receipt.isSuccess && hash !== refreshedHash.current) {
      refreshedHash.current = hash;
      queryClient.invalidateQueries({ queryKey });
    }
  }, [receipt.isSuccess, hash, queryClient, queryKey]);

  if (!address) {
    return null;
  }

  const isBusy = isPending || receipt.isLoading;

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        disabled={isBusy}
        onClick={() =>
          mutate({ ...usdcContract, functionName: "mint", args: [address, TEST_USDC_AMOUNT] })
        }
        className="self-start rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium disabled:opacity-40 dark:border-zinc-700"
      >
        {isBusy ? "Envoi…" : "Obtenir 100 USDC de test"}
      </button>
      {error ? <p className="text-sm text-red-600">{getContractErrorMessage(error)}</p> : null}
    </div>
  );
}

export function WalletPanel() {
  const { isConnected, chainId } = useAccount();
  const { usdc, soc, isError } = useSocBalances();

  if (!isConnected) {
    return <p className={PANEL_CLASSES}>Connecte ton wallet pour voir ton portefeuille.</p>;
  }

  return (
    <section className={`${PANEL_CLASSES} flex flex-col gap-3`}>
      <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500">Portefeuille</h2>
      {isError ? (
        <p className="text-red-600">Impossible de lire les soldes.</p>
      ) : (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt>USDC</dt>
          <dd className="font-semibold text-zinc-950 dark:text-zinc-50">
            {usdc !== undefined ? formatTokenAmount(usdc, USDC_DECIMALS) : "…"}
          </dd>
          <dt>SOC</dt>
          <dd className="font-semibold text-zinc-950 dark:text-zinc-50">
            {soc !== undefined ? formatTokenAmount(soc, 18) : "…"}
          </dd>
        </dl>
      )}
      <p className="text-sm text-zinc-500">1 SOC = 0,001 USDC (1 USDC = 1 000 SOC).</p>
      {chainId === hardhat.id ? (
        <TestUsdcButton />
      ) : (
        <a
          href="https://faucet.circle.com"
          target="_blank"
          rel="noreferrer"
          className="text-sm underline"
        >
          Obtenir des USDC de test (faucet Circle)
        </a>
      )}
    </section>
  );
}
