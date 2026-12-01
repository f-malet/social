import { formatUnits } from "viem";

// "10 000" ou "990,5" : séparateurs français, 2 décimales au plus par défaut. Pour l'affichage seulement.
export function formatTokenAmount(value: bigint, decimals: number, maxDecimals = 2): string {
  return Number(formatUnits(value, decimals)).toLocaleString("fr-FR", {
    maximumFractionDigits: maxDecimals,
  });
}
