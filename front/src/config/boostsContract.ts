import { hardhat } from "@reown/appkit/networks";
import type { Address } from "viem";
import { boostsAbi } from "@/contracts/boostsAbi";

const contractAddress = process.env.NEXT_PUBLIC_BOOSTS_ADDRESS;

if (!contractAddress) {
  throw new Error("NEXT_PUBLIC_BOOSTS_ADDRESS is not defined");
}

export const boostsContract = {
  address: contractAddress as Address,
  abi: boostsAbi,
  chainId: hardhat.id,
} as const;
