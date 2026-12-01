import { appChainId } from "@/config/chain";
import { appDeployment } from "@/config/deployment";
import { socialAbi } from "@/contracts/socialAbi";

export const socialContract = {
  address: appDeployment.social.address,
  abi: socialAbi,
  chainId: appChainId,
} as const;

// Point de départ de la lecture des événements.
export const socialDeployBlock = BigInt(appDeployment.social.block);
