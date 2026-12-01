import { appChainId } from "@/config/chain";
import { appDeployment } from "@/config/deployment";
import { donationsAbi } from "@/contracts/donationsAbi";

export const donationsContract = {
  address: appDeployment.donations.address,
  abi: donationsAbi,
  chainId: appChainId,
} as const;

// Point de départ de la lecture des événements.
export const donationsDeployBlock = BigInt(appDeployment.donations.block);
