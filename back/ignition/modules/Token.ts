import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import SocialModule from "./Social.js";

// SocialToken et Boosts. L'adresse de l'USDC est un paramètre : le MockUSDC en local
// (ignition/parameters/local.json), l'USDC de Circle sur Base Sepolia et Base.
export default buildModule("TokenModule", (m) => {
  const { social } = m.useModule(SocialModule);
  const usdc = m.getParameter<string>("usdc");
  const token = m.contract("SocialToken", [usdc]);
  const boosts = m.contract("Boosts", [token, social]);

  return { token, boosts, social };
});
