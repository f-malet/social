import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import DMModule from "./DM.js";

// Chaîne locale uniquement : déploie tous les contrats en une commande, MockUSDC compris.
export default buildModule("LocalModule", (m) => {
  const { social, dm } = m.useModule(DMModule);

  // "after" ne fait que fixer l'ordre, pour que les adresses soient les mêmes sur chaque nœud neuf :
  // Social, DM, MockUSDC, SocialToken, Boosts, Donations, Follows.
  const usdc = m.contract("MockUSDC", [], { after: [dm] });

  // TokenModule et DonationsModule reçoivent l'adresse de l'USDC en paramètre, qui ne peut pas contenir
  // un contrat déployé dans la même exécution : SocialToken, Boosts et Donations sont déclarés ici.
  const token = m.contract("SocialToken", [usdc]);
  const boosts = m.contract("Boosts", [token, social]);
  const donations = m.contract("Donations", [token, social], { after: [boosts] });
  const follows = m.contract("Follows", [social], { after: [donations] });

  return { social, dm, usdc, token, boosts, donations, follows };
});
