import { connection } from "next/server";
import { Client } from "pg";

const QUERY = `
  SELECT split_part(current_setting('server_version'), ' ', 1) AS version,
         current_setting('max_connections')::int AS max_connections,
         (SELECT count(*)::int FROM pg_stat_activity WHERE datname = current_database()) AS opened_connections`;

// DATABASE_URL (Neon, on Vercel) wins over the PG* variables, which pg reads by itself (local database).
// It uses SSL and checks the certificate, unless the URL has its own sslmode.
function hosted() {
  const connectionString = process.env.DATABASE_URL;
  return connectionString ? { connectionString, ssl: true } : {};
}

export async function GET() {
  await connection(); // answer each request, never at build time
  const updated_at = new Date().toISOString();
  const client = new Client({ connectionTimeoutMillis: 5000, ...hosted() });
  try {
    await client.connect();
    const { rows } = await client.query(QUERY);
    return Response.json({ updated_at, dependencies: { database: rows[0] } });
  } catch (error) {
    console.error(error); // the details stay in the server log
    return Response.json({ updated_at, error: "The database is unavailable." }, { status: 503 });
  } finally {
    await client.end();
  }
}
