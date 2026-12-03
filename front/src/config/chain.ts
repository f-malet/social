import { baseSepolia, hardhat } from "@reown/appkit/networks";
import type { AppKitNetwork } from "@reown/appkit/networks";

// Les chaînes que le front sait viser. Base (8453) s'ajoutera ici pour la prod.
const SUPPORTED_CHAINS: Record<number, AppKitNetwork> = {
  [hardhat.id]: hardhat,
  [baseSepolia.id]: baseSepolia,
};

// Next.js n'inline une variable NEXT_PUBLIC_ dans le code du navigateur que si elle est
// écrite en toutes lettres : chaque variable de chaîne est donc lue ici, une seule fois.
// Sans NEXT_PUBLIC_CHAIN_ID, le front vise la chaîne locale Hardhat.
const chainId = Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? hardhat.id);
const chain = SUPPORTED_CHAINS[chainId];

if (!chain) {
  throw new Error(`NEXT_PUBLIC_CHAIN_ID=${chainId} is not a supported chain`);
}

export const appChain = chain;
// L'id d'une chaîne Reown est typé string | number ; wagmi attend un nombre.
export const appChainId: number = chainId;
export const isLocalChain = appChainId === hardhat.id;
// RPC dédié (Tenderly sur Base Sepolia), facultatif : sans lui, wagmi passe par le RPC par
// défaut de la chaîne.
export const rpcUrl = process.env.NEXT_PUBLIC_RPC_URL || undefined;
// Adresse du site annoncée aux wallets par Reown (doit correspondre au domaine réel).
export const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

// Plage de blocs maximale par lecture d'événements (eth_getLogs), selon le fournisseur RPC.
// En local, aucune limite ; ailleurs, 50 000 par défaut (accepté par Tenderly et PublicNode).
export const logsBlockRange = BigInt(
  process.env.NEXT_PUBLIC_LOGS_BLOCK_RANGE || (isLocalChain ? "1000000000" : "50000"),
);

if (logsBlockRange < 1n) {
  throw new Error("NEXT_PUBLIC_LOGS_BLOCK_RANGE must be at least 1");
}

// Intervalle de relecture des données affichées (fil, profils, boosts, dons, messages).
// Après une transaction, les données concernées sont relues dès sa confirmation, sans attendre.
export const REFRESH_INTERVAL_MS = 60_000;
