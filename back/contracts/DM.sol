// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;

error NotRegistered(address caller);
error EmptyPubKey();
error MissingPubKey(address user);
error EmptyMessage();
error MessageTooLong(uint length);

uint constant MAX_MESSAGE_BYTES = 4096;

event PubKeySet(address indexed user, bytes32 pubKey);
event Message(address indexed from, address indexed to, bytes data, uint timestamp);

interface ISocial {
  function authors(address user) external view returns (string memory pseudo, bool exists, uint nbPosts);
}

// Messages privés chiffrés : les données sont chiffrées côté client (libsodium crypto_box),
// ce contrat ne stocke que les clés publiques X25519 et émet les messages chiffrés.
contract DM {
  ISocial public immutable social;

  mapping(address => bytes32) public pubKeys;

  constructor(address socialAddress) {
    social = ISocial(socialAddress);
  }

  function setPubKey(bytes32 key) external {
    (, bool exists, ) = social.authors(msg.sender);
    if (!exists) {
      revert NotRegistered(msg.sender);
    }
    if (key == bytes32(0)) {
      revert EmptyPubKey();
    }
    pubKeys[msg.sender] = key;
    emit PubKeySet(msg.sender, key);
  }

  // Le destinataire a besoin de la clé publique de l'expéditeur pour déchiffrer : les deux doivent en avoir une.
  function send(address to, bytes calldata data) external {
    if (pubKeys[msg.sender] == bytes32(0)) {
      revert MissingPubKey(msg.sender);
    }
    if (pubKeys[to] == bytes32(0)) {
      revert MissingPubKey(to);
    }
    if (data.length == 0) {
      revert EmptyMessage();
    }
    if (data.length > MAX_MESSAGE_BYTES) {
      revert MessageTooLong(data.length);
    }
    emit Message(msg.sender, to, data, block.timestamp);
  }
}
