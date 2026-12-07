import { appChainId } from "@/config/chain";
import { appDeployment } from "@/config/deployment";
import { followsAbi } from "@/contracts/followsAbi";

export const followsContract = {
  address: appDeployment.follows.address,
  abi: followsAbi,
  chainId: appChainId,
} as const;
