const encoder = new TextEncoder();

export function getByteLength(text: string): number {
  return encoder.encode(text).length;
}
