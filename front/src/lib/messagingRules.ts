export const MAX_MESSAGE_BYTES = 4096;
export const NONCE_BYTES = 24;
export const MAC_BYTES = 16;
export const MAX_MESSAGE_TEXT_BYTES = MAX_MESSAGE_BYTES - NONCE_BYTES - MAC_BYTES;
// Limite affichée à l'utilisateur, en caractères. La limite en octets s'applique quand même : 1024 emojis
// (4 octets chacun) ne tiendraient pas dans MAX_MESSAGE_TEXT_BYTES.
export const MAX_MESSAGE_TEXT_LENGTH = 1024;

// Signé une fois par session pour dériver les clés de messagerie. Ne JAMAIS le modifier :
// un nouveau texte dérive de nouvelles clés et rend illisibles tous les anciens messages.
export const KEY_DERIVATION_MESSAGE = [
  "Social : déverrouiller ma messagerie privée (v1)",
  "",
  "Cette signature génère tes clés de chiffrement.",
  "Ne la signe que sur Social : elle donne accès à tes messages.",
].join("\n");
