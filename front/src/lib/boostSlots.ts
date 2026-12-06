// Message quand toutes les places de mise en avant sont prises. Avec la date où la première se libère
// (lue dans Boosts ou dans l'erreur BoostSlotsFull) ; sans elle, on invite à réessayer plus tard.
export function boostSlotsFullMessage(availableAt?: bigint): string {
  if (availableAt === undefined || availableAt === 0n) {
    return "Toutes les places de mise en avant sont prises. Réessaie plus tard.";
  }
  const date = new Date(Number(availableAt) * 1000).toLocaleString("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
  });
  return `Toutes les places de mise en avant sont prises. Une place se libère le ${date} : réessaie à partir de là.`;
}
