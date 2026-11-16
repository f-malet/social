// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";

// Test and local helper standing in for Circle's USDC: 6 decimals and EIP-2612 permit.
// Anyone can mint: never deploy it on a real network.
contract MockUSDC is ERC20, ERC20Permit {
  constructor() ERC20("Mock USDC", "USDC") ERC20Permit("Mock USDC") {}

  function mint(address to, uint amount) external {
    _mint(to, amount);
  }

  function decimals() public pure override returns (uint8) {
    return 6;
  }
}
