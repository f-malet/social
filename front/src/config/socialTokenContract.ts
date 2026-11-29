import { hardhat } from "@reown/appkit/networks";
import type { Address } from "viem";
import { socialTokenAbi } from "@/contracts/socialTokenAbi";

const contractAddress = process.env.NEXT_PUBLIC_SOC_ADDRESS;

if (!contractAddress) {
  throw new Error("NEXT_PUBLIC_SOC_ADDRESS is not defined");
}

export const socialTokenContract = {
  address: contractAddress as Address,
  abi: socialTokenAbi,
  chainId: hardhat.id,
} as const;
