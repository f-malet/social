"use client";

import { useAccount, useReadContract, useSwitchChain } from "wagmi";
import { zeroAddress } from "viem";
import { ComposeForm } from "@/components/ComposeForm";
import { RegisterForm } from "@/components/RegisterForm";
import { tweetchainContract } from "@/config/contract";

const PANEL_CLASSES =
  "rounded-xl border border-zinc-200 bg-white p-4 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400";

export function AccountPanel() {
  const { address, isConnected, chainId } = useAccount();
  const { switchChain, isPending: isSwitching } = useSwitchChain();
  const author = useReadContract({
    ...tweetchainContract,
    functionName: "authors",
    args: [address ?? zeroAddress],
    query: { enabled: address !== undefined },
  });

  if (!isConnected) {
    return (
      <p className={PANEL_CLASSES}>
        Connecte ton wallet pour t&apos;inscrire et publier.
      </p>
    );
  }

  if (chainId !== tweetchainContract.chainId) {
    return (
      <div className={`${PANEL_CLASSES} flex items-center justify-between gap-3`}>
        <span>Ton wallet n&apos;est pas sur le bon réseau.</span>
        <button
          type="button"
          disabled={isSwitching}
          onClick={() => switchChain({ chainId: tweetchainContract.chainId })}
          className="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white disabled:opacity-40 dark:bg-zinc-50 dark:text-zinc-950"
        >
          Changer de réseau
        </button>
      </div>
    );
  }

  if (author.isPending) {
    return <p className={PANEL_CLASSES}>Chargement de ton profil…</p>;
  }

  const [pseudo, exists] = author.data ?? ["", false];

  if (!exists) {
    return <RegisterForm />;
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-zinc-500">
        Connecté en tant que{" "}
        <span className="font-semibold text-zinc-950 dark:text-zinc-50">
          @{pseudo}
        </span>
      </p>
      <ComposeForm />
    </div>
  );
}
