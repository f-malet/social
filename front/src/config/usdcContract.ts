import { appChainId } from "@/config/chain";
import type { Address } from "viem";
import { usdcAbi } from "@/contracts/usdcAbi";

const contractAddress = process.env.NEXT_PUBLIC_USDC_ADDRESS;

if (!contractAddress) {
  throw new Error("NEXT_PUBLIC_USDC_ADDRESS is not defined");
}

export const usdcContract = {
  address: contractAddress as Address,
  abi: usdcAbi,
  chainId: appChainId,
} as const;
