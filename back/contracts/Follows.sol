// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;

error NotRegistered(address user);
error CannotFollowSelf();
error AlreadyFollowing(address user);
error NotFollowing(address user);
error TooManyFollowing(uint max);

// Le fil « Abonnements » lit les posts de tous les comptes suivis en une requête : la liste reste bornée.
uint constant MAX_FOLLOWING = 100;

event Followed(address indexed follower, address indexed followed);
event Unfollowed(address indexed follower, address indexed followed);

interface ISocial {
  function authors(address user) external view returns (string memory pseudo, bool exists, uint nbPosts);
}

// Abonnements entre comptes (le graphe social), à part de Social comme DM : Social ne sert qu'à
// vérifier que les deux comptes sont inscrits.
contract Follows {
  ISocial public immutable social;

  mapping(address => address[]) following;
  // Position dans following[follower], plus 1 : 0 veut dire « ne suit pas ».
  mapping(address => mapping(address => uint)) followingPosition;
  mapping(address => uint) public followersCount;

  constructor(address socialAddress) {
    social = ISocial(socialAddress);
  }

  function follow(address user) external {
    _requireRegistered(msg.sender);
    _requireRegistered(user);
    if (user == msg.sender) {
      revert CannotFollowSelf();
    }
    if (followingPosition[msg.sender][user] != 0) {
      revert AlreadyFollowing(user);
    }
    address[] storage list = following[msg.sender];
    if (list.length >= MAX_FOLLOWING) {
      revert TooManyFollowing(MAX_FOLLOWING);
    }

    list.push(user);
    followingPosition[msg.sender][user] = list.length;
    followersCount[user]++;
    emit Followed(msg.sender, user);
  }

  // Pas de vérification d'inscription : on peut toujours se désabonner.
  function unfollow(address user) external {
    uint position = followingPosition[msg.sender][user];
    if (position == 0) {
      revert NotFollowing(user);
    }

    // Le dernier de la liste prend la place du compte retiré : suppression sans boucle.
    address[] storage list = following[msg.sender];
    address last = list[list.length - 1];
    list[position - 1] = last;
    followingPosition[msg.sender][last] = position;
    list.pop();
    delete followingPosition[msg.sender][user];
    followersCount[user]--;
    emit Unfollowed(msg.sender, user);
  }

  function isFollowing(address follower, address user) external view returns (bool) {
    return followingPosition[follower][user] != 0;
  }

  function followingCount(address follower) external view returns (uint) {
    return following[follower].length;
  }

  // Au plus MAX_FOLLOWING adresses : renvoyées en une fois, sans pagination.
  function getFollowing(address follower) external view returns (address[] memory) {
    return following[follower];
  }

  function _requireRegistered(address user) private view {
    (, bool exists, ) = social.authors(user);
    if (!exists) {
      revert NotRegistered(user);
    }
  }
}
