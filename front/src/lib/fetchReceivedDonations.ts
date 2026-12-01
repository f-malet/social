import type { Address, PublicClient } from "viem";
import { donationsContract, donationsDeployBlock } from "@/config/donationsContract";

export type ReceivedDonations = {
  count: number;
  total: bigint;
};

// `to` is indexed in Donation, so the node filters the logs. The total is what the
// recipient really received: each amount minus its 5 % fee, burned on the way.
export async function fetchReceivedDonations(
  publicClient: PublicClient,
  recipient: Address,
): Promise<ReceivedDonations> {
  const logs = await publicClient.getContractEvents({
    ...donationsContract,
    eventName: "Donation",
    args: { to: recipient },
    fromBlock: donationsDeployBlock,
  });

  return {
    count: logs.length,
    total: logs.reduce((sum, log) => sum + (log.args.amount ?? 0n) - (log.args.fee ?? 0n), 0n),
  };
}
