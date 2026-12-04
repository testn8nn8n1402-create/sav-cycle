/** Remplace node:crypto dans la démo (Web Crypto du navigateur). */
class Bytes extends Uint8Array {
  toString(encoding?: string): string {
    if (encoding === "base64url") {
      let bin = "";
      for (const b of this) bin += String.fromCharCode(b);
      return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    }
    return super.toString();
  }
}

export function randomBytes(n: number): Bytes {
  const b = new Bytes(n);
  globalThis.crypto.getRandomValues(b);
  return b;
}

export function randomInt(max: number): number {
  const a = new Uint32Array(1);
  globalThis.crypto.getRandomValues(a);
  return a[0] % max;
}

export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a[i] ^ b[i];
  return r === 0;
}
