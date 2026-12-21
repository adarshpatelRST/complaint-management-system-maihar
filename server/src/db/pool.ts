import { Pool, QueryResultRow } from 'pg';
import { env } from '../config/env.js';

function resolveConnectionOptions() {
  let connectionString = env.databaseUrl;
  let useSsl = env.pgSsl;

  try {
    const parsed = new URL(env.databaseUrl);
    const sslMode = parsed.searchParams.get('sslmode');
    if (parsed.searchParams.get('sslrootcert') === 'system') {
      // Node-pg interprets sslrootcert as a local file path; strip "system" and use Node TLS.
      parsed.searchParams.delete('sslrootcert');
      useSsl = true;
    }
    if (sslMode) {
      if (sslMode !== 'disable') {
        useSsl = true;
      }
      parsed.searchParams.delete('sslmode');
    }
    connectionString = parsed.toString();
  } catch {
    // Fall back to raw connection string
  }

  return {
    connectionString,
    ssl: useSsl ? { rejectUnauthorized: false } : undefined,
  };
}

const connOpts = resolveConnectionOptions();

export const pool = new Pool({
  connectionString: connOpts.connectionString,
  ssl: connOpts.ssl,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

pool.on('error', (err) => {
  console.error('[PostgreSQL Pool Error]', err);
});

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
) {
  return pool.query<T>(text, params);
}
