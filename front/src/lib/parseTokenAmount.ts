import { parseUnits } from "viem";

const NUMBER_PATTERN = /^\d+([.,]\d+)?$/;

// "5", "0,9" or "1.5" in token units, with at most maxDecimals decimals.
// null when the text is not a number, has too many decimals, or is 0.
export function parseTokenAmount(text: string, maxDecimals: number, tokenDecimals: number): bigint | null {
  const trimmed = text.trim().replace(",", ".");
  if (!NUMBER_PATTERN.test(trimmed) || hasTooManyDecimals(trimmed, maxDecimals)) {
    return null;
  }
  const amount = parseUnits(trimmed, tokenDecimals);
  return amount > 0n ? amount : null;
}

export function hasTooManyDecimals(text: string, maxDecimals: number): boolean {
  const decimals = text.trim().replace(",", ".").split(".")[1] ?? "";
  return decimals.length > maxDecimals;
}
