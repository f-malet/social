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

// SOC donations between Social authors. 5 % of each donation is burned: the USDC backing
// it becomes surplus in SocialToken, the treasury's revenue. The rest goes straight from the
// donor to the recipient: this contract never holds SOC. Every donation is recorded in
// `donated` so that other features can check on-chain who gave what to whom.
contract Donations {
  // 500 basis points out of 10,000 = 5 %.
  uint public constant DONATION_FEE_BPS = 500;

  SocialToken public immutable token;
  ISocial public immutable social;

  // donor => recipient => total donated, fee included, in SOC units.
  mapping(address => mapping(address => uint)) public donated;

  constructor(address tokenAddress, address socialAddress) {
    token = SocialToken(tokenAddress);
    social = ISocial(socialAddress);
  }

  // Needs a prior approve(Donations, amount) on SocialToken.
  function donate(address to, uint amount) external {
    _donate(to, amount);
  }

  // One transaction instead of approve + donate. Same try/catch as Boosts.boostWithPermit:
  // a front-run of the signature leaves the allowance in place and the donation goes on.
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

    // Rounded up, in favour of the treasury.
    uint fee = Math.mulDiv(amount, DONATION_FEE_BPS, 10_000, Math.Rounding.Ceil);
    donated[msg.sender][to] += amount;
    emit Donation(msg.sender, to, amount, fee, block.timestamp);

    // Both use the allowance given to this contract: fee + rest = amount. Either one reverts
    // the whole donation when the allowance or the donor's balance is too low.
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
