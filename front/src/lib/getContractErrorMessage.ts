import {
  BaseError,
  ContractFunctionRevertedError,
  UserRejectedRequestError,
} from "viem";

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
  PostNotFound: "Ce post n'existe pas.",
  AlreadyVoted: "Tu as déjà voté sur ce post.",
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
    const message = CONTRACT_ERROR_MESSAGES[revert.data.errorName];
    if (message) {
      return message;
    }
  }

  return error.shortMessage;
}
