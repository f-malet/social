import { getReadErrorMessage } from "@/lib/getReadErrorMessage";

// Une relecture a échoué alors que des données sont déjà affichées : on les garde, et on le
// signale discrètement. La prochaine relecture automatique réessaiera.
export function RefreshErrorNotice({ error }: { error: Error | null }) {
  if (!error) {
    return null;
  }
  return (
    <p className="text-xs text-zinc-500" title={getReadErrorMessage(error)}>
      Mise à jour impossible pour l&apos;instant, nouvel essai dans une minute.
    </p>
  );
}
