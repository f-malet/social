import type Sodium from "libsodium-wrappers";

// Chargé à la demande, pour que le bundle WASM ne soit envoyé qu'avec les pages de messagerie.
export async function getSodium(): Promise<typeof Sodium> {
  const { default: sodium } = await import("libsodium-wrappers");
  await sodium.ready;
  return sodium;
}
