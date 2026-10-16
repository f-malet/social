import { hardhat } from "@reown/appkit/networks";
import type { Address } from "viem";
import { tweetchainAbi } from "@/contracts/tweetchainAbi";

const contractAddress = process.env.NEXT_PUBLIC_TWEETCHAIN_ADDRESS;

if (!contractAddress) {
  throw new Error("NEXT_PUBLIC_TWEETCHAIN_ADDRESS is not defined");
}

export const tweetchainContract = {
  address: contractAddress as Address,
  abi: tweetchainAbi,
  chainId: hardhat.id,
} as const;

export const deployBlock = BigInt(
  process.env.NEXT_PUBLIC_TWEETCHAIN_DEPLOY_BLOCK ?? "0",
);
