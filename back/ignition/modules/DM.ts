import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import TweetchainModule from "./Tweetchain.js";

export default buildModule("DMModule", (m) => {
  const { tweetchain } = m.useModule(TweetchainModule);
  const dm = m.contract("DM", [tweetchain]);

  return { dm, tweetchain };
});
