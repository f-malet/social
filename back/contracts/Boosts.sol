// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;
import "@openzeppelin/contracts/utils/math/Math.sol";
import "@openzeppelin/contracts/utils/math/SafeCast.sol";
import "./SocialToken.sol";

error NotRegistered(address user);
error PostNotFound(uint id);
error CannotBoostHiddenPost(uint id);

event PostBoosted(uint indexed postId, address indexed by, uint until);

// Ce que Boosts lit dans Social. Post doit correspondre champ par champ à la struct de Social.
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

// Met un tweet en tête du fil pendant 24 h en échange de 100 SOC.
// Les SOC sont brûlés, rien ne va à l'auteur du tweet : l'USDC qui les garantissait
// devient de l'excédent dans SocialToken, c'est-à-dire le revenu de la trésorerie.
contract Boosts {
  uint public constant BOOST_PRICE = 100e18;
  uint public constant BOOST_DURATION = 24 hours;
  // Borne la boucle de getActiveBoosts : le coût de lecture ne grandit jamais avec l'historique.
  uint public constant MAX_SCAN = 100;

  struct Boost {
    uint64 postId;
    uint64 until;
  }

  SocialToken public immutable token;
  ISocial public immutable social;

  mapping(uint => uint) public boostedUntil;
  // Une entrée par mise en avant, jamais supprimée : getActiveBoosts écarte celles qui ont expiré.
  Boost[] boosts;

  constructor(address tokenAddress, address socialAddress) {
    token = SocialToken(tokenAddress);
    social = ISocial(socialAddress);
  }

  // Nécessite un approve(Boosts, BOOST_PRICE) préalable sur SocialToken.
  function boost(uint postId) external {
    _boost(postId);
  }

  // Une seule transaction au lieu de approve + boost. Même try/catch que SocialToken.buyWithPermit :
  // si quelqu'un a déjà utilisé la signature (front-running), l'autorisation est en place et le boost continue.
  function boostWithPermit(uint postId, uint deadline, uint8 v, bytes32 r, bytes32 s) external {
    try token.permit(msg.sender, address(this), BOOST_PRICE, deadline, v, r, s) {} catch {}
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
    if (social.getPost(postId).hidden) {
      revert CannotBoostHiddenPost(postId);
    }

    // Un tweet encore en avant est prolongé à partir de sa fin actuelle, sinon à partir de maintenant.
    uint until = Math.max(block.timestamp, boostedUntil[postId]) + BOOST_DURATION;
    boostedUntil[postId] = until;
    boosts.push(Boost(SafeCast.toUint64(postId), SafeCast.toUint64(until)));
    emit PostBoosted(postId, msg.sender, until);

    // Annule toute la mise en avant si Boosts n'a pas le droit de brûler, ou si l'appelant manque de SOC.
    token.burnFrom(msg.sender, BOOST_PRICE);
  }
}
