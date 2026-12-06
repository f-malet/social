// Durée en secondes → « 24 h », « 36 h », « 2 j 12 h », « 7 j ». En dessous de 2 jours, on compte en heures.
// Les minutes ne s'affichent que si elles existent.
export function formatDuration(seconds: bigint): string {
  const totalMinutes = Number(seconds / 60n);
  const days = totalMinutes >= 2 * 1440 ? Math.floor(totalMinutes / 1440) : 0;
  const hours = Math.floor((totalMinutes - days * 1440) / 60);
  const minutes = totalMinutes % 60;
  const parts = [];
  if (days > 0) {
    parts.push(`${days} j`);
  }
  if (hours > 0) {
    parts.push(`${hours} h`);
  }
  if (minutes > 0) {
    parts.push(`${minutes} min`);
  }
  return parts.length > 0 ? parts.join(" ") : "0 min";
}
