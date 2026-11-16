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

// SOC, the Social token: bought and redeemed in USDC at a fixed price.
// Every SOC in circulation is backed by the USDC held by this contract (the reserve).
// When SOC are burned without being redeemed, the USDC backing them becomes surplus:
// the only USDC the owner can withdraw.
contract SocialToken is ERC20, ERC20Burnable, ERC20Permit, Ownable {
  using SafeERC20 for IERC20;

  // Price of 1 SOC in USDC units (6 decimals): 1 SOC = 0.001 USDC.
  // 10**18 is a multiple of it, so buying never rounds. Public so the front can read it.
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

  // One transaction instead of approve + buy. The permit is in a try/catch: if someone
  // front-ran it with the same signature, the allowance is already set and the purchase
  // goes on; if there is no allowance at all, safeTransferFrom reverts.
  function buyWithPermit(uint usdcAmount, uint deadline, uint8 v, bytes32 r, bytes32 s) external {
    try IERC20Permit(address(usdc)).permit(msg.sender, address(this), usdcAmount, deadline, v, r, s) {} catch {}
    _buy(usdcAmount);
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

  // The owner chooses the recipient on each withdrawal; the reserve is never reachable.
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

  // USDC owed to the SOC holders, rounded up so the reserve is never short.
  function reserve() public view returns (uint) {
    return Math.mulDiv(totalSupply(), SOC_PRICE, 1e18, Math.Rounding.Ceil);
  }

  // USDC held beyond the reserve: burned SOC, redemption dust, USDC sent directly.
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
