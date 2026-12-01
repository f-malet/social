import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import TokenModule from "./Token.js";

// Donations déplace des SOC, il vient donc après SocialToken. TokenModule fournit aussi Social.
export default buildModule("DonationsModule", (m) => {
  const { token, social } = m.useModule(TokenModule);
  const donations = m.contract("Donations", [token, social]);

  return { donations, social, token };
});
