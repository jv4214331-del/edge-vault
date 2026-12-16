'use strict';

const assert = require('node:assert/strict');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const test = require('node:test');
const { SensorStore } = require('../index');

function reading(eventId, overrides = {}) {
  return {
    eventId,
    deviceId: 'sensor-1',
    observedAt: '2026-01-02T03:04:05.000Z',
    value: { temperature: 21.5 },
    ...overrides,
  };
}

test('persists readings and ignores duplicate event IDs', () => {
  const directory = mkdtempSync(join(tmpdir(), 'edge-vault-'));
  const databasePath = join(directory, 'readings.sqlite');

  try {
    let store = new SensorStore(databasePath);
    assert.deepEqual(store.insertMany([reading('evt-1'), reading('evt-2')]), {
      inserted: 2,
      duplicates: 0,
    });
    assert.equal(store.insert(reading('evt-1', { value: 999 })), false);
    store.close();

    store = new SensorStore(databasePath);
    assert.deepEqual(store.list({ deviceId: 'sensor-1' }).map((entry) => entry.eventId), [
      'evt-1',
      'evt-2',
    ]);
    assert.deepEqual(store.get('evt-1').value, { temperature: 21.5 });
    store.close();
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('rolls back the full batch when a reading is invalid', () => {
  const store = new SensorStore(':memory:');

  assert.throws(
    () => store.insertMany([reading('evt-valid'), reading('evt-invalid', { deviceId: '' })]),
    /deviceId must be a non-empty string/,
  );
  assert.deepEqual(store.list(), []);
  store.close();
});

test('filters readings by time range and rejects invalid query limits', () => {
  const store = new SensorStore(':memory:');
  store.insertMany([
    reading('evt-old', { observedAt: '2026-01-01T00:00:00.000Z' }),
    reading('evt-new', { observedAt: '2026-01-03T00:00:00.000Z' }),
  ]);

  assert.deepEqual(store.list({
    from: '2026-01-02T00:00:00.000Z',
    to: '2026-01-04T00:00:00.000Z',
  }).map((entry) => entry.eventId), ['evt-new']);
  assert.throws(() => store.list({ limit: 0 }), /limit must be an integer/);
  store.close();
});
