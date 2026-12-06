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
error BoostSlotsFull(uint availableAt);

event PostBoosted(uint indexed postId, address indexed by, uint until);
event BoostPriceChanged(uint oldPrice, uint newPrice);
event BoostDurationChanged(uint oldDuration, uint newDuration);

interface ISocial {
  function authors(address user) external view returns (string memory pseudo, bool exists, uint nbPosts);
  function getPostsCount() external view returns (uint);
  function isPostHidden(uint id) external view returns (bool);
}

// Met un tweet en tête du fil pendant une durée donnée (24 h au départ) en échange de SOC (100 au départ).
// L'owner règle le prix et la durée dans des bornes fixes. Au plus 3 tweets sont en avant en même temps :
// quand les 3 places sont prises, un nouveau tweet est refusé avec la date où une place se libère.
// Les SOC sont brûlés, rien ne va à l'auteur du tweet : l'USDC qui les garantissait
// devient de l'excédent dans SocialToken, c'est-à-dire le revenu de la trésorerie.
contract Boosts is Ownable {
  uint public constant MIN_BOOST_PRICE = 100e18;
  uint public constant MAX_BOOST_PRICE = 5_000e18;
  uint public constant MIN_BOOST_DURATION = 12 hours;
  uint public constant MAX_BOOST_DURATION = 7 days;
  // Le nombre de places en tête du fil : un boost payé est toujours affiché.
  uint public constant MAX_ACTIVE_BOOSTS = 3;

  struct Boost {
    uint64 postId;
    uint64 until;
  }

  SocialToken public immutable token;
  ISocial public immutable social;

  uint public boostPrice = 100e18;
  uint public boostDuration = 24 hours;

  mapping(uint => uint) public boostedUntil;
  // Les places en tête du fil. Une place est libre quand son boost a expiré ou que son tweet a été masqué.
  Boost[MAX_ACTIVE_BOOSTS] slots;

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

  // Les tweets actuellement en avant, celui dont la mise en avant finit le plus tard d'abord.
  function getActiveBoosts() external view returns (Boost[] memory) {
    Boost[] memory found = new Boost[](MAX_ACTIVE_BOOSTS);
    uint count = 0;
    for (uint i = 0; i < MAX_ACTIVE_BOOSTS; i++) {
      if (!_isFree(slots[i])) {
        // Tri par insertion : 3 éléments au plus.
        uint j = count;
        while (j > 0 && found[j - 1].until < slots[i].until) {
          found[j] = found[j - 1];
          j--;
        }
        found[j] = slots[i];
        count++;
      }
    }

    Boost[] memory result = new Boost[](count);
    for (uint k = 0; k < count; k++) {
      result[k] = found[k];
    }
    return result;
  }

  // 0 si une place est libre, sinon la date où la première se libère : le front prévient avant de signer.
  function nextFreeSlotAt() public view returns (uint) {
    uint earliest = type(uint).max;
    for (uint i = 0; i < MAX_ACTIVE_BOOSTS; i++) {
      if (_isFree(slots[i])) {
        return 0;
      }
      earliest = Math.min(earliest, slots[i].until);
    }
    return earliest;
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

    uint slot = _findSlot(postId);
    uint until = Math.max(block.timestamp, boostedUntil[postId]) + boostDuration;
    boostedUntil[postId] = until;
    slots[slot] = Boost(SafeCast.toUint64(postId), SafeCast.toUint64(until));
    emit PostBoosted(postId, msg.sender, until);

    token.burnFrom(msg.sender, boostPrice);
  }

  // La place du tweet s'il est déjà en avant (prolongation), sinon la première place libre.
  function _findSlot(uint postId) private view returns (uint) {
    for (uint i = 0; i < MAX_ACTIVE_BOOSTS; i++) {
      if (slots[i].postId == postId && slots[i].until > block.timestamp) {
        return i;
      }
    }
    for (uint i = 0; i < MAX_ACTIVE_BOOSTS; i++) {
      if (_isFree(slots[i])) {
        return i;
      }
    }
    revert BoostSlotsFull(nextFreeSlotAt());
  }

  function _isFree(Boost memory entry) private view returns (bool) {
    return entry.until <= block.timestamp || social.isPostHidden(entry.postId);
  }
}
