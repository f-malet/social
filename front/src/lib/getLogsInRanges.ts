import { BaseError } from "viem";
import type { PublicClient } from "viem";
import { logsBlockRange } from "@/config/chain";

// Le fournisseur RPC a refusé une tranche : réessayer ne changerait rien, il faut réduire
// NEXT_PUBLIC_LOGS_BLOCK_RANGE (ou changer de fournisseur).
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
      const rangeError = new LogsRangeError(start, end, error);
      console.error(rangeError.message);
      throw rangeError;
    }
  }
  return logs;
}
