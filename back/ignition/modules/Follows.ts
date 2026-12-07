import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import SocialModule from "./Social.js";

// Follows n'a besoin que de Social, pour vérifier que les comptes sont inscrits.
export default buildModule("FollowsModule", (m) => {
  const { social } = m.useModule(SocialModule);
  const follows = m.contract("Follows", [social]);

  return { follows, social };
});
