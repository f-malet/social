import type { RecipientStatus } from "@/hooks/useRecipientStatus";

export function RecipientHint({ status }: { status: RecipientStatus }) {
  switch (status.kind) {
    case "loading":
      return <p className="text-sm text-zinc-500">Recherche du destinataire…</p>;
    case "error":
      return <p className="text-sm text-red-600">Impossible de vérifier ce destinataire.</p>;
    case "unknown":
      return <p className="text-sm text-red-600">Aucun compte Tweetchain à cette adresse.</p>;
    case "inactive":
      return (
        <p className="text-sm text-amber-600">
          ⚠️ @{status.pseudo} n&apos;a pas encore activé sa messagerie.
        </p>
      );
    case "ready":
      return (
        <p className="text-sm text-emerald-600">✓ @{status.pseudo} — messagerie activée</p>
      );
  }
}
