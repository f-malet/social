import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

// Local chain only: USDC does not exist on a fresh Hardhat node. Never deploy it on a real network.
export default buildModule("MockUSDCModule", (m) => {
  const usdc = m.contract("MockUSDC");

  return { usdc };
});
