import {
  BaseError,
  ContractFunctionRevertedError,
  UserRejectedRequestError,
} from "viem";
import { boostSlotsFullMessage } from "@/lib/boostSlots";

const CONTRACT_ERROR_MESSAGES: Record<string, string> = {
  NotRegistered: "Tu dois d'abord t'inscrire.",
  AlreadyRegistered: "Ce wallet est déjà inscrit.",
  EmptyPseudo: "Le pseudo ne peut pas être vide.",
  PseudoTooLong: "Le pseudo est trop long (12 caractères maximum).",
  InvalidPseudoCharacter:
    "Le pseudo ne peut contenir que des lettres, des chiffres et _.",
  PseudoTaken: "Ce pseudo est déjà pris.",
  EmptyPost: "Le post ne peut pas être vide.",
  PostTooLong: "Le post est trop long.",
  TooManyHashtags: "5 hashtags au maximum par post.",
  HashtagTooLong: "Un hashtag ne peut pas dépasser 32 caractères.",
  TooManyMentions: "3 mentions au maximum par post.",
  PostNotFound: "Ce post n'existe pas.",
  AlreadyVoted: "Tu as déjà voté sur ce post.",
  CannotRepostOwnPost: "Tu ne peux pas retweeter ton propre post.",
  CannotRepostHiddenPost: "Ce post a été masqué, il ne peut plus être retweeté.",
  NotPostAuthorOrAdmin: "Seuls l'auteur du post et les admins peuvent le masquer.",
  AlreadyHidden: "Ce post est déjà masqué.",
  AlreadyAdmin: "Ce compte est déjà admin.",
  DonationFeeTooHigh: "La commission des dons ne peut pas dépasser 50 %.",
  NotAdmin: "Ce compte n'est pas admin.",
  CannotVoteHiddenPost: "Ce post a été masqué, on ne peut plus voter dessus.",
  CannotReplyToReply: "On ne peut répondre qu'à un post, pas à une réponse.",
  CannotReplyToHiddenPost: "Ce post a été masqué, on ne peut plus y répondre.",
  TooManyReplies: "Ce post a atteint le nombre maximal de réponses.",
  AlreadyReposted: "Tu as déjà retweeté ce post.",
  CannotFollowSelf: "Tu ne peux pas te suivre toi-même.",
  AlreadyFollowing: "Tu suis déjà ce compte.",
  NotFollowing: "Tu ne suis pas ce compte.",
  TooManyFollowing:
    "Tu suis déjà 100 comptes, le maximum. Désabonne-toi d'un compte pour en suivre un autre.",
  EmptyPubKey: "La clé publique ne peut pas être vide.",
  MissingPubKey: "Ce compte n'a pas encore activé la messagerie.",
  EmptyMessage: "Le message ne peut pas être vide.",
  MessageTooLong: "Le message est trop long.",
  EmptyDonation: "Le don doit être supérieur à 0.",
  CannotDonateToSelf: "Tu ne peux pas te faire un don à toi-même.",
  EmptyPurchase: "Le montant doit être supérieur à 0.",
  EmptyRedemption: "Le montant doit être supérieur à 0.",
  RedemptionTooSmall: "Montant trop petit pour être converti en USDC.",
  InsufficientSurplus: "Montant supérieur à l'excédent disponible.",
  ZeroAddress: "Adresse invalide.",
  OwnableUnauthorizedAccount: "Réservé au propriétaire du contrat.",
  CannotBoostHiddenPost: "Ce post a été masqué, il ne peut plus être mis en avant.",
  BoostPriceOutOfRange: "Le prix doit être compris entre 100 et 5 000 SOC.",
  BoostDurationOutOfRange: "La durée doit être comprise entre 12 heures et 7 jours.",
  ERC20InsufficientBalance: "Solde insuffisant.",
  ERC20InsufficientAllowance:
    "Autorisation refusée par le contrat USDC (signature invalide ou expirée).",
};

export function getContractErrorMessage(error: Error): string {
  if (!(error instanceof BaseError)) {
    return error.message;
  }

  const rejection = error.walk((cause) => {
    return cause instanceof UserRejectedRequestError;
  });
  if (rejection) {
    return "Transaction refusée dans le wallet.";
  }

  const revert = error.walk((cause) => {
    return cause instanceof ContractFunctionRevertedError;
  });
  if (revert instanceof ContractFunctionRevertedError && revert.data) {
    // La seule erreur dont le message dépend de son argument : la date où une place se libère.
    if (revert.data.errorName === "BoostSlotsFull") {
      return boostSlotsFullMessage(revert.data.args?.[0] as bigint | undefined);
    }
    const message = CONTRACT_ERROR_MESSAGES[revert.data.errorName];
    if (message) {
      return message;
    }
  }

  return error.shortMessage;
}
