import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import DMModule from "./DM.js";

// Local chain only: deploys every contract in one command, MockUSDC included.
export default buildModule("LocalModule", (m) => {
  const { social, dm } = m.useModule(DMModule);

  // "after" only fixes the order, so the addresses are the same on every fresh node:
  // Social, DM, MockUSDC, SocialToken, Boosts, Donations.
  const usdc = m.contract("MockUSDC", [], { after: [dm] });

  // TokenModule and DonationsModule take the USDC address as a parameter, which cannot hold
  // a contract deployed in the same run: SocialToken, Boosts and Donations are declared here.
  const token = m.contract("SocialToken", [usdc]);
  const boosts = m.contract("Boosts", [token, social]);
  const donations = m.contract("Donations", [token, social], { after: [boosts] });

  return { social, dm, usdc, token, boosts, donations };
});
