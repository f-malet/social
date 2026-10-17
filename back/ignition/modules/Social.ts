import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("SocialModule", (m) => {
  const social = m.contract("Social");

  return { social };
});
