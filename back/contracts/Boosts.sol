// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/math/Math.sol";
import "@openzeppelin/contracts/utils/math/SafeCast.sol";
import "./SocialToken.sol";

error NotRegistered(address user);
error PostNotFound(uint id);
error CannotBoostHiddenPost(uint id);
error BoostPriceOutOfRange(uint price, uint min, uint max);
error BoostDurationOutOfRange(uint duration, uint min, uint max);

event PostBoosted(uint indexed postId, address indexed by, uint until);
event BoostPriceChanged(uint oldPrice, uint newPrice);
event BoostDurationChanged(uint oldDuration, uint newDuration);

interface ISocial {
  function authors(address user) external view returns (string memory pseudo, bool exists, uint nbPosts);
  function getPostsCount() external view returns (uint);
  function isPostHidden(uint id) external view returns (bool);
}

// Met un tweet en tête du fil pendant une durée donnée (24 h au départ) en échange de SOC (100 au départ).
// L'owner règle le prix et la durée dans des bornes fixes.
// Les SOC sont brûlés, rien ne va à l'auteur du tweet : l'USDC qui les garantissait
// devient de l'excédent dans SocialToken, c'est-à-dire le revenu de la trésorerie.
contract Boosts is Ownable {
  uint public constant MIN_BOOST_PRICE = 100e18;
  uint public constant MAX_BOOST_PRICE = 5_000e18;
  uint public constant MIN_BOOST_DURATION = 12 hours;
  uint public constant MAX_BOOST_DURATION = 7 days;
  // Borne la boucle de getActiveBoosts : le coût de lecture ne grandit jamais avec l'historique.
  uint public constant MAX_SCAN = 100;

  struct Boost {
    uint64 postId;
    uint64 until;
  }

  SocialToken public immutable token;
  ISocial public immutable social;

  uint public boostPrice = 100e18;
  uint public boostDuration = 24 hours;

  mapping(uint => uint) public boostedUntil;
  // Une entrée par mise en avant, jamais supprimée : getActiveBoosts écarte celles qui ont expiré.
  Boost[] boosts;

  constructor(address tokenAddress, address socialAddress) Ownable(msg.sender) {
    token = SocialToken(tokenAddress);
    social = ISocial(socialAddress);
  }

  function setBoostPrice(uint price) external onlyOwner {
    if (price < MIN_BOOST_PRICE || price > MAX_BOOST_PRICE) {
      revert BoostPriceOutOfRange(price, MIN_BOOST_PRICE, MAX_BOOST_PRICE);
    }
    emit BoostPriceChanged(boostPrice, price);
    boostPrice = price;
  }

  // Les mises en avant en cours gardent la fin calculée au moment du boost.
  function setBoostDuration(uint duration) external onlyOwner {
    if (duration < MIN_BOOST_DURATION || duration > MAX_BOOST_DURATION) {
      revert BoostDurationOutOfRange(duration, MIN_BOOST_DURATION, MAX_BOOST_DURATION);
    }
    emit BoostDurationChanged(boostDuration, duration);
    boostDuration = duration;
  }

  function boost(uint postId) external {
    _boost(postId);
  }

  // Même try/catch que SocialToken.buyWithPermit. Une signature faite pour un ancien prix n'autorise
  // pas le nouveau : si l'owner augmente le prix entre-temps, burnFrom échoue et rien n'est prélevé.
  function boostWithPermit(uint postId, uint deadline, uint8 v, bytes32 r, bytes32 s) external {
    try token.permit(msg.sender, address(this), boostPrice, deadline, v, r, s) {} catch {}
    _boost(postId);
  }

  // Les tweets actuellement en avant, le plus récemment mis en avant d'abord. Un tweet prolongé n'apparaît
  // qu'une fois : seule sa dernière entrée a la même fin que boostedUntil. Un tweet masqué après sa mise
  // en avant reste listé ; le front le lit dans Social et l'écarte.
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
    if (social.isPostHidden(postId)) {
      revert CannotBoostHiddenPost(postId);
    }

    uint until = Math.max(block.timestamp, boostedUntil[postId]) + boostDuration;
    boostedUntil[postId] = until;
    boosts.push(Boost(SafeCast.toUint64(postId), SafeCast.toUint64(until)));
    emit PostBoosted(postId, msg.sender, until);

    token.burnFrom(msg.sender, boostPrice);
  }
}
