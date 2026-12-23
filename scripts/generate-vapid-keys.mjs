// Prints one new key pair for device notifications. Put both values in the
// deployment secret manager; changing them later signs every device out.
import { toBase64Url } from '../lib/notifications/webpush.mjs';

const pair = await crypto.subtle.generateKey(
  { name: 'ECDSA', namedCurve: 'P-256' },
  true,
  ['sign'],
);
const { d } = await crypto.subtle.exportKey('jwk', pair.privateKey);
console.log(
  `VAPID_PUBLIC_KEY=${toBase64Url(await crypto.subtle.exportKey('raw', pair.publicKey))}`,
);
console.log(`VAPID_PRIVATE_KEY=${d}`);
