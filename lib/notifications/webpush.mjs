// Web Push without a dependency: RFC 8291 encryption and RFC 8292 (VAPID)
// signing on WebCrypto, so it runs on Node and on edge hosts alike.
const encoder = new TextEncoder();

export function toBase64Url(bytes) {
  let binary = '';
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}
export function fromBase64Url(value) {
  const binary = atob(value.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}
function concat(...parts) {
  const result = new Uint8Array(parts.reduce((n, part) => n + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}
async function hkdf(salt, secret, info, length) {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, [
    'deriveBits',
  ]);
  return new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'HKDF', hash: 'SHA-256', salt, info },
      key,
      length * 8,
    ),
  );
}
/** Builds a private key from the raw 65-byte point and 32-byte scalar. */
function importPrivate(publicKey, privateKey, algorithm, usages) {
  const point = fromBase64Url(publicKey);
  return crypto.subtle.importKey(
    'jwk',
    {
      kty: 'EC',
      crv: 'P-256',
      x: toBase64Url(point.slice(1, 33)),
      y: toBase64Url(point.slice(33, 65)),
      d: privateKey,
      ext: true,
    },
    { name: algorithm, namedCurve: 'P-256' },
    false,
    usages,
  );
}

/**
 * @param {string} text
 * @param {{ p256dh: string, auth: string }} device
 * @param {{ publicKey: string, privateKey: string, salt: string }} [fixed] test vector only
 */
export async function encryptPush(text, device, fixed) {
  const devicePublic = fromBase64Url(device.p256dh);
  let publicBytes;
  let privateKey;
  if (fixed) {
    publicBytes = fromBase64Url(fixed.publicKey);
    privateKey = await importPrivate(
      fixed.publicKey,
      fixed.privateKey,
      'ECDH',
      ['deriveBits'],
    );
  } else {
    const pair = await crypto.subtle.generateKey(
      { name: 'ECDH', namedCurve: 'P-256' },
      true,
      ['deriveBits'],
    );
    privateKey = pair.privateKey;
    publicBytes = new Uint8Array(
      await crypto.subtle.exportKey('raw', pair.publicKey),
    );
  }
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits(
      {
        name: 'ECDH',
        public: await crypto.subtle.importKey(
          'raw',
          devicePublic,
          { name: 'ECDH', namedCurve: 'P-256' },
          false,
          [],
        ),
      },
      privateKey,
      256,
    ),
  );
  const material = await hkdf(
    fromBase64Url(device.auth),
    shared,
    concat(encoder.encode('WebPush: info\0'), devicePublic, publicBytes),
    32,
  );
  const salt = fixed
    ? fromBase64Url(fixed.salt)
    : crypto.getRandomValues(new Uint8Array(16));
  const contentKey = await hkdf(
    salt,
    material,
    encoder.encode('Content-Encoding: aes128gcm\0'),
    16,
  );
  const nonce = await hkdf(
    salt,
    material,
    encoder.encode('Content-Encoding: nonce\0'),
    12,
  );
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: nonce },
      await crypto.subtle.importKey('raw', contentKey, 'AES-GCM', false, [
        'encrypt',
      ]),
      concat(encoder.encode(text), new Uint8Array([2])),
    ),
  );
  return concat(
    salt,
    new Uint8Array([0, 0, 16, 0, publicBytes.length]),
    publicBytes,
    cipher,
  );
}

/**
 * @param {string} endpoint
 * @param {{ publicKey: string, privateKey: string, subject: string }} keys
 */
export async function vapidAuthorization(endpoint, keys) {
  const part = (value) => toBase64Url(encoder.encode(JSON.stringify(value)));
  const unsigned = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
    sub: keys.subject,
  })}`;
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    await importPrivate(keys.publicKey, keys.privateKey, 'ECDSA', ['sign']),
    encoder.encode(unsigned),
  );
  return `vapid t=${unsigned}.${toBase64Url(signature)}, k=${keys.publicKey}`;
}
