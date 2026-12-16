import test from 'node:test';
import assert from 'node:assert/strict';
import {openVault} from './vault.mjs';
const a = {time:100, ph:6, ec:1, temp:20};
const b = {...a, time:200};
test('replay, order and inclusive cursor', () => {
  const db = openVault(':memory:');
  assert.deepEqual(db.ingest([b,a,b]), {inserted:2,duplicates:1});
  assert.deepEqual(db.export().map(s=>s.time), [100,200]);
  assert.equal(db.export(200).length,1);
  db.close();
});
test('atomic rollback on conflict or malformed sample', () => {
  const db = openVault(':memory:');
  db.ingest([a]);
  assert.throws(()=>db.ingest([b,{...a,ph:7}]), /Conflicting/);
  assert.throws(()=>db.ingest([b,{...a,temp:NaN}]), /Invalid/);
  assert.equal(db.export().length,1);
  db.close();
});

test('inclusive range and rollback after malformed null', () => {
  const db = openVault(':memory:');
  try {
    assert.throws(() => db.ingest([a, null]), /index 1/);
    assert.equal(db.export().length, 0);
    db.ingest([a, b]);
    assert.deepEqual(db.export(100, 100).map(r => r.time), [100]);
    assert.equal(db.export(101, 199).length, 0);
    assert.throws(() => db.export(200, 100), RangeError);
  } finally {
    db.close();
  }
});
