import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

// Chaîne locale uniquement : l'USDC n'existe pas sur un nœud Hardhat neuf. Ne jamais le déployer sur un vrai réseau.
export default buildModule("MockUSDCModule", (m) => {
  const usdc = m.contract("MockUSDC");

  return { usdc };
});
