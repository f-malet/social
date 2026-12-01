// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";

// Remplace l'USDC de Circle pour les tests et la chaîne locale : 6 décimales et permit EIP-2612.
// N'importe qui peut en créer : ne jamais le déployer sur un vrai réseau.
contract MockUSDC is ERC20, ERC20Permit {
  constructor() ERC20("Mock USDC", "USDC") ERC20Permit("Mock USDC") {}

  function mint(address to, uint amount) external {
    _mint(to, amount);
  }

  function decimals() public pure override returns (uint8) {
    return 6;
  }
}
