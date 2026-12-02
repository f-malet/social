"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createAppKit } from "@reown/appkit/react";
import type { ReactNode } from "react";
import { WagmiProvider } from "wagmi";
import { appChain, siteUrl } from "@/config/chain";
import { networks, projectId, wagmiAdapter } from "@/config/wagmi";
import { LogsRangeError } from "@/lib/getLogsInRanges";

const MAX_READ_RETRIES = 3;

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Une plage refusée par le fournisseur RPC le restera : on affiche l'erreur tout de suite.
      // Les autres erreurs (réseau, nœud lent) gardent leurs nouveaux essais.
      retry: (failureCount, error) =>
        !(error instanceof LogsRangeError) && failureCount < MAX_READ_RETRIES,
    },
  },
});

createAppKit({
  adapters: [wagmiAdapter],
  projectId,
  networks,
  defaultNetwork: appChain,
  metadata: {
    name: "Social",
    description: "A Twitter-like on the blockchain",
    url: siteUrl,
    icons: [],
  },
  features: {
    analytics: false,
  },
});

export function Web3Provider({ children }: { children: ReactNode }) {
  return (
    <WagmiProvider config={wagmiAdapter.wagmiConfig}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </WagmiProvider>
  );
}
