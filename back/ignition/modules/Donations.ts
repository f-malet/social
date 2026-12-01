import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import TokenModule from "./Token.js";

// Donations moves SOC, so it comes after SocialToken. TokenModule also provides Social.
export default buildModule("DonationsModule", (m) => {
  const { token, social } = m.useModule(TokenModule);
  const donations = m.contract("Donations", [token, social]);

  return { donations, social, token };
});
