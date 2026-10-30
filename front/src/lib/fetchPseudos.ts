import type { Address, PublicClient } from "viem";
import { socialContract } from "@/config/socialContract";

export async function fetchPseudos(
  publicClient: PublicClient,
  addresses: Address[],
): Promise<Map<Address, string>> {
  const uniqueAddresses = [...new Set(addresses)];
  const entries = await Promise.all(
    uniqueAddresses.map(async (address): Promise<[Address, string]> => {
      const [pseudo] = await publicClient.readContract({
        ...socialContract,
        functionName: "authors",
        args: [address],
      });
      return [address, pseudo];
    }),
  );
  return new Map(entries);
}
