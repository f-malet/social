// Same constant and formulas as SocialToken: 1 SOC = 0.001 USDC.
export const SOC_PRICE = 1_000n;
export const ONE_SOC = 10n ** 18n;
// The smallest SOC amount worth one USDC unit (0.001 SOC): redeeming a multiple of it never rounds.
export const SOC_PER_USDC_UNIT = ONE_SOC / SOC_PRICE;

export function usdcToSoc(usdc: bigint): bigint {
  return (usdc * ONE_SOC) / SOC_PRICE;
}

// Rounded down, like redeem.
export function socToUsdc(soc: bigint): bigint {
  return (soc * SOC_PRICE) / ONE_SOC;
}

// Same as Boosts.BOOST_PRICE: 100 SOC to put a tweet forward for 24 hours.
export const BOOST_PRICE = 100n * ONE_SOC;

// Same as Donations.DONATION_FEE_BPS: 5 % of each donation is burned.
export const DONATION_FEE_BPS = 500n;

// Rounded up, like the contract (Math.Rounding.Ceil).
export function donationFee(amount: bigint): bigint {
  return (amount * DONATION_FEE_BPS + 9_999n) / 10_000n;
}
