import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import DMModule from "./DM.js";
import DonationsModule from "./Donations.js";
import TokenModule from "./Token.js";

// Real networks (Base Sepolia, Base): deploys every contract in one command.
// The same module serves both; only the parameters file changes, with the
// address of Circle's USDC on that network (TokenModule.usdc).
export default buildModule("DeployModule", (m) => {
  const { social, dm } = m.useModule(DMModule);
  const { donations } = m.useModule(DonationsModule);
  const { token, boosts } = m.useModule(TokenModule);

  return { social, dm, donations, token, boosts };
});
