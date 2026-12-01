// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;
import "@openzeppelin/contracts/utils/math/Math.sol";
import "./SocialToken.sol";

error NotRegistered(address user);
error EmptyDonation();
error CannotDonateToSelf();

event Donation(address indexed from, address indexed to, uint amount, uint fee, uint timestamp);

interface ISocial {
  function authors(address user) external view returns (string memory pseudo, bool exists, uint nbPosts);
}

// Dons en SOC entre auteurs de Social. 5 % de chaque don sont brûlés : l'USDC qui les
// garantissait devient de l'excédent dans SocialToken, le revenu de la trésorerie. Le reste va
// directement du donateur au destinataire : ce contrat ne détient jamais de SOC. Chaque don est
// enregistré dans `donated` pour que d'autres fonctionnalités puissent vérifier on-chain qui a donné quoi à qui.
contract Donations {
  // 500 points de base sur 10 000 = 5 %.
  uint public constant DONATION_FEE_BPS = 500;

  SocialToken public immutable token;
  ISocial public immutable social;

  // donateur => destinataire => total donné, commission comprise, en unités de SOC.
  mapping(address => mapping(address => uint)) public donated;

  constructor(address tokenAddress, address socialAddress) {
    token = SocialToken(tokenAddress);
    social = ISocial(socialAddress);
  }

  // Nécessite un approve(Donations, amount) préalable sur SocialToken.
  function donate(address to, uint amount) external {
    _donate(to, amount);
  }

  // Une seule transaction au lieu de approve + donate. Même try/catch que Boosts.boostWithPermit :
  // si quelqu'un a déjà utilisé la signature (front-running), l'autorisation est en place et le don continue.
  function donateWithPermit(address to, uint amount, uint deadline, uint8 v, bytes32 r, bytes32 s) external {
    try token.permit(msg.sender, address(this), amount, deadline, v, r, s) {} catch {}
    _donate(to, amount);
  }

  function _donate(address to, uint amount) private {
    if (amount == 0) {
      revert EmptyDonation();
    }
    if (to == msg.sender) {
      revert CannotDonateToSelf();
    }
    _requireRegistered(msg.sender);
    _requireRegistered(to);

    // Arrondi vers le haut, en faveur de la trésorerie.
    uint fee = Math.mulDiv(amount, DONATION_FEE_BPS, 10_000, Math.Rounding.Ceil);
    donated[msg.sender][to] += amount;
    emit Donation(msg.sender, to, amount, fee, block.timestamp);

    // Les deux consomment l'autorisation donnée à ce contrat : commission + reste = amount. Chacun annule
    // tout le don si l'autorisation ou le solde du donateur est insuffisant.
    token.burnFrom(msg.sender, fee);
    token.transferFrom(msg.sender, to, amount - fee);
  }

  function _requireRegistered(address user) private view {
    (, bool exists, ) = social.authors(user);
    if (!exists) {
      revert NotRegistered(user);
    }
  }
}
