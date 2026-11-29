import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import DMModule from "./DM.js";
import DonationsModule from "./Donations.js";

// Local chain only: deploys every contract in one command, MockUSDC included.
// Social is deployed once even though DM and Donations both use it: Ignition
// shares a module used several times.
export default buildModule("LocalModule", (m) => {
  const { social, dm } = m.useModule(DMModule);
  const { donations } = m.useModule(DonationsModule);

  // "after" only fixes the order, so the addresses stay those of the step-by-step deployment
  // (Social, DM, Donations, MockUSDC, SocialToken, Boosts), already in the front's .env.
  const usdc = m.contract("MockUSDC", [], { after: [dm, donations] });

  // TokenModule takes the USDC address as a parameter, which cannot hold a contract
  // deployed in the same run: SocialToken and Boosts are declared here instead.
  const token = m.contract("SocialToken", [usdc]);
  const boosts = m.contract("Boosts", [token, social]);

  return { social, dm, donations, usdc, token, boosts };
});
