import { parseUnits } from "viem";

const NUMBER_PATTERN = /^\d+([.,]\d+)?$/;

// "5", "0,9" ou "1.5" en unités du token, avec au plus maxDecimals décimales.
// null quand le texte n'est pas un nombre, a trop de décimales, ou vaut 0.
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
