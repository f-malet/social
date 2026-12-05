import type { Address, PublicClient } from "viem";
import { socialDeployBlock, socialContract } from "@/config/socialContract";
import { fetchPseudos } from "@/lib/fetchPseudos";
import { getLogsInRanges } from "@/lib/getLogsInRanges";

export type Admin = {
  address: Address;
  pseudo: string;
  isOwner: boolean;
};

// Le contrat ne liste pas ses admins : les candidats sont l'owner (admin dès le déploiement, sans
// événement) et toutes les adresses déjà promues (AdminPromoted). isAdmin dit lesquels le sont encore.
export async function fetchAdmins(publicClient: PublicClient): Promise<Admin[]> {
  const [owner, promotedLogs] = await Promise.all([
    publicClient.readContract({ ...socialContract, functionName: "owner" }),
    getLogsInRanges(publicClient, socialDeployBlock, (fromBlock, toBlock) =>
      publicClient.getContractEvents({
        ...socialContract,
        eventName: "AdminPromoted",
        fromBlock,
        toBlock,
      }),
    ),
  ]);

  const candidates = [
    ...new Set<Address>([owner, ...promotedLogs.map((log) => log.args.admin as Address)]),
  ];
  const [flags, pseudoByAddress] = await Promise.all([
    Promise.all(
      candidates.map((address) =>
        publicClient.readContract({ ...socialContract, functionName: "isAdmin", args: [address] }),
      ),
    ),
    fetchPseudos(publicClient, candidates),
  ]);

  return candidates
    .filter((_, index) => flags[index])
    .map((address) => ({
      address,
      pseudo: pseudoByAddress.get(address) ?? "",
      isOwner: address === owner,
    }));
}
