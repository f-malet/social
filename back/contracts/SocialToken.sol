// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Burnable.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

error ZeroAddress();
error EmptyPurchase();
error EmptyRedemption();
error RedemptionTooSmall(uint socAmount);

event Bought(address indexed buyer, uint usdcAmount, uint socAmount);
event Redeemed(address indexed holder, uint socAmount, uint usdcAmount);

// SOC, the Social token: bought and redeemed in USDC at a fixed price.
// Every SOC in circulation is backed by the USDC held by this contract.
contract SocialToken is ERC20, ERC20Burnable, ERC20Permit {
  using SafeERC20 for IERC20;

  // Price of 1 SOC in USDC units (6 decimals): 1 SOC = 0.001 USDC.
  // 10**18 is a multiple of it, so buying never rounds. Public so the front can read it.
  uint public constant SOC_PRICE = 1_000;

  IERC20 public immutable usdc;

  constructor(address usdcAddress) ERC20("Social", "SOC") ERC20Permit("Social") {
    if (usdcAddress == address(0)) {
      revert ZeroAddress();
    }
    usdc = IERC20(usdcAddress);
  }

  function buy(uint usdcAmount) external {
    if (usdcAmount == 0) {
      revert EmptyPurchase();
    }
    uint socAmount = (usdcAmount * 1e18) / SOC_PRICE;
    _mint(msg.sender, socAmount);
    emit Bought(msg.sender, usdcAmount, socAmount);
    usdc.safeTransferFrom(msg.sender, address(this), usdcAmount);
  }

  // Rounded down: the dust of a partial USDC unit stays in the contract.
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
}
