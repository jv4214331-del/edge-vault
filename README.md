# edge-vault

Offline-first SQLite storage for IoT sensor readings. It uses Node.js's built-in
`node:sqlite` module and requires Node.js 22.13 or newer; no network or external
database is required.

```js
const { SensorStore } = require('./');

const store = new SensorStore('./data/readings.sqlite');
const result = store.insertMany([
  {
    eventId: 'device-7:reading-42',
    deviceId: 'device-7',
    observedAt: new Date().toISOString(),
    value: { temperature: 21.5, humidity: 48 },
  },
]);

console.log(result); // { inserted: 1, duplicates: 0 }
console.log(store.list({ deviceId: 'device-7' }));
store.close();
```

`eventId` is the caller-provided idempotency key. A repeated key is ignored,
including on later process restarts. `insertMany` validates and commits the
entire batch in one SQLite transaction; if any reading is invalid, none of the
batch is stored. Readings are ordered by observation time, and `list` accepts
`deviceId`, inclusive `from`/`to` dates, and a `limit` from 1 to 1000.
File-backed databases use WAL journaling, a 5-second busy timeout, and full
synchronous writes for durable local storage.

Run the tests with `npm test`.