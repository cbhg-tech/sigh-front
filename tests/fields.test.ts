import assert from 'node:assert/strict';
import test from 'node:test';
import { createFields, readValue } from '../src/components/Form/fields.ts';

test('reads nested defaults without losing zero or empty strings', () => {
  const initial = { address: { number: 0, complement: '' } };
  assert.equal(readValue(initial, 'address.number'), '0');
  assert.equal(readValue(initial, 'address.complement'), '');
  assert.equal(readValue(initial, 'contact.phone'), undefined);
  assert.equal(readValue(undefined, 'name'), undefined);
});

test('submits current values and groups dotted names into nested objects', () => {
  const fields = createFields();
  const city = { value: '' };
  fields.register('name', { value: 'José' });
  fields.register('address.city', city);
  fields.register('address.cep', { value: '00123' });
  city.value = 'Recife';
  assert.deepEqual(structuredClone(fields.getData()), {
    name: 'José',
    address: { city: 'Recife', cep: '00123' },
  });
});

test('partial updates leave other fields alone and allow clearing a value', () => {
  const fields = createFields();
  const notes = { value: 'Obs' };
  const team = { value: 'A' };
  fields.register('obs', notes);
  fields.register('destinationClub', team);
  fields.setData({ destinationClub: 'B', obs: undefined });
  assert.equal(team.value, 'B');
  assert.equal(notes.value, 'Obs');
  fields.setFieldValue('obs', '');
  assert.equal(notes.value, '');
});

test('unmounting a field drops its value without removing a replacement', () => {
  const fields = createFields();
  const removeOld = fields.register('team', { value: 'A' });
  const removeNew = fields.register('team', { value: 'B' });
  removeOld();
  assert.equal(fields.getData().team, 'B');
  removeNew();
  assert.equal(Object.hasOwn(fields.getData(), 'team'), false);
});
