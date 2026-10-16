import { WagmiAdapter } from "@reown/appkit-adapter-wagmi";
import { hardhat, sepolia } from "@reown/appkit/networks";
import type { AppKitNetwork } from "@reown/appkit/networks";

const reownProjectId = process.env.NEXT_PUBLIC_REOWN_PROJECT_ID;

if (!reownProjectId) {
  throw new Error("NEXT_PUBLIC_REOWN_PROJECT_ID is not defined");
}

export const projectId: string = reownProjectId;

export const networks: [AppKitNetwork, ...AppKitNetwork[]] = [hardhat, sepolia];

export const wagmiAdapter = new WagmiAdapter({
  ssr: true,
  projectId,
  networks,
});
