import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("TweetchainModule", (m) => {
  const tweetchain = m.contract("Tweetchain");

  return { tweetchain };
});
