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

uint constant MAX_PSEUDO_LENGTH = 12;
uint constant MAX_POST_BYTES = 640;

event PostCreated(uint indexed id, address indexed author, string content, uint timestamp);
event AuthorRegistered(address indexed author, string pseudo);
event PostLiked(uint indexed id, address indexed voter);
event PostDisliked(uint indexed id, address indexed voter);
event PostHidden(uint indexed id, address indexed by);
event PostReposted(uint indexed id, address indexed reposter, uint timestamp);
event AdminPromoted(address indexed admin, address indexed by);
event AdminRevoked(address indexed admin, address indexed by);

struct Post {
  address author;
  bool hidden;
  // Rangé avec author et hidden dans un seul slot de stockage : retweeter ne coûte pas de slot en plus.
  uint64 nbReposts;
  uint nbLikes;
  uint nbDislikes;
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
    if (bytes(content).length == 0) {
      revert EmptyPost();
    }
    if (bytes(content).length > MAX_POST_BYTES) {
      revert PostTooLong(bytes(content).length);
    }
    uint id = posts.length;
    posts.push(Post(msg.sender, false, 0, 0, 0));
    authors[msg.sender].nbPosts++;
    emit PostCreated(id, msg.sender, content, block.timestamp);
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
    if (post.hidden) {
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

  // Insensible à la casse, comme l'unicité des pseudos ; renvoie address(0) pour un pseudo libre.
  function getAuthorByPseudo(string calldata pseudo) external view returns (address) {
    return pseudoOwners[_pseudoHash(pseudo)];
  }

  function _vote(uint id) private {
    if (hasVoted[id][msg.sender]) {
      revert AlreadyVoted(id, msg.sender);
    }
    hasVoted[id][msg.sender] = true;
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
}
