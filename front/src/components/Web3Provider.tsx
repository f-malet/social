"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createAppKit, useAppKitTheme } from "@reown/appkit/react";
import { useEffect } from "react";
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
  // La fenêtre de connexion reprend les variables du thème (src/styles/theme.css) au lieu de son bleu.
  themeVariables: {
    "--w3m-accent": "var(--accent)",
    "--w3m-font-family": "var(--font-geist-sans)",
    "--w3m-border-radius-master": "2px",
  },
});

// La fenêtre Reown suit le réglage clair / sombre du système, comme le site (theme.css).
function SyncWalletModalTheme() {
  const { setThemeMode } = useAppKitTheme();

  useEffect(() => {
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => setThemeMode(query.matches ? "dark" : "light");
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, [setThemeMode]);

  return null;
}

export function Web3Provider({ children }: { children: ReactNode }) {
  return (
    <WagmiProvider config={wagmiAdapter.wagmiConfig}>
      <SyncWalletModalTheme />
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </WagmiProvider>
  );
}
