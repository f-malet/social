import { appChainId } from "@/config/chain";
import { appDeployment } from "@/config/deployment";
import { dmAbi } from "@/contracts/dmAbi";

export const dmContract = {
  address: appDeployment.dm.address,
  abi: dmAbi,
  chainId: appChainId,
} as const;

// Point de départ de la lecture des événements.
export const dmDeployBlock = BigInt(appDeployment.dm.block);
