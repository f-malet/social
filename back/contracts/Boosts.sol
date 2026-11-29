// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;
import "@openzeppelin/contracts/utils/math/Math.sol";
import "@openzeppelin/contracts/utils/math/SafeCast.sol";
import "./SocialToken.sol";

error NotRegistered(address user);
error PostNotFound(uint id);
error CannotBoostHiddenPost(uint id);

event PostBoosted(uint indexed postId, address indexed by, uint until);

// What Boosts reads from Social. Post must match Social's struct field by field.
interface ISocial {
  struct Post {
    address author;
    bool hidden;
    uint64 nbReposts;
    uint nbLikes;
    uint nbDislikes;
  }

  function authors(address user) external view returns (string memory pseudo, bool exists, uint nbPosts);
  function getPostsCount() external view returns (uint);
  function getPost(uint id) external view returns (Post memory);
}

// Puts a tweet at the top of the feed for 24 h in exchange for 100 SOC.
// The SOC are burned, nothing goes to the tweet's author: the USDC backing them
// becomes surplus in SocialToken, which is the treasury's revenue.
contract Boosts {
  uint public constant BOOST_PRICE = 100e18;
  uint public constant BOOST_DURATION = 24 hours;
  // Bounds the loop of getActiveBoosts, so the read cost never grows with the history.
  uint public constant MAX_SCAN = 100;

  struct Boost {
    uint64 postId;
    uint64 until;
  }

  SocialToken public immutable token;
  ISocial public immutable social;

  mapping(uint => uint) public boostedUntil;
  // One entry per boost, never removed: getActiveBoosts filters out the expired ones.
  Boost[] boosts;

  constructor(address tokenAddress, address socialAddress) {
    token = SocialToken(tokenAddress);
    social = ISocial(socialAddress);
  }

  // Needs a prior approve(Boosts, BOOST_PRICE) on SocialToken.
  function boost(uint postId) external {
    _boost(postId);
  }

  // One transaction instead of approve + boost. Same try/catch as SocialToken.buyWithPermit:
  // a front-run of the signature leaves the allowance in place and the boost goes on.
  function boostWithPermit(uint postId, uint deadline, uint8 v, bytes32 r, bytes32 s) external {
    try token.permit(msg.sender, address(this), BOOST_PRICE, deadline, v, r, s) {} catch {}
    _boost(postId);
  }

  // The tweets currently forward, the most recently boosted first. An extended tweet appears
  // once: only its latest entry has the same end as boostedUntil. A tweet hidden after being
  // boosted is still listed; the front reads it from Social and leaves it out.
  function getActiveBoosts(uint max) external view returns (Boost[] memory) {
    Boost[] memory found = new Boost[](max);
    uint count = 0;
    uint scanned = 0;
    for (uint i = boosts.length; i > 0 && count < max && scanned < MAX_SCAN; i--) {
      Boost memory entry = boosts[i - 1];
      scanned++;
      bool isActive = entry.until > block.timestamp;
      bool isLatest = entry.until == boostedUntil[entry.postId];
      if (isActive && isLatest) {
        found[count] = entry;
        count++;
      }
    }

    Boost[] memory result = new Boost[](count);
    for (uint j = 0; j < count; j++) {
      result[j] = found[j];
    }
    return result;
  }

  function _boost(uint postId) private {
    (, bool exists, ) = social.authors(msg.sender);
    if (!exists) {
      revert NotRegistered(msg.sender);
    }
    if (postId >= social.getPostsCount()) {
      revert PostNotFound(postId);
    }
    if (social.getPost(postId).hidden) {
      revert CannotBoostHiddenPost(postId);
    }

    // A tweet still forward is extended from its current end, otherwise from now.
    uint until = Math.max(block.timestamp, boostedUntil[postId]) + BOOST_DURATION;
    boostedUntil[postId] = until;
    boosts.push(Boost(SafeCast.toUint64(postId), SafeCast.toUint64(until)));
    emit PostBoosted(postId, msg.sender, until);

    // Reverts the whole boost when Boosts is not allowed to burn, or the caller lacks SOC.
    token.burnFrom(msg.sender, BOOST_PRICE);
  }
}
