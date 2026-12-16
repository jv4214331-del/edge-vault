import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function openVault(path) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS samples (
      time INTEGER PRIMARY KEY, ph REAL NOT NULL, ec REAL NOT NULL, temp REAL NOT NULL
    ) STRICT`);
  const get = db.prepare('SELECT * FROM samples WHERE time=?');
  const add = db.prepare('INSERT INTO samples VALUES (?,?,?,?)');
  return {
    close: () => db.close(),
    export: (since = 0) => {
      if (!Number.isSafeInteger(since) || since < 0) throw Error('Invalid timestamp');
      return db.prepare('SELECT * FROM samples WHERE time>=? ORDER BY time').all(since);
    },
    ingest(rows) {
      if (!Array.isArray(rows)) throw Error('Expected an array');
      db.exec('BEGIN IMMEDIATE');
      let inserted = 0;
      try {
        for (const [index, {time, ph, ec, temp}] of rows.entries()) {
          if (!Number.isSafeInteger(time) || time < 0 || time > 253402300799 ||
              ![ph, ec, temp].every(Number.isFinite) || ph < 0 || ph > 14 || ec < 0)
            throw Error('Invalid sample at index ' + index);
          const old = get.get(time);
          if (old) {
            if (old.ph !== ph || old.ec !== ec || old.temp !== temp)
              throw Error('Conflicting sample at ' + time);
            continue;
          }
          add.run(time, ph, ec, temp);
          inserted++;
        }
        db.exec('COMMIT');
        return {inserted, duplicates: rows.length - inserted};
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    }
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [cmd, path, arg] = process.argv.slice(2);
  if (!path || !['import','export'].includes(cmd) || (cmd==='import' && !arg))
    throw Error('Usage: node vault.mjs import DB FILE.json | export DB [since]');
  const vault = openVault(path);
  try {
    const result = cmd === 'import' ? vault.ingest(JSON.parse(readFileSync(arg,'utf8')))
                                    : vault.export(Number(arg ?? 0));
    console.log(JSON.stringify(result, null, 2));
  } finally { vault.close(); }
}
