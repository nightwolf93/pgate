/**
 * Convert a Request body to a base64 string.
 * Replaces Node.js Buffer-based encoding.
 */
export async function requestBodyToBase64(request: Request): Promise<string> {
  const buffer = await request.arrayBuffer();
  if (buffer.byteLength === 0) return "";
  return arrayBufferToBase64(buffer);
}

/**
 * Encode an ArrayBuffer as a base64 string.
 */
export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Decode a base64 string to an ArrayBuffer.
 */
export function base64ToArrayBuffer(base64: string): ArrayBuffer {
  if (!base64) return new ArrayBuffer(0);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Flatten a Headers object to a plain Record.
 */
export function headersToRecord(headers: Headers): Record<string, string> {
  const record: Record<string, string> = {};
  headers.forEach((value, key) => {
    record[key] = value;
  });
  return record;
}

/**
 * Extract subdomain from hostname given a base domain.
 * Returns null if hostname is the base domain itself or doesn't match.
 */
export function extractSubdomain(hostname: string, baseDomain: string): string | null {
  const host = hostname.split(":")[0];
  if (!host.endsWith(`.${baseDomain}`)) return null;
  const sub = host.slice(0, -(baseDomain.length + 1));
  if (!sub || sub.includes(".")) return null;
  return sub;
}
