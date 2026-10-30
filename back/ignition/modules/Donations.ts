import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import SocialModule from "./Social.js";

export default buildModule("DonationsModule", (m) => {
  const { social } = m.useModule(SocialModule);
  const donations = m.contract("Donations", [social]);

  return { donations, social };
});
