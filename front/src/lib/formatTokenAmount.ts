import { formatUnits } from "viem";

// "10 000" or "990,5": French separators, at most 2 decimals by default. For display only.
export function formatTokenAmount(value: bigint, decimals: number, maxDecimals = 2): string {
  return Number(formatUnits(value, decimals)).toLocaleString("fr-FR", {
    maximumFractionDigits: maxDecimals,
  });
}
