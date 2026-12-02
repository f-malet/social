import type { Address, PublicClient } from "viem";
import { donationsContract, donationsDeployBlock } from "@/config/donationsContract";
import { getLogsInRanges } from "@/lib/getLogsInRanges";

export type ReceivedDonations = {
  count: number;
  total: bigint;
};

// `to` est indexé dans Donation, donc le nœud filtre les logs. Le total est ce que le
// destinataire a vraiment reçu : chaque montant moins sa commission de 5 %, brûlée au passage.
export async function fetchReceivedDonations(
  publicClient: PublicClient,
  recipient: Address,
): Promise<ReceivedDonations> {
  const logs = await getLogsInRanges(publicClient, donationsDeployBlock, (fromBlock, toBlock) =>
    publicClient.getContractEvents({
      ...donationsContract,
      eventName: "Donation",
      args: { to: recipient },
      fromBlock,
      toBlock,
    }),
  );

  return {
    count: logs.length,
    total: logs.reduce((sum, log) => sum + (log.args.amount ?? 0n) - (log.args.fee ?? 0n), 0n),
  };
}
