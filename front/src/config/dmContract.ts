import { hardhat } from "@reown/appkit/networks";
import type { Address } from "viem";
import { dmAbi } from "@/contracts/dmAbi";

const contractAddress = process.env.NEXT_PUBLIC_DM_ADDRESS;

if (!contractAddress) {
  throw new Error("NEXT_PUBLIC_DM_ADDRESS is not defined");
}

export const dmContract = {
  address: contractAddress as Address,
  abi: dmAbi,
  chainId: hardhat.id,
} as const;

export const dmDeployBlock = BigInt(
  process.env.NEXT_PUBLIC_DM_DEPLOY_BLOCK ?? "0",
);
