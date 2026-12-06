import type { Address, PublicClient } from "viem";
import { socialContract } from "@/config/socialContract";

type Pending = {
  address: Address;
  resolve: (cid: string) => void;
  reject: (error: unknown) => void;
};

let queue: Pending[] = [];
let isScheduled = false;

// Chaque Avatar demande sa photo ; les demandes faites pendant un même rendu (un fil entier) sont
// regroupées en un seul appel Social.getAvatars au lieu d'une lecture par carte.
export function loadAvatarCid(publicClient: PublicClient, address: Address): Promise<string> {
  return new Promise((resolve, reject) => {
    queue.push({ address, resolve, reject });
    if (!isScheduled) {
      isScheduled = true;
      setTimeout(() => flush(publicClient), 0);
    }
  });
}

async function flush(publicClient: PublicClient) {
  const batch = queue;
  queue = [];
  isScheduled = false;
  const addresses = [...new Set(batch.map(({ address }) => address.toLowerCase()))] as Address[];

  try {
    const cids = await publicClient.readContract({
      ...socialContract,
      functionName: "getAvatars",
      args: [addresses],
    });
    const byAddress = new Map(addresses.map((address, index) => [address, cids[index]]));
    for (const { address, resolve } of batch) {
      resolve(byAddress.get(address.toLowerCase() as Address) ?? "");
    }
  } catch (error) {
    for (const { reject } of batch) {
      reject(error);
    }
  }
}
