// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;

interface ISocialRegister {
  function register(string calldata pseudo) external;
}

// Test helper: a registered author whose address refuses ETH (no receive or fallback).
contract RejectingReceiver {
  constructor(address socialAddress, string memory pseudo) {
    ISocialRegister(socialAddress).register(pseudo);
  }
}
