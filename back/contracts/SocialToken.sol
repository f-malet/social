// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Burnable.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/IERC20Permit.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/math/Math.sol";

error ZeroAddress();
error EmptyPurchase();
error EmptyRedemption();
error RedemptionTooSmall(uint socAmount);
error InsufficientSurplus(uint requested, uint available);

event Bought(address indexed buyer, uint usdcAmount, uint socAmount);
event Redeemed(address indexed holder, uint socAmount, uint usdcAmount);
event SurplusWithdrawn(address indexed to, uint amount);

// SOC, le token de Social : acheté et racheté en USDC à prix fixe.
// Chaque SOC en circulation est garanti par l'USDC que détient ce contrat (la réserve).
// Quand des SOC sont brûlés sans être rachetés, l'USDC qui les garantissait devient de l'excédent :
// le seul USDC que l'owner peut retirer.
contract SocialToken is ERC20, ERC20Burnable, ERC20Permit, Ownable {
  using SafeERC20 for IERC20;

  // Prix de 1 SOC en unités d'USDC (6 décimales) : 1 SOC = 0,001 USDC.
  // 10**18 en est un multiple, donc l'achat n'arrondit jamais. Public pour que le front puisse le lire.
  uint public constant SOC_PRICE = 1_000;

  IERC20 public immutable usdc;

  constructor(address usdcAddress) ERC20("Social", "SOC") ERC20Permit("Social") Ownable(msg.sender) {
    if (usdcAddress == address(0)) {
      revert ZeroAddress();
    }
    usdc = IERC20(usdcAddress);
  }

  function buy(uint usdcAmount) external {
    _buy(usdcAmount);
  }

  // Une seule transaction au lieu de approve + buy. Le permit est dans un try/catch : si quelqu'un
  // a déjà utilisé la même signature (front-running), l'autorisation est en place et l'achat
  // continue ; s'il n'y a aucune autorisation, safeTransferFrom revert.
  function buyWithPermit(uint usdcAmount, uint deadline, uint8 v, bytes32 r, bytes32 s) external {
    try IERC20Permit(address(usdc)).permit(msg.sender, address(this), usdcAmount, deadline, v, r, s) {} catch {}
    _buy(usdcAmount);
  }

  // Arrondi vers le bas : la poussière d'une unité d'USDC incomplète reste dans le contrat.
  function redeem(uint socAmount) external {
    if (socAmount == 0) {
      revert EmptyRedemption();
    }
    uint usdcAmount = (socAmount * SOC_PRICE) / 1e18;
    if (usdcAmount == 0) {
      revert RedemptionTooSmall(socAmount);
    }
    _burn(msg.sender, socAmount);
    emit Redeemed(msg.sender, socAmount, usdcAmount);
    usdc.safeTransfer(msg.sender, usdcAmount);
  }

  // L'owner choisit le destinataire à chaque retrait ; la réserve n'est jamais accessible.
  function withdrawSurplus(address to, uint amount) external onlyOwner {
    if (to == address(0)) {
      revert ZeroAddress();
    }
    uint available = surplus();
    if (amount > available) {
      revert InsufficientSurplus(amount, available);
    }
    emit SurplusWithdrawn(to, amount);
    usdc.safeTransfer(to, amount);
  }

  // USDC dû aux détenteurs de SOC, arrondi vers le haut pour que la réserve ne soit jamais insuffisante.
  function reserve() public view returns (uint) {
    return Math.mulDiv(totalSupply(), SOC_PRICE, 1e18, Math.Rounding.Ceil);
  }

  // USDC détenu au-delà de la réserve : SOC brûlés, poussière des rachats, USDC envoyé directement.
  function surplus() public view returns (uint) {
    uint balance = usdc.balanceOf(address(this));
    uint owed = reserve();
    return balance > owed ? balance - owed : 0;
  }

  function _buy(uint usdcAmount) private {
    if (usdcAmount == 0) {
      revert EmptyPurchase();
    }
    uint socAmount = (usdcAmount * 1e18) / SOC_PRICE;
    _mint(msg.sender, socAmount);
    emit Bought(msg.sender, usdcAmount, socAmount);
    usdc.safeTransferFrom(msg.sender, address(this), usdcAmount);
  }
}
