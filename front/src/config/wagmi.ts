import { WagmiAdapter } from "@reown/appkit-adapter-wagmi";
import type { AppKitNetwork } from "@reown/appkit/networks";
import { http } from "viem";
import { appChain, appChainId, rpcUrl } from "@/config/chain";

const reownProjectId = process.env.NEXT_PUBLIC_REOWN_PROJECT_ID;

if (!reownProjectId) {
  throw new Error("NEXT_PUBLIC_REOWN_PROJECT_ID is not defined");
}

export const projectId: string = reownProjectId;

// Une seule chaîne : le wallet ne peut proposer que celle du site, et AppKit demande
// de basculer quand l'utilisateur est sur une autre.
export const networks: [AppKitNetwork, ...AppKitNetwork[]] = [appChain];

export const wagmiAdapter = new WagmiAdapter({
  ssr: true,
  projectId,
  networks,
  // Le RPC dédié, s'il est fourni ; sinon le RPC par défaut de la chaîne. Un RPC public limite
  // le nombre de requêtes par seconde (429 « rate limit exceeded ») : viem réessaie alors
  // jusqu'à 4 fois en doublant l'attente (1 s, 2 s, 4 s, 8 s), le temps que la limite retombe.
  transports: rpcUrl
    ? { [appChainId]: http(rpcUrl, { retryCount: 4, retryDelay: 1000 }) }
    : undefined,
});
