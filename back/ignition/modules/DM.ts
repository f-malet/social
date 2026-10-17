import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import SocialModule from "./Social.js";

export default buildModule("DMModule", (m) => {
  const { social } = m.useModule(SocialModule);
  const dm = m.contract("DM", [social]);

  return { dm, social };
});
