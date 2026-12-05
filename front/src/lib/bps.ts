// Les taux des contrats sont en points de base : 10 000 = 100 %, 500 = 5 %.

// 500n → « 5 % », 250n → « 2,5 % ».
export function formatBps(bps: bigint): string {
  return `${(Number(bps) / 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} %`;
}

// « 7 », « 7,5 » ou « 7.25 » (en %) → points de base ; null si ce n'est pas un pourcentage
// valide avec au plus 2 décimales.
export function parsePercentToBps(text: string): bigint | null {
  const match = /^(\d{1,3})(?:[.,](\d{1,2}))?$/.exec(text.trim());
  if (!match) {
    return null;
  }
  const [, units, decimals = ""] = match;
  return BigInt(units) * 100n + BigInt(decimals.padEnd(2, "0"));
}
