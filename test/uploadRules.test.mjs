import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLimiter, imageType, isSameSite } from '../lib/uploadRules.mjs';

test('recognises images by content', () => {
  assert.equal(imageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0])).ext, 'jpg');
  assert.equal(imageType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])).ext, 'png');
  assert.equal(imageType(Buffer.from('<svg onload="x">')), null);
  assert.equal(imageType(Buffer.alloc(0)), null);
});

test('limits uploads per visitor and per day', () => {
  let time = 0;
  const allow = createLimiter({ perMinute: 2, perDay: 3, now: () => time });
  assert.deepEqual([allow('a'), allow('a'), allow('a'), allow('b')], [true, true, false, true]);
  time = 61_000;
  assert.equal(allow('c'), false);
  time = 86_400_000;
  assert.equal(allow('a'), true);
});

test('refuses other websites', () => {
  const from = (origin) => isSameSite({ headers: { host: 'photos.example', origin } });
  assert.equal(from('https://photos.example'), true);
  assert.equal(from(undefined), true);
  assert.equal(from('https://evil.example'), false);
  assert.equal(from('null'), false);
});
