import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import SocialModule from "./Social.js";

// SocialToken et Boosts. L'adresse de l'USDC est un paramètre : l'USDC de Circle sur
// Base Sepolia et Base (ignition/parameters/base-sepolia.json). En local, Local.ts
// déclare ces contrats lui-même, avec le MockUSDC qu'il déploie.
export default buildModule("TokenModule", (m) => {
  const { social } = m.useModule(SocialModule);
  const usdc = m.getParameter<string>("usdc");
  const token = m.contract("SocialToken", [usdc]);
  const boosts = m.contract("Boosts", [token, social]);

  return { token, boosts, social };
});
