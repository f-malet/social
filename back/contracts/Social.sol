// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;
import "@openzeppelin/contracts/access/Ownable.sol";

error NotRegistered(address caller);
error AlreadyRegistered(address caller);
error EmptyPseudo();
error PseudoTaken(string pseudo);
error InvalidPseudoCharacter(string pseudo);
error PseudoTooLong(string pseudo);
error EmptyPost();
error PostTooLong(uint length);
error PostNotFound(uint id);
error AlreadyVoted(uint id, address voter);
error NotPostAuthorOrAdmin(uint id, address caller);
error AlreadyAdmin(address user);
error NotAdmin(address user);
error AlreadyHidden(uint id);
error CannotRepostOwnPost(uint id);
error AlreadyReposted(uint id, address reposter);
error CannotRepostHiddenPost(uint id);
error CannotVoteHiddenPost(uint id);
error CannotReplyToReply(uint id);
error CannotReplyToHiddenPost(uint id);
error TooManyReplies(uint id);
error TooManyHashtags(uint count);
error HashtagTooLong(uint length);

uint constant MAX_PSEUDO_LENGTH = 12;
uint constant MAX_POST_BYTES = 640;
uint constant MAX_HASHTAGS_PER_POST = 5;
uint constant MAX_HASHTAG_LENGTH = 32;
uint constant MAX_REPLIES_PER_POST = type(uint16).max;

event PostCreated(uint indexed id, address indexed author, string content, uint timestamp);
event AuthorRegistered(address indexed author, string pseudo);
event PostLiked(uint indexed id, address indexed voter);
event PostDisliked(uint indexed id, address indexed voter);
event PostHidden(uint indexed id, address indexed by);
event PostReposted(uint indexed id, address indexed reposter, uint timestamp);
event AdminPromoted(address indexed admin, address indexed by);
event AdminRevoked(address indexed admin, address indexed by);

// Une réponse est un post comme les autres, rattaché à un post autonome (un seul niveau).
struct Post {
  address author;
  bool hidden;
  bool isReply;
  // Rangés avec author, hidden et isReply dans un seul slot de stockage (32 octets) :
  // retweeter ou recevoir une réponse ne coûte pas de slot en plus.
  uint64 nbReposts;
  uint16 nbReplies;
  uint nbLikes;
  uint nbDislikes;
  // Écrit seulement pour une réponse : un post autonome ne paie pas ce slot.
  uint parentId;
}

// Une utilisation d'un hashtag : l'id du post et sa date, rangés ensemble dans un seul slot.
// La date sert aux tendances (hashtags les plus utilisés sur une période).
struct TaggedPost {
  uint64 id;
  uint64 timestamp;
}

struct Author {
  string pseudo;
  bool exists;
  uint nbPosts;
}

