import { BaseError } from "viem";
import { isLocalChain } from "@/config/chain";
import { LogsRangeError } from "@/lib/getLogsInRanges";

// Message affiché quand une lecture de la blockchain échoue : il dit quoi vérifier.
export function getReadErrorMessage(error: Error | null): string {
  if (error instanceof LogsRangeError) {
    return error.message;
  }
  const detail = error instanceof BaseError ? error.shortMessage : (error?.message ?? "");
  if (/rate limit|too many requests/i.test(error?.message ?? "")) {
    return "Le fournisseur RPC limite le nombre de requêtes : réessaie dans un instant.";
  }
  if (isLocalChain) {
    return `Impossible de lire la blockchain. Le nœud local est-il démarré ? ${detail}`;
  }
  return `Le fournisseur RPC ne répond pas (vérifie NEXT_PUBLIC_RPC_URL). ${detail}`;
}
