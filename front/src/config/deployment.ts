import type { Address } from "viem";
import { appChainId } from "@/config/chain";
import { deployments } from "@/config/deployments";

type DeployedContract = { address: Address; block: number };

type Deployment = {
  social: DeployedContract;
  dm: DeployedContract;
  usdc: DeployedContract;
  socialToken: DeployedContract;
  boosts: DeployedContract;
  donations: DeployedContract;
  follows: DeployedContract;
};

// Le déploiement de la chaîne visée, tiré du fichier généré par npm run sync-deployments.
const deployment = (deployments as Record<number, Deployment | undefined>)[appChainId];

if (!deployment) {
  throw new Error(`No deployment for chain ${appChainId}: run npm run sync-deployments`);
}

export const appDeployment: Deployment = deployment;
