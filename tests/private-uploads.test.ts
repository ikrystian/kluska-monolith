import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hasValidSignature, privateUploadOwner, signedUploadUrl, withoutSignatures, withPhotoLinks } from '../src/lib/private-uploads';

process.env.NEXTAUTH_SECRET = 'test-secret';

const ANIA = 'a'.repeat(24);
const EWA = 'e'.repeat(24);
const photo = (owner: string, name = '0f8e-photo.jpg') => `/upload-data/private/${owner}/${name}`;
const DAY = 24 * 60 * 60 * 1000;
const NOON = Date.UTC(2026, 11, 26, 12);
const opens = (url: string, now: number) => {
  const { pathname, searchParams } = new URL(url, 'http://localhost');
  return hasValidSignature(pathname, searchParams, now);
};

test('a link opens one photo for one to two days', () => {
  const link = signedUploadUrl(photo(ANIA), NOON);
  assert.ok(opens(link, NOON));
  assert.ok(opens(link, NOON + DAY));
  assert.ok(!opens(link, NOON + 2 * DAY));
  assert.ok(!opens(link.replace(ANIA, EWA), NOON), 'not a photo of someone else');
  assert.ok(!opens(link.replace(/expires=\d+/, `expires=${NOON + 30 * DAY}`), NOON), 'the date is part of the signature');
  assert.ok(!opens(photo(ANIA), NOON));
  assert.ok(!opens(`${photo(ANIA)}?expires=${NOON + DAY}&signature=`, NOON));
});

test('the link stays the same all day, so the browser keeps the photo it has', () => {
  assert.equal(signedUploadUrl(photo(ANIA), NOON), signedUploadUrl(photo(ANIA), NOON + 6 * 60 * 60 * 1000));
  assert.notEqual(signedUploadUrl(photo(ANIA), NOON), signedUploadUrl(photo(ANIA), NOON + DAY));
});

test('a measurement opens only photos of its owner', () => {
  const others = ['/upload-data/public.jpg', 'https://utfs.io/f/old.jpg', photo(EWA), '/upload-data/private/../secret.jpg'];
  const { photoURLs } = withPhotoLinks({ ownerId: ANIA, photoURLs: [photo(ANIA), ...others] });
  assert.ok(opens(photoURLs[0], Date.now()));
  assert.deepEqual(photoURLs.slice(1), others);
});

test('what is stored carries no signature, and an old link is signed anew', () => {
  const old = signedUploadUrl(photo(ANIA), NOON - 30 * DAY);
  assert.deepEqual(withoutSignatures([old, '/upload-data/x.jpg?v=2']), [photo(ANIA), '/upload-data/x.jpg?v=2']);
  assert.ok(opens(withPhotoLinks({ ownerId: ANIA, photoURLs: [old] }).photoURLs[0], Date.now()));
});

test('only whole, plain addresses count as private photos', () => {
  assert.equal(privateUploadOwner(photo(ANIA)), ANIA);
  for (const url of [`/upload-data/private/${ANIA}/../x.jpg`, `/upload-data/private/${ANIA}`, `/upload-data/private/${ANIA}/a/b.jpg`, '/upload-data/x.jpg']) {
    assert.equal(privateUploadOwner(url), null, url);
  }
});
