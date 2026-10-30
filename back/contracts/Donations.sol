// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;

error NotRegistered(address user);
error EmptyDonation();
error CannotDonateToSelf();
error DonationTransferFailed(address to, uint amount);

event Donation(address indexed from, address indexed to, uint amount, uint timestamp);

interface ISocial {
  function authors(address user) external view returns (string memory pseudo, bool exists, uint nbPosts);
}

// ETH donations between Social authors. The ETH goes straight to the recipient
// (the contract never holds funds), but every donation is recorded in `donated`
// so that other features can check on-chain who gave what to whom.
contract Donations {
  ISocial public immutable social;

  // donor => recipient => total donated, in wei.
  mapping(address => mapping(address => uint)) public donated;

  constructor(address socialAddress) {
    social = ISocial(socialAddress);
  }

  // Checks-effects-interactions: the record is written before the ETH is sent.
  // If the recipient refuses the ETH, the whole donation reverts, record included.
  function donate(address to) external payable {
    if (msg.value == 0) {
      revert EmptyDonation();
    }
    if (to == msg.sender) {
      revert CannotDonateToSelf();
    }
    _requireRegistered(msg.sender);
    _requireRegistered(to);

    donated[msg.sender][to] += msg.value;
    emit Donation(msg.sender, to, msg.value, block.timestamp);

    (bool sent, ) = to.call{value: msg.value}("");
    if (!sent) {
      revert DonationTransferFailed(to, msg.value);
    }
  }

  function _requireRegistered(address user) private view {
    (, bool exists, ) = social.authors(user);
    if (!exists) {
      revert NotRegistered(user);
    }
  }
}
