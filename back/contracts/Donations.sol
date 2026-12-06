// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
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

// Dons en SOC entre auteurs de Social. La commission est brûlée : l'USDC qui la garantissait devient
// de l'excédent dans SocialToken, le revenu de la trésorerie. Le reste va directement du donateur au
// destinataire : ce contrat ne détient jamais de SOC. `donated` permet à d'autres fonctionnalités de
// vérifier on-chain qui a donné quoi à qui.
contract Donations is Ownable {
  using SafeERC20 for SocialToken;

  // En points de base sur 10 000 : 500 = 5 %. Plafond pour qu'un don garde au moins la moitié de sa valeur.
  uint public constant MAX_DONATION_FEE_BPS = 5_000;
  uint public donationFeeBps = 500;

  SocialToken public immutable token;
  ISocial public immutable social;

  // donateur => destinataire => total donné, commission comprise.
  mapping(address => mapping(address => uint)) public donated;

  constructor(address tokenAddress, address socialAddress) Ownable(msg.sender) {
    token = SocialToken(tokenAddress);
    social = ISocial(socialAddress);
  }

  function setDonationFeeBps(uint feeBps) external onlyOwner {
    if (feeBps > MAX_DONATION_FEE_BPS) {
      revert DonationFeeTooHigh(feeBps, MAX_DONATION_FEE_BPS);
    }
    emit DonationFeeChanged(donationFeeBps, feeBps);
    donationFeeBps = feeBps;
  }

  function donate(address to, uint amount) external {
    _donate(to, amount);
  }

  // Même try/catch que SocialToken.buyWithPermit.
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

    // Les deux appels se partagent l'autorisation donnée à ce contrat : commission + reste = amount.
    token.burnFrom(msg.sender, fee);
    token.safeTransferFrom(msg.sender, to, amount - fee);
  }

  function _requireRegistered(address user) private view {
    (, bool exists, ) = social.authors(user);
    if (!exists) {
      revert NotRegistered(user);
    }
  }
}
