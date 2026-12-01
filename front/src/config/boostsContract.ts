import { appChainId } from "@/config/chain";
import { appDeployment } from "@/config/deployment";
import { boostsAbi } from "@/contracts/boostsAbi";

export const boostsContract = {
  address: appDeployment.boosts.address,
  abi: boostsAbi,
  chainId: appChainId,
} as const;
