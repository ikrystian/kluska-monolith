import assert from 'node:assert/strict';
import test from 'node:test';
import { parsePackageSize, parseQuantityText, withPackageServing } from '../src/lib/package-size';

test('reads the quantity printed on the label', () => {
  assert.deepEqual(parseQuantityText('250 ml'), { amount: 250, unit: 'ml' });
  assert.deepEqual(parseQuantityText('75g'), { amount: 75, unit: 'g' });
  assert.deepEqual(parseQuantityText('0,5 L'), { amount: 500, unit: 'ml' });
  assert.deepEqual(parseQuantityText('33 cl'), { amount: 330, unit: 'ml' });
  assert.deepEqual(parseQuantityText('6 x 330 ml'), { amount: 330, unit: 'ml' });
  assert.equal(parseQuantityText('10 sztuk'), null);
  assert.equal(parseQuantityText(undefined), null);
});

test('rejects implausible sizes', () => {
  assert.equal(parsePackageSize(null, null), null);
  assert.equal(parsePackageSize(null, 'g'), null);
  assert.equal(parsePackageSize(0, 'g'), null);
  assert.equal(parsePackageSize(25, 'kg'), null);
  assert.equal(parsePackageSize(3, 'szt'), null);
});

test('a single-use package is the first unit and replaces one of the same weight', () => {
  assert.deepEqual(withPackageServing([{ label: 'szklanka', grams: 200 }], { amount: 250, unit: 'ml' }), [
    { label: 'opakowanie (250 ml)', grams: 250 },
    { label: 'szklanka', grams: 200 },
  ]);
  assert.deepEqual(withPackageServing([{ label: 'batonik', grams: 75 }], { amount: 75, unit: 'g' }), [
    { label: 'opakowanie (75 g)', grams: 75 },
  ]);
});

test('a big package comes after the usual portion', () => {
  const portion = { label: 'szklanka', grams: 250 };
  assert.deepEqual(withPackageServing([portion], { amount: 2000, unit: 'ml' }), [portion, { label: 'opakowanie (2000 ml)', grams: 2000 }]);
  assert.equal(withPackageServing([], { amount: 1000, unit: 'g' })[0].grams, 1000);
});

test('an unknown size changes nothing', () => {
  const servings = [{ label: 'sztuka', grams: 60 }];
  assert.equal(withPackageServing(servings, null), servings);
});
