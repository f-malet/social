export const MAX_MESSAGE_BYTES = 4096;
export const NONCE_BYTES = 24;
export const MAC_BYTES = 16;
export const MAX_MESSAGE_TEXT_BYTES = MAX_MESSAGE_BYTES - NONCE_BYTES - MAC_BYTES;
// Limit shown to the user, in characters. The byte limit still applies: 1024 emojis
// (4 bytes each) would not fit in MAX_MESSAGE_TEXT_BYTES.
export const MAX_MESSAGE_TEXT_LENGTH = 1024;

// Signed once per session to derive the messaging keys. NEVER change it:
// a new text derives new keys and makes every past message unreadable.
export const KEY_DERIVATION_MESSAGE = [
  "Tweetchain : déverrouiller ma messagerie privée (v1)",
  "",
  "Cette signature génère tes clés de chiffrement.",
  "Ne la signe que sur Tweetchain : elle donne accès à tes messages.",
].join("\n");
