import type Sodium from "libsodium-wrappers";

// Loaded lazily so the WASM bundle only ships with the messaging pages.
export async function getSodium(): Promise<typeof Sodium> {
  const { default: sodium } = await import("libsodium-wrappers");
  await sodium.ready;
  return sodium;
}
