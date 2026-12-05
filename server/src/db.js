// Database access for DeliGo.
// Every write goes through a Milestone 2 stored procedure (exec). Reads use the Milestone 2
// views/functions or the read-only team helpers (t_*). All values are sent as typed parameters:
// no SQL is ever built from user input.
import sql from 'mssql';

const env = process.env;

const config = {
  server: env.DB_SERVER || 'localhost',
  port: Number(env.DB_PORT || 1433),
  database: env.DB_NAME || 'DeliGo',
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  options: {
    encrypt: env.DB_ENCRYPT !== 'false',            // Azure SQL requires TLS
    trustServerCertificate: env.DB_TRUST_CERT === 'true',
    instanceName: env.DB_INSTANCE || undefined,
    useUTC: true,
    enableArithAbort: true,
  },
  connectionTimeout: 30000,
  requestTimeout: 30000,
  pool: {
    max: 5,
    min: 0,
    // Close idle connections quickly: an open connection keeps the Azure free database awake
    // and burns its monthly allowance.
    idleTimeoutMillis: 60000,
  },
};

let poolPromise = null;

function getPool() {
  if (!poolPromise) {
    poolPromise = new sql.ConnectionPool(config).connect().catch((err) => {
      poolPromise = null;
      throw err;
    });
  }
  return poolPromise;
}

// Errors that mean "the database is waking up or briefly unreachable": retry them.
const TRANSIENT = new Set([40613, 40197, 40501, 49918, 49919, 49920, 4060, 10928, 10929, 233, 64]);
function isTransient(err) {
  if (!err) return false;
  if (TRANSIENT.has(err.number) || TRANSIENT.has(err.originalError?.info?.number)) return true;
  return ['ESOCKET', 'ETIMEOUT', 'ECONNCLOSED', 'ECONNRESET', 'ELOGIN'].includes(err.code) &&
    !/Login failed for user/i.test(err.message || '');
}

async function withRetry(fn) {
  const delays = [1500, 3000, 5000, 8000, 12000, 15000, 15000];
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn(await getPool());
    } catch (err) {
      if (!isTransient(err) || attempt >= delays.length) throw err;
      if (['ESOCKET', 'ECONNCLOSED', 'ECONNRESET'].includes(err.code)) {
        try { (await poolPromise)?.close(); } catch { /* ignore */ }
        poolPromise = null;
      }
      await new Promise((r) => setTimeout(r, delays[attempt]));
    }
  }
}

// ---- Parameter helpers -------------------------------------------------------------------
// p('name', T.Int, value)  -> one typed parameter
export const T = {
  Int: sql.Int,
  Bit: sql.Bit,
  Money: sql.Decimal(10, 2),
  VarChar: (n) => sql.VarChar(n),
  Char: (n) => sql.Char(n),
  Date: sql.Date,
  Time: sql.Time(0),
};

export const p = (name, type, value) => ({ name, type, value });

function toSqlValue(type, value) {
  if (value === undefined || value === null || value === '') return null;
  if (type === T.Date) {
    const [y, m, d] = String(value).slice(0, 10).split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  }
  if (type === T.Time) {
    const [h, mi] = String(value).split(':').map(Number);
    return new Date(Date.UTC(1970, 0, 1, h, mi || 0, 0));
  }
  return value;
}

function bind(request, params = []) {
  for (const { name, type, value } of params) request.input(name, type, toSqlValue(type, value));
  return request;
}

// ---- Result shaping ----------------------------------------------------------------------
// The database clock: Azure SQL runs on UTC, a local SQL Server in Cairo runs on Cairo time.
// All DATETIME values are returned as Cairo wall-clock strings "YYYY-MM-DDTHH:mm:ss".
const DB_CLOCK_UTC = (env.DB_CLOCK || 'utc') === 'utc';
const cairoFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
const pad = (n) => String(n).padStart(2, '0');

export function formatDateTime(d) {
  if (!DB_CLOCK_UTC) {
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T` +
      `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
  }
  const parts = Object.fromEntries(cairoFmt.formatToParts(d).map((x) => [x.type, x.value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}`;
}

/** The current Cairo wall-clock time, in the same format as the values above. */
export function cairoNow() {
  const parts = Object.fromEntries(cairoFmt.formatToParts(new Date()).map((x) => [x.type, x.value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}`;
}

function shapeRows(recordset) {
  if (!recordset) return [];
  const cols = recordset.columns || {};
  const kinds = {};
  for (const [name, col] of Object.entries(cols)) {
    const t = col.type;
    kinds[name] = t === sql.Date ? 'date' : t === sql.Time ? 'time'
      : (t === sql.DateTime || t === sql.DateTime2 || t === sql.SmallDateTime) ? 'datetime' : null;
  }
  return recordset.map((row) => {
    const out = {};
    for (const [k, v] of Object.entries(row)) {
      if (v instanceof Date) {
        const kind = kinds[k];
        if (kind === 'date') out[k] = v.toISOString().slice(0, 10);
        else if (kind === 'time') out[k] = v.toISOString().slice(11, 16);
        else out[k] = formatDateTime(v);
      } else if (typeof v === 'boolean') out[k] = v;
      else out[k] = v;
    }
    return out;
  });
}

// ---- Public API --------------------------------------------------------------------------

/** Execute a stored procedure. Returns { rc, rows, recordsets, output }. */
export async function exec(procName, params = [], outputs = []) {
  return withRetry(async (pool) => {
    const req = bind(pool.request(), params);
    for (const o of outputs) req.output(o.name, o.type);
    const r = await req.execute(procName);
    return {
      rc: r.returnValue,
      rows: shapeRows(r.recordset),
      recordsets: (r.recordsets || []).map(shapeRows),
      output: r.output || {},
    };
  });
}

/** Run a fixed, parameterised SELECT (views, table-valued and scalar functions). */
export async function query(text, params = []) {
  return withRetry(async (pool) => {
    const r = await bind(pool.request(), params).query(text);
    return shapeRows(r.recordset);
  });
}

export async function one(text, params = []) {
  const rows = await query(text, params);
  return rows[0] ?? null;
}

/** Run several procedure calls atomically (e.g. change a cart quantity = Remove + Add). */
export async function transaction(work) {
  return withRetry(async (pool) => {
    const tx = new sql.Transaction(pool);
    await tx.begin();
    try {
      const run = async (procName, params = []) => {
        const r = await bind(new sql.Request(tx), params).execute(procName);
        return { rc: r.returnValue, rows: shapeRows(r.recordset) };
      };
      const result = await work(run);
      if (result && result.rollback) await tx.rollback();
      else await tx.commit();
      return result;
    } catch (err) {
      try { await tx.rollback(); } catch { /* already rolled back */ }
      throw err;
    }
  });
}

export async function ping() {
  return withRetry(async (pool) => {
    const r = await pool.request().query('SELECT 1 AS ok');
    return r.recordset[0].ok === 1;
  });
}

export { sql };
