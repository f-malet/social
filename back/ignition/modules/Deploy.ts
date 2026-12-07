import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import DMModule from "./DM.js";
import DonationsModule from "./Donations.js";
import FollowsModule from "./Follows.js";
import TokenModule from "./Token.js";

// Vrais réseaux (Base Sepolia, Base) : déploie tous les contrats en une commande.
// Le même module sert pour les deux ; seul le fichier de paramètres change, avec
// l'adresse de l'USDC de Circle sur ce réseau (TokenModule.usdc).
export default buildModule("DeployModule", (m) => {
  const { social, dm } = m.useModule(DMModule);
  const { donations } = m.useModule(DonationsModule);
  const { token, boosts } = m.useModule(TokenModule);
  const { follows } = m.useModule(FollowsModule);

  return { social, dm, donations, token, boosts, follows };
});
