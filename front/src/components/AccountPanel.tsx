"use client";

import { useAccount, useReadContract, useSwitchChain } from "wagmi";
import { zeroAddress } from "viem";
import { ComposeForm } from "@/components/ComposeForm";
import { RegisterForm } from "@/components/RegisterForm";
import { socialContract } from "@/config/socialContract";

export function AccountPanel() {
  const { address, isConnected, chainId } = useAccount();
  const { switchChain, isPending: isSwitching } = useSwitchChain();
  const author = useReadContract({
    ...socialContract,
    functionName: "authors",
    args: [address ?? zeroAddress],
    query: { enabled: address !== undefined },
  });

  if (!isConnected) {
    return (
      <p className="panel">
        Connecte ton wallet pour t&apos;inscrire et publier.
      </p>
    );
  }

  if (chainId !== socialContract.chainId) {
    return (
      <div className={`panel flex items-center justify-between gap-3`}>
        <span>Ton wallet n&apos;est pas sur le bon réseau.</span>
        <button
          type="button"
          disabled={isSwitching}
          onClick={() => switchChain({ chainId: socialContract.chainId })}
          className="btn-primary"
        >
          Changer de réseau
        </button>
      </div>
    );
  }

  if (author.isPending) {
    return <p className="panel">Chargement de ton profil…</p>;
  }

  const [pseudo, exists] = author.data ?? ["", false];

  if (!exists) {
    return <RegisterForm />;
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">
        Connecté en tant que{" "}
        <span className="font-semibold text-fg">
          @{pseudo}
        </span>
      </p>
      <ComposeForm />
    </div>
  );
}
