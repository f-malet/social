import type { RecipientStatus } from "@/hooks/useRecipientStatus";

export function RecipientHint({ status }: { status: RecipientStatus }) {
  switch (status.kind) {
    case "loading":
      return <p className="text-sm text-muted">Recherche du destinataire…</p>;
    case "error":
      return <p className="text-sm text-danger">Impossible de vérifier ce destinataire.</p>;
    case "unknown":
      return <p className="text-sm text-danger">Aucun compte Social à cette adresse.</p>;
    case "inactive":
      return (
        <p className="text-sm text-warning">
          ⚠️ @{status.pseudo} n&apos;a pas encore activé sa messagerie.
        </p>
      );
    case "ready":
      return (
        <p className="text-sm text-success">✓ @{status.pseudo} — messagerie activée</p>
      );
  }
}
