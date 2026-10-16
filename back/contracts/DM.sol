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

interface ITweetchain {
  function authors(address user) external view returns (string memory pseudo, bool exists, uint nbPosts);
}

// Encrypted private messages: data is encrypted client-side (libsodium crypto_box),
// this contract only stores the X25519 public keys and emits the ciphertexts.
contract DM {
  ITweetchain public immutable tweetchain;

  mapping(address => bytes32) public pubKeys;

  constructor(address tweetchainAddress) {
    tweetchain = ITweetchain(tweetchainAddress);
  }

  function setPubKey(bytes32 key) external {
    (, bool exists, ) = tweetchain.authors(msg.sender);
    if (!exists) {
      revert NotRegistered(msg.sender);
    }
    if (key == bytes32(0)) {
      revert EmptyPubKey();
    }
    pubKeys[msg.sender] = key;
    emit PubKeySet(msg.sender, key);
  }

  // The recipient needs the sender's public key to decrypt, so both must have one.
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
