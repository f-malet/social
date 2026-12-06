"use client";

import { CircleDollarSign, Coins } from "lucide-react";
import { useAccount, useWriteContract } from "wagmi";
import { BuySocForm } from "@/components/BuySocForm";
import { isLocalChain } from "@/config/chain";
import { RedeemSocForm } from "@/components/RedeemSocForm";
import { usdcContract } from "@/config/usdcContract";
import { useRefreshBalancesAfter } from "@/hooks/useRefreshBalancesAfter";
import { useSocBalances } from "@/hooks/useSocBalances";
import { formatTokenAmount } from "@/lib/formatTokenAmount";
import { getContractErrorMessage } from "@/lib/getContractErrorMessage";

const USDC_DECIMALS = 6;
// 100 USDC en unités d'USDC (6 décimales).
const TEST_USDC_AMOUNT = 100_000_000n;

// Chaîne locale uniquement : MockUSDC laisse n'importe qui en créer. L'USDC de Circle a son propre faucet.
function TestUsdcButton() {
  const { address } = useAccount();
  const { mutate, data: hash, isPending, error } = useWriteContract();
  const receipt = useRefreshBalancesAfter(hash);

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
          mutate({
            ...usdcContract,
            functionName: "mint",
            args: [address, TEST_USDC_AMOUNT],
          })
        }
        className="btn-secondary self-start"
      >
        {isBusy ? "Envoi…" : "Obtenir 100 USDC de test"}
      </button>
      {error ? <p className="text-sm text-danger">{getContractErrorMessage(error)}</p> : null}
    </div>
  );
}

export function WalletPanel() {
  const { isConnected } = useAccount();
  const { usdc, soc, isError } = useSocBalances();

  if (!isConnected) {
    return <p className="panel">Connecte ton wallet pour voir ton portefeuille.</p>;
  }

  return (
    <section className="flex flex-col gap-4">
      <h1 className="page-title">Portefeuille</h1>
      {isError ? (
        <p className="panel text-danger">Impossible de lire les soldes.</p>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <div className="stat stat-soc">
            <span className="stat-label">
              <Coins className="size-4" aria-hidden />
              SOC
            </span>
            <span className="stat-value">
              {soc !== undefined ? formatTokenAmount(soc, 18) : "…"}
            </span>
          </div>
          <div className="stat">
            <span className="stat-label">
              <CircleDollarSign className="size-4" aria-hidden />
              USDC
            </span>
            <span className="stat-value">
              {usdc !== undefined ? formatTokenAmount(usdc, USDC_DECIMALS) : "…"}
            </span>
          </div>
        </div>
      )}
      <p className="text-sm text-muted">1 SOC = 0,001 USDC (1 USDC = 1 000 SOC).</p>
      <div className="panel flex flex-col gap-4">
        <BuySocForm />
        <hr className="border-line" />
        <RedeemSocForm />
        {isLocalChain ? (
          <TestUsdcButton />
        ) : (
          <a
            href="https://faucet.circle.com"
            target="_blank"
            rel="noreferrer"
            className="link text-sm"
          >
            Obtenir des USDC de test (faucet Circle)
          </a>
        )}
      </div>
    </section>
  );
}
