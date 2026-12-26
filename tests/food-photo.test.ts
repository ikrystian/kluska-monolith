import assert from 'node:assert/strict';
import test from 'node:test';
import { parseFoodPhoto, photoMimeType } from '../src/lib/food-photo';

const rice = { name: 'Ryż gotowany', grams: 180, calories: 130, protein: 2.7, carbs: 28, fat: 0.3 };
const answer = (ingredients: unknown[], rest = {}) => JSON.stringify({ isFood: true, name: 'Ryż z kurczakiem', ingredients, ...rest });

test('reads a dish, also when the model wraps the JSON in markdown', () => {
  const expected = { name: 'Ryż z kurczakiem', ingredients: [rice] };
  assert.deepEqual(parseFoodPhoto(answer([rice])), expected);
  assert.deepEqual(parseFoodPhoto('```json\n' + answer([rice]) + '\n```'), expected);
});

test('a photo without food is null, an unusable answer is an error', () => {
  assert.equal(parseFoodPhoto('{"isFood":false,"name":"","ingredients":[]}'), null);
  assert.throws(() => parseFoodPhoto(''));
  assert.throws(() => parseFoodPhoto('{"isFood":true,"name":"Zupa"'));
  assert.throws(() => parseFoodPhoto(answer([])));
});

test('leaves out ingredients with impossible values', () => {
  const dish = parseFoodPhoto(answer([
    rice,
    { ...rice, name: 'Za kaloryczny', calories: 1200 },
    { ...rice, name: 'Bez wagi', grams: 0 },
    { ...rice, name: 'Bez białka', protein: undefined },
    { ...rice, name: '  ' },
    { ...rice, name: 'Za ciężki', grams: 4900 },
    null,
  ]));
  assert.deepEqual(dish?.ingredients.map(item => item.name), ['Ryż gotowany']);
});

test('a dish without a name takes the main ingredient', () => {
  assert.equal(parseFoodPhoto(answer([rice], { name: ' ' }))?.name, 'Ryż gotowany');
});

test('recognises the photo format by its bytes', () => {
  const pad = (head: Buffer) => Buffer.concat([head, Buffer.alloc(16)]);
  assert.equal(photoMimeType(pad(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))), 'image/jpeg');
  assert.equal(photoMimeType(pad(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))), 'image/png');
  assert.equal(photoMimeType(pad(Buffer.from('RIFF0000WEBP', 'latin1'))), 'image/webp');
  assert.equal(photoMimeType(pad(Buffer.from('<svg xmlns="x">'))), null);
  assert.equal(photoMimeType(Buffer.alloc(0)), null);
});
