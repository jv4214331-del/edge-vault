'use strict';

const { DatabaseSync } = require('node:sqlite');

function normalizeTimestamp(timestamp) {
  const date = timestamp === undefined ? new Date() : new Date(timestamp);
  if (Number.isNaN(date.getTime())) {
    throw new TypeError('observedAt must be a valid date');
  }
  return date.toISOString();
}

function serializeValue(value) {
  let serialized;
  try {
    serialized = JSON.stringify(value);
  } catch {
    throw new TypeError('value must be JSON serializable');
  }

  if (serialized === undefined) {
    throw new TypeError('value must be JSON serializable');
  }
  return serialized;
}

function requiredString(value, name) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new TypeError(`${name} must be a non-empty string`);
  }
  return value.trim();
}

class SensorStore {
  constructor(databasePath = './edge-vault.sqlite') {
    if (typeof databasePath !== 'string' || databasePath.length === 0) {
      throw new TypeError('databasePath must be a non-empty string');
    }

    this.database = new DatabaseSync(databasePath);
    this.database.exec('PRAGMA busy_timeout = 5000;');
    this.database.exec('PRAGMA synchronous = FULL;');
    if (databasePath !== ':memory:') {
      this.database.exec('PRAGMA journal_mode = WAL;');
    }
    this.database.exec(`
      CREATE TABLE IF NOT EXISTS sensor_readings (
        id INTEGER PRIMARY KEY,
        event_id TEXT NOT NULL UNIQUE,
        device_id TEXT NOT NULL,
        observed_at TEXT NOT NULL,
        value_json TEXT NOT NULL CHECK (json_valid(value_json)),
        received_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS sensor_readings_device_time
        ON sensor_readings (device_id, observed_at);
      CREATE INDEX IF NOT EXISTS sensor_readings_time
        ON sensor_readings (observed_at);
    `);

    this.insertStatement = this.database.prepare(`
      INSERT INTO sensor_readings (event_id, device_id, observed_at, value_json, received_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (event_id) DO NOTHING
    `);
    this.getStatement = this.database.prepare(`
      SELECT event_id AS eventId, device_id AS deviceId, observed_at AS observedAt,
             value_json AS value, received_at AS receivedAt
      FROM sensor_readings WHERE event_id = ?
    `);
  }

  insert(reading) {
    return this.insertMany([reading]).inserted === 1;
  }

  insertMany(readings) {
    if (!Array.isArray(readings)) {
      throw new TypeError('readings must be an array');
    }

    let inserted = 0;
    this.database.exec('BEGIN IMMEDIATE');
    try {
      for (const reading of readings) {
        if (reading === null || typeof reading !== 'object' || Array.isArray(reading)) {
          throw new TypeError('each reading must be an object');
        }

        const eventId = requiredString(reading.eventId, 'eventId');
        const deviceId = requiredString(reading.deviceId, 'deviceId');
        const observedAt = normalizeTimestamp(reading.observedAt);
        const value = serializeValue(reading.value);
        const receivedAt = new Date().toISOString();
        inserted += Number(this.insertStatement.run(
          eventId,
          deviceId,
          observedAt,
          value,
          receivedAt,
        ).changes);
      }
      this.database.exec('COMMIT');
    } catch (error) {
      this.database.exec('ROLLBACK');
      throw error;
    }

    return { inserted, duplicates: readings.length - inserted };
  }

  get(eventId) {
    const row = this.getStatement.get(requiredString(eventId, 'eventId'));
    return row ? this.toReading(row) : null;
  }

  list({ deviceId, from, to, limit = 100 } = {}) {
    if (!Number.isInteger(limit) || limit < 1 || limit > 1000) {
      throw new RangeError('limit must be an integer between 1 and 1000');
    }

    const conditions = [];
    const parameters = [];
    if (deviceId !== undefined) {
      conditions.push('device_id = ?');
      parameters.push(requiredString(deviceId, 'deviceId'));
    }
    if (from !== undefined) {
      conditions.push('observed_at >= ?');
      parameters.push(normalizeTimestamp(from));
    }
    if (to !== undefined) {
      conditions.push('observed_at <= ?');
      parameters.push(normalizeTimestamp(to));
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = this.database.prepare(`
      SELECT event_id AS eventId, device_id AS deviceId, observed_at AS observedAt,
             value_json AS value, received_at AS receivedAt
      FROM sensor_readings ${where}
      ORDER BY observed_at ASC, id ASC
      LIMIT ?
    `).all(...parameters, limit);
    return rows.map((row) => this.toReading(row));
  }

  close() {
    this.database.close();
  }

  toReading(row) {
    return {
      eventId: row.eventId,
      deviceId: row.deviceId,
      observedAt: row.observedAt,
      value: JSON.parse(row.value),
      receivedAt: row.receivedAt,
    };
  }
}

module.exports = { SensorStore };
