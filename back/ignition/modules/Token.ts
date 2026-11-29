import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import SocialModule from "./Social.js";

// SocialToken and Boosts. The USDC address is a parameter: the MockUSDC locally
// (ignition/parameters/local.json), Circle's USDC on Base Sepolia and Base.
export default buildModule("TokenModule", (m) => {
  const { social } = m.useModule(SocialModule);
  const usdc = m.getParameter<string>("usdc");
  const token = m.contract("SocialToken", [usdc]);
  const boosts = m.contract("Boosts", [token, social]);

  return { token, boosts, social };
});
