import type { Address, PublicClient } from "viem";
import { socialDeployBlock, socialContract } from "@/config/socialContract";

export async function fetchMyReposts(
  publicClient: PublicClient,
  reposter: Address,
): Promise<Set<bigint>> {
  const logs = await publicClient.getContractEvents({
    ...socialContract,
    eventName: "PostReposted",
    args: { reposter },
    fromBlock: socialDeployBlock,
  });

  const ids = new Set<bigint>();
  for (const log of logs) {
    if (log.args.id !== undefined) {
      ids.add(log.args.id);
    }
  }
  return ids;
}
