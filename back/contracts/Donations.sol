// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/math/Math.sol";
import "./SocialToken.sol";

error NotRegistered(address user);
error EmptyDonation();
error CannotDonateToSelf();
error DonationFeeTooHigh(uint feeBps, uint maxBps);

event Donation(address indexed from, address indexed to, uint amount, uint fee, uint timestamp);
event DonationFeeChanged(uint oldFeeBps, uint newFeeBps);

interface ISocial {
  function authors(address user) external view returns (string memory pseudo, bool exists, uint nbPosts);
}

// Dons en SOC entre auteurs de Social. Une commission (5 % au déploiement, réglable par l'owner
// jusqu'à 50 %) est brûlée sur chaque don : l'USDC qui les
// garantissait devient de l'excédent dans SocialToken, le revenu de la trésorerie. Le reste va
// directement du donateur au destinataire : ce contrat ne détient jamais de SOC. Chaque don est
// enregistré dans `donated` pour que d'autres fonctionnalités puissent vérifier on-chain qui a donné quoi à qui.
contract Donations is Ownable {
  // En points de base sur 10 000 : 500 = 5 %. Plafond pour qu'un don garde au moins la moitié de sa valeur.
  uint public constant MAX_DONATION_FEE_BPS = 5_000;
  uint public donationFeeBps = 500;

  SocialToken public immutable token;
  ISocial public immutable social;

  // donateur => destinataire => total donné, commission comprise, en unités de SOC.
  mapping(address => mapping(address => uint)) public donated;

  constructor(address tokenAddress, address socialAddress) Ownable(msg.sender) {
    token = SocialToken(tokenAddress);
    social = ISocial(socialAddress);
  }

  // Ne touche que les dons suivants : la commission de chaque don passé reste dans son événement Donation.
  function setDonationFeeBps(uint feeBps) external onlyOwner {
    if (feeBps > MAX_DONATION_FEE_BPS) {
      revert DonationFeeTooHigh(feeBps, MAX_DONATION_FEE_BPS);
    }
    emit DonationFeeChanged(donationFeeBps, feeBps);
    donationFeeBps = feeBps;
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
    uint fee = Math.mulDiv(amount, donationFeeBps, 10_000, Math.Rounding.Ceil);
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
