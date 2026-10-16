"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { hardhat } from "@reown/appkit/networks";
import { createAppKit } from "@reown/appkit/react";
import type { ReactNode } from "react";
import { WagmiProvider } from "wagmi";
import { networks, projectId, wagmiAdapter } from "@/config/wagmi";

const queryClient = new QueryClient();

createAppKit({
  adapters: [wagmiAdapter],
  projectId,
  networks,
  defaultNetwork: hardhat,
  metadata: {
    name: "Tweetchain",
    description: "A Twitter-like on the blockchain",
    url: "http://localhost:3000",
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
