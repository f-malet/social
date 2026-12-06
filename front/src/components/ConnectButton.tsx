"use client";

import { useAppKit } from "@reown/appkit/react";
import { Wallet } from "lucide-react";
import { zeroAddress } from "viem";
import { useAccount, useReadContract } from "wagmi";
import { Avatar } from "@/components/Avatar";
import { socialContract } from "@/config/socialContract";
import { shortAddress } from "@/lib/shortAddress";

// Notre propre bouton à la place de celui de Reown, pour suivre le thème. Seule la fenêtre de
// connexion reste celle de Reown (open), colorée par themeVariables dans Web3Provider.
// wide : occupe toute la largeur de son conteneur (colonne de droite sur grand écran).
export function ConnectButton({ wide = false }: { wide?: boolean }) {
  const { open } = useAppKit();
  const { address, isConnected } = useAccount();
  const author = useReadContract({
    ...socialContract,
    functionName: "authors",
    args: [address ?? zeroAddress],
    query: { enabled: address !== undefined },
  });

  if (!isConnected || address === undefined) {
    return (
      <button
        type="button"
        onClick={() => open()}
        className={`btn-primary flex items-center justify-center gap-2 ${wide ? "w-full" : ""}`}
      >
        <Wallet className="size-4" aria-hidden />
        Connecter le wallet
      </button>
    );
  }

  const [pseudo, exists] = author.data ?? ["", false];

  return (
    <button
      type="button"
      onClick={() => open({ view: "Account" })}
      title="Mon compte"
      className={`wallet-chip ${wide ? "w-full" : ""}`}
    >
      <Avatar address={address} pseudo={exists ? pseudo : "?"} size="sm" />
      <span className="flex min-w-0 flex-col items-start leading-tight">
        {exists ? <span className="truncate font-semibold text-fg">@{pseudo}</span> : null}
        <span className="font-mono text-xs text-muted">{shortAddress(address)}</span>
      </span>
    </button>
  );
}
