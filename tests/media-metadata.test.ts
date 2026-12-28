import assert from 'node:assert/strict';
import { test } from 'node:test';
import sharp from 'sharp';
import { UnreadableImageError, withoutHiddenData } from '../src/lib/media-metadata';
import { detectMedia } from '../src/lib/upload-storage';

/** What phones save next to the picture: the device and the place. */
const EXIF = {
  IFD0: { Make: 'TestPhone' },
  IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '52/1 13/1 47/1', GPSLongitudeRef: 'E', GPSLongitude: '21/1 0/1 44/1' },
};

/** 40 × 20 px, red on the left and blue on the right. */
const canvas = () =>
  sharp({ create: { width: 40, height: 20, channels: 3, background: '#ff0000' } }).composite([
    { input: { create: { width: 20, height: 20, channels: 3, background: '#0000ff' } }, left: 20, top: 0 },
  ]);

const clean = (buffer: Buffer) => withoutHiddenData(buffer, detectMedia(buffer)!);
const says = (buffer: Buffer, text: string) => buffer.includes(Buffer.from(text, 'latin1'));
const isRed = async (image: Buffer, left: number, top: number) => {
  const [r, , b] = await sharp(image).extract({ left, top, width: 1, height: 1 }).removeAlpha().raw().toBuffer();
  return r > 200 && b < 60;
};

test('a photo loses its place and device but stays the right way up', async () => {
  for (const format of ['jpeg', 'png', 'webp'] as const) {
    // Orientation 6: "turn me clockwise" — the left, red side belongs on top.
    const photo = await canvas().withMetadata({ exif: EXIF, orientation: 6 }).toFormat(format).toBuffer();
    const before = await sharp(photo).metadata();
    assert.ok(says(photo, 'TestPhone') && before.orientation === 6, `${format}: the test photo is like a phone's`);

    const result = await clean(photo);
    const after = await sharp(result).metadata();
    assert.ok(!after.exif && !after.orientation && !says(result, 'TestPhone'), `${format}: nothing hidden is left`);
    assert.deepEqual([after.format, after.width, after.height], [format, 20, 40], `${format}: turned upright`);
    assert.ok((await isRed(result, 9, 2)) && !(await isRed(result, 9, 37)), `${format}: red on top`);
  }
});

test('AVIF, which keeps its rotation outside the description, is only cleaned', async () => {
  const photo = await canvas().withMetadata({ exif: EXIF }).avif().toBuffer();
  assert.ok(says(photo, 'TestPhone'));
  const result = await clean(photo);
  const { exif, format, width, height } = await sharp(result).metadata();
  assert.ok(!exif && !says(result, 'TestPhone'));
  assert.deepEqual([format, width, height], ['heif', 40, 20]);
  assert.ok(await isRed(result, 2, 9));
});

test('a photo without hidden data is stored byte for byte', async () => {
  const photo = await canvas().jpeg().toBuffer();
  assert.equal(await clean(photo), photo);
});

test('a photo that cannot be read is refused rather than stored with whatever it hides', async () => {
  const broken = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe1]), Buffer.alloc(64, 7)]);
  await assert.rejects(clean(broken), UnreadableImageError);
});

const box = (type: string, ...content: (Buffer | string)[]) => {
  const body = Buffer.concat(content.map(part => (typeof part === 'string' ? Buffer.from(part, 'latin1') : part)));
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length + 8, 0);
  head.write(type, 4, 'latin1');
  return Buffer.concat([head, body]);
};

test('a video loses its place, and no other byte of it moves', async () => {
  const picture = 'udta meta moov: these letters are part of the picture';
  const video = Buffer.concat([
    box('ftyp', 'qt  ', '\0\0\0\0', 'qt  '),
    box(
      'moov',
      box('mvhd', 'HEADER'),
      box('trak', box('tkhd', 'TRACK'), box('udta', box('\xa9xyz', '+52.2297+021.0122/')), box('mdia', 'SAMPLES')),
      box('meta', box('keys', 'com.apple.quicktime.location.ISO6709'), box('ilst', '+52.2297+021.0122+110.000/')),
      box('udta', box('\xa9xyz', '+52.2297+021.0122/'))
    ),
    box('mdat', picture),
  ]);
  const before = Buffer.from(video);
  const result = await clean(video);

  assert.equal(result.length, before.length);
  assert.ok(!says(result, '+52.2297') && !says(result, 'ISO6709'));
  for (const kept of ['HEADER', 'TRACK', 'SAMPLES', picture]) {
    assert.equal(result.indexOf(kept, 0, 'latin1'), before.indexOf(kept, 0, 'latin1'), `${kept} stays where it was`);
  }
  assert.equal(says(result, 'free'), true);
});

test('a cut or lying video does not break the upload', async () => {
  const head = box('ftyp', 'isom', '\0\0\0\0');
  const lying = Buffer.concat([head, box('moov', box('udta', 'x'))]);
  lying.writeUInt32BE(0x7fffffff, head.length);
  assert.equal((await clean(Buffer.from(lying))).length, lying.length);
  assert.equal((await clean(Buffer.concat([head, Buffer.from([0, 0, 0])]))).length, head.length + 3);
});
