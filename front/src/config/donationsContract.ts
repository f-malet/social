import { hardhat } from "@reown/appkit/networks";
import type { Address } from "viem";
import { donationsAbi } from "@/contracts/donationsAbi";

const contractAddress = process.env.NEXT_PUBLIC_DONATIONS_ADDRESS;

if (!contractAddress) {
  throw new Error("NEXT_PUBLIC_DONATIONS_ADDRESS is not defined");
}

export const donationsContract = {
  address: contractAddress as Address,
  abi: donationsAbi,
  chainId: hardhat.id,
} as const;

export const donationsDeployBlock = BigInt(
  process.env.NEXT_PUBLIC_DONATIONS_DEPLOY_BLOCK ?? "0",
);
