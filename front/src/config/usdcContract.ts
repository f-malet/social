import { appChainId } from "@/config/chain";
import { appDeployment } from "@/config/deployment";
import { usdcAbi } from "@/contracts/usdcAbi";

export const usdcContract = {
  address: appDeployment.usdc.address,
  abi: usdcAbi,
  chainId: appChainId,
} as const;
