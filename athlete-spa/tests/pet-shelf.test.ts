import assert from 'node:assert/strict';
import test from 'node:test';
import { canEat, itemStatus, lookWith, shelfGroups, suggestFood, suggestToy } from '../src/components/pet/pet-shelf';
import type { PetItem, PetState, PetView } from '../src/models/types/pet';

const item = (key: string, category: PetItem['category'], price: number, rest: Partial<PetItem> = {}): PetItem => ({ key, category, price, name: key, description: '', ...rest });

const kibble = item('kibble', 'food', 15, { hunger: 25 });
const chicken = item('chicken', 'food', 70, { hunger: 85 });
const bar = item('bar', 'food', 40, { hunger: 15, joy: 25 });
const ball = item('ball', 'toy', 150, { joy: 20 });
const rope = item('rope', 'toy', 600, { joy: 25 });
const band = item('band', 'clothes', 500, { slot: 'head' });
const cap = item('cap', 'clothes', 1200, { slot: 'head' });
const room = item('room', 'decor', 0, { decor: 'background' });
const beach = item('beach', 'decor', 30000, { decor: 'background' });
const plant = item('plant', 'decor', 250, { decor: 'furniture' });

const pet = { hunger: 30, equipped: { head: 'band', feet: 'shoes' } } as unknown as PetView;
const state = {
  balance: 100,
  inventory: [{ itemKey: 'kibble', qty: 2 }],
  ownedItems: ['room', 'ball', 'rope', 'band'],
  room: { background: 'room', furniture: ['rug'] },
  catalog: [chicken, kibble, bar, rope, ball, cap, band, beach, room, plant],
} as unknown as PetState;

const keys = (category: PetItem['category']) => shelfGroups(category, state, pet).map(group => [group.id, group.items.map(entry => entry.key)]);

test('a shelf shows what is owned first, then the shop from the cheapest', () => {
  assert.deepEqual(keys('food'), [['owned', ['kibble']], ['shop', ['bar', 'chicken']]]);
  assert.deepEqual(keys('toy'), [['owned', ['ball', 'rope']]]);
});

test('the room shelf splits backgrounds from furniture and keeps the free default one', () => {
  assert.deepEqual(keys('decor'), [['backgrounds', ['room', 'beach']], ['furniture', ['plant']]]);
});

test('status tells owned, worn and counted things apart', () => {
  assert.deepEqual(itemStatus(kibble, state, pet), { owned: true, qty: 2, active: false });
  assert.deepEqual(itemStatus(band, state, pet), { owned: true, qty: 0, active: true });
  assert.deepEqual(itemStatus(cap, state, pet), { owned: false, qty: 0, active: false });
  assert.equal(itemStatus(room, state, pet).active, true);
});

test('trying on replaces only its own slot and never changes the real state', () => {
  assert.deepEqual(lookWith(cap, state, pet).equipped, { head: 'cap', feet: 'shoes' });
  assert.equal(lookWith(beach, state, pet).background, 'beach');
  assert.deepEqual(lookWith(plant, state, pet).furniture, ['rug', 'plant']);
  assert.deepEqual(lookWith(kibble, state, pet), lookWith(null, state, pet));
  assert.deepEqual(pet.equipped, { head: 'band', feet: 'shoes' });
  assert.deepEqual(state.room.furniture, ['rug']);
});

test('a full pet refuses plain food but takes a treat', () => {
  assert.equal(canEat({ hunger: 100 }, kibble), false);
  assert.equal(canEat({ hunger: 100 }, bar), true);
  assert.equal(canEat({ hunger: 60 }, kibble), true);
});

test('suggests food from the backpack, else the best affordable one, else nothing', () => {
  assert.equal(suggestFood(state, pet)?.key, 'kibble');
  assert.equal(suggestFood({ ...state, inventory: [] }, pet)?.key, 'chicken');
  assert.equal(suggestFood({ ...state, inventory: [], balance: 50 }, pet)?.key, 'kibble');
  assert.equal(suggestFood({ ...state, inventory: [], balance: 5 }, pet), null);
});

test('suggests the owned toy that brings the most joy', () => {
  assert.equal(suggestToy(state)?.key, 'rope');
  assert.equal(suggestToy({ ...state, ownedItems: [] }), null);
});