contract Social is Ownable {
  Post[] posts;
  mapping(address => Author) public authors;
  mapping(address => bool) public isAdmin;
  mapping(bytes32 => address) pseudoOwners;
  mapping(uint => mapping(address => bool)) hasVoted;
  mapping(uint => mapping(address => bool)) public hasReposted;
  // Hashtag (en minuscules, sans #) => ses posts, du plus ancien au plus récent.
  mapping(string => TaggedPost[]) hashtagPosts;
  // Tous les hashtags déjà utilisés, dans l'ordre de création : un mapping ne liste pas ses clés.
  string[] hashtags;
  // Post autonome => ses réponses, de la plus ancienne à la plus récente.
  mapping(uint => uint[]) replies;

  modifier onlyRegistered() {
    if (!authors[msg.sender].exists) {
      revert NotRegistered(msg.sender);
    }
    _;
  }

  modifier postExists(uint id) {
    if (id >= posts.length) {
      revert PostNotFound(id);
    }
    _;
  }

  constructor() Ownable(msg.sender) {
    isAdmin[msg.sender] = true;
  }

  function register(string calldata pseudo) external {
    if (authors[msg.sender].exists) {
      revert AlreadyRegistered(msg.sender);
    }
    _reservePseudo(_pseudoHash(pseudo), pseudo);
    authors[msg.sender].pseudo = pseudo;
    authors[msg.sender].exists = true;
    emit AuthorRegistered(msg.sender, pseudo);
  }

  function changePseudo(string calldata pseudo) external onlyRegistered {
    bytes32 newHash = _pseudoHash(pseudo);
    bytes32 oldHash = _pseudoHash(authors[msg.sender].pseudo);
    if (newHash != oldHash) {
      _reservePseudo(newHash, pseudo);
      delete pseudoOwners[oldHash];
    }
    authors[msg.sender].pseudo = pseudo;
  }

  function promoteAdmin(address user) external onlyOwner {
    if (isAdmin[user]) {
      revert AlreadyAdmin(user);
    }
    isAdmin[user] = true;
    emit AdminPromoted(user, msg.sender);
  }

  function revokeAdmin(address user) external onlyOwner {
    if (!isAdmin[user]) {
      revert NotAdmin(user);
    }
    isAdmin[user] = false;
    emit AdminRevoked(user, msg.sender);
  }

  function createPost(string calldata content) external onlyRegistered {
    _createPost(content, false, 0);
  }

  // On ne répond qu'à un post autonome et visible. Le front envoie l'id du parent quand on
  // clique sur « Répondre » depuis une réponse.
  function replyToPost(uint parentId, string calldata content) external onlyRegistered postExists(parentId) {
    Post storage parent = posts[parentId];
    if (parent.isReply) {
      revert CannotReplyToReply(parentId);
    }
    if (parent.hidden) {
      revert CannotReplyToHiddenPost(parentId);
    }
    if (parent.nbReplies == MAX_REPLIES_PER_POST) {
      revert TooManyReplies(parentId);
    }
    uint id = _createPost(content, true, parentId);
    replies[parentId].push(id);
    parent.nbReplies++;
  }

  function _createPost(string calldata content, bool isReply, uint parentId) private returns (uint id) {
    if (bytes(content).length == 0) {
      revert EmptyPost();
    }
    if (bytes(content).length > MAX_POST_BYTES) {
      revert PostTooLong(bytes(content).length);
    }
    id = posts.length;
    // On n'écrit que les champs non nuls : écrire un zéro dans un slot vide coûte quand même du gas.
    Post storage post = posts.push();
    post.author = msg.sender;
    if (isReply) {
      post.isReply = true;
      post.parentId = parentId;
    }
    authors[msg.sender].nbPosts++;
    emit PostCreated(id, msg.sender, content, block.timestamp);

    string[] memory names = _extractHashtags(bytes(content));
    for (uint i = 0; i < names.length; i++) {
      TaggedPost[] storage tagged = hashtagPosts[names[i]];
      if (tagged.length == 0) {
        hashtags.push(names[i]);
      }
      tagged.push(TaggedPost(uint64(id), uint64(block.timestamp)));
    }
  }

  function likePost(uint id) external onlyRegistered postExists(id) {
    _vote(id);
    posts[id].nbLikes++;
    emit PostLiked(id, msg.sender);
  }

  function dislikePost(uint id) external onlyRegistered postExists(id) {
    _vote(id);
    posts[id].nbDislikes++;
    emit PostDisliked(id, msg.sender);
  }

  // Un retweet n'est qu'un événement qui pointe vers le post d'origine : celui-ci garde son id, ses votes et sa visibilité.
  function repostPost(uint id) external onlyRegistered postExists(id) {
    Post storage post = posts[id];
    if (post.author == msg.sender) {
      revert CannotRepostOwnPost(id);
    }
    if (_isHidden(id)) {
      revert CannotRepostHiddenPost(id);
    }
    if (hasReposted[id][msg.sender]) {
      revert AlreadyReposted(id, msg.sender);
    }
    hasReposted[id][msg.sender] = true;
    post.nbReposts++;
    emit PostReposted(id, msg.sender, block.timestamp);
  }

  function hidePost(uint id) external postExists(id) {
    Post storage post = posts[id];
    if (msg.sender != post.author && !isAdmin[msg.sender]) {
      revert NotPostAuthorOrAdmin(id, msg.sender);
    }
    if (post.hidden) {
      revert AlreadyHidden(id);
    }
    post.hidden = true;
    emit PostHidden(id, msg.sender);
  }

  function getPostsCount() external view returns (uint) {
    return posts.length;
  }

  function getPost(uint id) external view postExists(id) returns (Post memory) {
    return posts[id];
  }

  // Masqué lui-même, ou réponse dont le parent est masqué. Lu par Boosts.
  function isPostHidden(uint id) external view postExists(id) returns (bool) {
    return _isHidden(id);
  }

  // Les réponses d'un post, de la plus ancienne à la plus récente ; aucune si le post est masqué.
  function getReplies(uint id, uint offset, uint limit) external view postExists(id) returns (uint[] memory ids) {
    if (posts[id].hidden) {
      return ids;
    }
    uint[] storage all = replies[id];
    uint size = _pageSize(all.length, offset, limit);
    ids = new uint[](size);
    for (uint i = 0; i < size; i++) {
      ids[i] = all[offset + i];
    }
  }

  // Insensible à la casse, comme l'unicité des pseudos ; renvoie address(0) pour un pseudo libre.
  function getHashtagsCount() external view returns (uint) {
    return hashtags.length;
  }

  // Les hashtags dans l'ordre de création, par pages.
  function getHashtags(uint offset, uint limit) external view returns (string[] memory page) {
    uint size = _pageSize(hashtags.length, offset, limit);
    page = new string[](size);
    for (uint i = 0; i < size; i++) {
      page[i] = hashtags[offset + i];
    }
  }

  function getHashtagPostsCount(string calldata name) external view returns (uint) {
    return hashtagPosts[name].length;
  }

  // Les ids des posts d'un hashtag, du plus récent au plus ancien, par pages.
  function getHashtagPosts(string calldata name, uint offset, uint limit) external view returns (uint[] memory ids) {
    TaggedPost[] storage tagged = hashtagPosts[name];
    uint size = _pageSize(tagged.length, offset, limit);
    ids = new uint[](size);
    for (uint i = 0; i < size; i++) {
      ids[i] = tagged[tagged.length - 1 - offset - i].id;
    }
  }

  // Nombre de posts d'un hashtag publiés depuis `since` (un timestamp). Les dates sont croissantes
  // dans le tableau : on remonte depuis la fin et on s'arrête au premier post trop ancien.
  function countHashtagPostsSince(string calldata name, uint since) external view returns (uint count) {
    TaggedPost[] storage tagged = hashtagPosts[name];
    for (uint i = tagged.length; i > 0 && tagged[i - 1].timestamp >= since; i--) {
      count++;
    }
  }

  function getAuthorByPseudo(string calldata pseudo) external view returns (address) {
    return pseudoOwners[_pseudoHash(pseudo)];
  }

  function _vote(uint id) private {
    if (_isHidden(id)) {
      revert CannotVoteHiddenPost(id);
    }
    if (hasVoted[id][msg.sender]) {
      revert AlreadyVoted(id, msg.sender);
    }
    hasVoted[id][msg.sender] = true;
  }

  // Un post masqué ne reçoit plus de votes ni de retweets ; une réponse suit aussi son parent.
  function _isHidden(uint id) private view returns (bool) {
    Post storage post = posts[id];
    return post.hidden || (post.isReply && posts[post.parentId].hidden);
  }

  function _pseudoHash(string memory pseudo) private pure returns (bytes32) {
    if (bytes(pseudo).length == 0) {
      revert EmptyPseudo();
    }
    if (bytes(pseudo).length > MAX_PSEUDO_LENGTH) {
      revert PseudoTooLong(pseudo);
    }
    return keccak256(_normalize(pseudo));
  }

  function _reservePseudo(bytes32 pseudoHash, string memory pseudo) private {
    if (pseudoOwners[pseudoHash] != address(0)) {
      revert PseudoTaken(pseudo);
    }
    pseudoOwners[pseudoHash] = msg.sender;
  }

  function _normalize(string memory value) private pure returns (bytes memory) {
    bytes memory original = bytes(value);
    bytes memory normalized = new bytes(original.length);
    for (uint i = 0; i < original.length; i++) {
      bytes1 char = original[i];
      normalized[i] = char;
      bool isUpper = char >= 0x41 && char <= 0x5A;
      bool isLower = char >= 0x61 && char <= 0x7A;
      bool isDigit = char >= 0x30 && char <= 0x39;
      if (!isUpper && !isLower && !isDigit && char != 0x5F) {
        revert InvalidPseudoCharacter(value);
      }
      if (isUpper) {
        normalized[i] = bytes1(uint8(char) + 32);
      }
    }
    return normalized;
  }

  // Extrait les hashtags du texte, en un seul passage : un « # » en début de texte ou après un
  // caractère qui n'est ni [A-Za-z0-9_] ni « # », suivi de [A-Za-z0-9_] avec au moins une lettre.
  // Un hashtag collé à un caractère non ASCII (#café) est ignoré plutôt que tronqué. Les hashtags
  // sont rendus en minuscules et sans doublon, dans l'ordre d'apparition.
  function _extractHashtags(bytes memory content) private pure returns (string[] memory names) {
    names = new string[](MAX_HASHTAGS_PER_POST);
    bytes32[] memory hashes = new bytes32[](MAX_HASHTAGS_PER_POST);
    uint count = 0;
    uint i = 0;

    while (i < content.length) {
      bool isStart = content[i] == "#" && (i == 0 || (!_isWordChar(content[i - 1]) && content[i - 1] != "#"));
      if (!isStart) {
        i++;
        continue;
      }

      uint start = i + 1;
      uint end = start;
      bool hasLetter = false;
      while (end < content.length && _isWordChar(content[end])) {
        if (_isLetter(content[end])) {
          hasLetter = true;
        }
        end++;
      }
      i = end;

      bool followedByNonAscii = end < content.length && uint8(content[end]) >= 0x80;
      if (end == start || !hasLetter || followedByNonAscii) {
        continue;
      }
      if (end - start > MAX_HASHTAG_LENGTH) {
        revert HashtagTooLong(end - start);
      }

      bytes memory name = new bytes(end - start);
      for (uint j = 0; j < name.length; j++) {
        bytes1 char = content[start + j];
        name[j] = char >= "A" && char <= "Z" ? bytes1(uint8(char) + 32) : char;
      }

      bytes32 hash = keccak256(name);
      bool isDuplicate = false;
      for (uint k = 0; k < count; k++) {
        if (hashes[k] == hash) {
          isDuplicate = true;
          break;
        }
      }
      if (isDuplicate) {
        continue;
      }
      if (count == MAX_HASHTAGS_PER_POST) {
        revert TooManyHashtags(count + 1);
      }
      hashes[count] = hash;
      names[count] = string(name);
      count++;
    }

    // Réduit le tableau au nombre de hashtags trouvés : la longueur d'un tableau en mémoire est
    // son premier mot, et on ne fait que la diminuer.
    assembly {
      mstore(names, count)
    }
  }

  function _pageSize(uint total, uint offset, uint limit) private pure returns (uint) {
    if (offset >= total) {
      return 0;
    }
    uint remaining = total - offset;
    return remaining < limit ? remaining : limit;
  }

  function _isLetter(bytes1 char) private pure returns (bool) {
    return (char >= "a" && char <= "z") || (char >= "A" && char <= "Z");
  }

  function _isWordChar(bytes1 char) private pure returns (bool) {
    return _isLetter(char) || (char >= "0" && char <= "9") || char == "_";
  }
}
