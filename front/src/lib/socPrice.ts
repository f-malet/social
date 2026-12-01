// Mêmes constante et formules que SocialToken : 1 SOC = 0,001 USDC.
export const SOC_PRICE = 1_000n;
export const ONE_SOC = 10n ** 18n;
// Le plus petit montant de SOC qui vaut une unité d'USDC (0,001 SOC) : racheter un multiple de celui-ci n'arrondit jamais.
export const SOC_PER_USDC_UNIT = ONE_SOC / SOC_PRICE;

export function usdcToSoc(usdc: bigint): bigint {
  return (usdc * ONE_SOC) / SOC_PRICE;
}

// Arrondi vers le bas, comme redeem.
export function socToUsdc(soc: bigint): bigint {
  return (soc * SOC_PRICE) / ONE_SOC;
}

// Comme Boosts.BOOST_PRICE : 100 SOC pour mettre un tweet en avant pendant 24 heures.
export const BOOST_PRICE = 100n * ONE_SOC;

// Comme Donations.DONATION_FEE_BPS : 5 % de chaque don sont brûlés.
export const DONATION_FEE_BPS = 500n;

// Arrondi vers le haut, comme le contrat (Math.Rounding.Ceil).
export function donationFee(amount: bigint): bigint {
  return (amount * DONATION_FEE_BPS + 9_999n) / 10_000n;
}
