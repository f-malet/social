import { BaseError } from "viem";
import type { PublicClient } from "viem";
import { logsBlockRange } from "@/config/chain";

// Le fournisseur RPC a refusé une tranche trop grande : réessayer ne changerait rien, il faut
// réduire NEXT_PUBLIC_LOGS_BLOCK_RANGE (ou changer de fournisseur).
export class LogsRangeError extends Error {
  constructor(fromBlock: bigint, toBlock: bigint, cause: unknown) {
    const detail = cause instanceof BaseError ? cause.shortMessage : String(cause);
    super(
      `Le fournisseur RPC a refusé de lire les blocs ${fromBlock} à ${toBlock} ` +
        `(${toBlock - fromBlock + 1n} blocs). Réduis NEXT_PUBLIC_LOGS_BLOCK_RANGE ` +
        `(actuellement ${logsBlockRange}) ou change de fournisseur. Détail : ${detail}`,
    );
    this.name = "LogsRangeError";
  }
}

// Messages des fournisseurs qui refusent une plage, par exemple « eth_getLogs is limited to a
// 200 range » (sepolia.base.org), « ranges over 100 blocks are not supported » (dRPC) ou
// « query returned more than 10000 results ». Une limite de débit (« rate limit exceeded »)
// n'en fait pas partie : elle est passagère et doit être réessayée.
const RANGE_LIMIT_PATTERN = /\branges?\b|more than \d+ results|too many results/i;
const RATE_LIMIT_PATTERN = /rate limit|too many requests/i;

function isRangeLimitError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return RANGE_LIMIT_PATTERN.test(message) && !RATE_LIMIT_PATTERN.test(message);
}

// Lit des événements de fromBlock jusqu'au dernier bloc, par tranches de logsBlockRange,
// pour rester sous la limite du fournisseur RPC. Les tranches sont lues une par une, pour
// ne pas dépasser le débit autorisé. readRange reçoit les bornes de chaque tranche, ce qui
// garde les types exacts de getContractEvents à chaque appel.
export async function getLogsInRanges<T>(
  publicClient: PublicClient,
  fromBlock: bigint,
  readRange: (fromBlock: bigint, toBlock: bigint) => Promise<T[]>,
): Promise<T[]> {
  const latest = await publicClient.getBlockNumber();
  const logs: T[] = [];
  for (let start = fromBlock; start <= latest; start += logsBlockRange) {
    const lastOfRange = start + logsBlockRange - 1n;
    const end = lastOfRange < latest ? lastOfRange : latest;
    try {
      logs.push(...(await readRange(start, end)));
    } catch (error) {
      // Les autres erreurs (réseau, limite de débit) remontent telles quelles et sont réessayées.
      if (!isRangeLimitError(error)) {
        throw error;
      }
      const rangeError = new LogsRangeError(start, end, error);
      console.error(rangeError.message);
      throw rangeError;
    }
  }
  return logs;
}
