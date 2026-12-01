import { appChainId } from "@/config/chain";
import { appDeployment } from "@/config/deployment";
import { socialTokenAbi } from "@/contracts/socialTokenAbi";

export const socialTokenContract = {
  address: appDeployment.socialToken.address,
  abi: socialTokenAbi,
  chainId: appChainId,
} as const;
