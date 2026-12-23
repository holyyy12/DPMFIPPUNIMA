import test from 'node:test';
import assert from 'node:assert/strict';
import {
  encryptPush,
  fromBase64Url,
  toBase64Url,
  vapidAuthorization,
} from '../../lib/notifications/webpush.mjs';

const serverKey = {
  publicKey:
    'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  privateKey: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
};

test('push encryption matches the example in RFC 8291', async () => {
  const message = await encryptPush(
    'When I grow up, I want to be a watermelon',
    {
      p256dh:
        'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
      auth: 'BTBZMqHH6r4Tts7J_aSIgg',
    },
    { ...serverKey, salt: 'DGv6ra1nlYgDCS1FRnbzlw' },
  );
  assert.equal(
    toBase64Url(message),
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
  );
});

test('push requests are signed for the push service they go to', async () => {
  const header = await vapidAuthorization(
    'https://fcm.googleapis.com/fcm/send/abc',
    { ...serverKey, subject: 'https://example.com' },
  );
  const [, token, key] = /^vapid t=(\S+), k=(\S+)$/.exec(header);
  assert.equal(key, serverKey.publicKey);
  const [head, claims, signature] = token.split('.');
  const parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(claims)));
  assert.equal(parsed.aud, 'https://fcm.googleapis.com');
  assert.ok(parsed.exp - Date.now() / 1000 < 24 * 60 * 60);
  const verifier = await crypto.subtle.importKey(
    'raw',
    fromBase64Url(key),
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['verify'],
  );
  assert.ok(
    await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      verifier,
      fromBase64Url(signature),
      new TextEncoder().encode(`${head}.${claims}`),
    ),
  );
});
