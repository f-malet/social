import { hardhat } from "@reown/appkit/networks";
import type { Address } from "viem";
import { socialAbi } from "@/contracts/socialAbi";

const contractAddress = process.env.NEXT_PUBLIC_SOCIAL_ADDRESS;

if (!contractAddress) {
  throw new Error("NEXT_PUBLIC_SOCIAL_ADDRESS is not defined");
}

export const socialContract = {
  address: contractAddress as Address,
  abi: socialAbi,
  chainId: hardhat.id,
} as const;

export const socialDeployBlock = BigInt(
  process.env.NEXT_PUBLIC_SOCIAL_DEPLOY_BLOCK ?? "0",
);
