// The only plaintext the site publishes is the login page and its loader.
// Keep the password and the decrypted simulator in memory for this page only.
export async function derive(password, salt) {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password),
    'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({
    name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt
  }, material, {name:'AES-GCM', length:256}, false, ['encrypt','decrypt']);
}

export async function unlock(password, data) {
  const bin = new Uint8Array(data);
  const key = await derive(password, bin.subarray(0,16));
  const packed = await crypto.subtle.decrypt({name:'AES-GCM', iv:bin.subarray(16,28)}, key, bin.subarray(28));
  const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}
