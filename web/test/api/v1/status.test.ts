import { Client } from "pg";
import { expect, inject, test } from "vitest";

const status = () => fetch(`${inject("url")}/api/v1/status`);

test("GET /api/v1/status answers with the current time and the database numbers", async () => {
  const before = Date.now();
  const response = await status();
  expect(response.status).toBe(200);
  const { updated_at, dependencies } = await response.json();

  const time = Date.parse(updated_at);
  expect(new Date(time).toISOString()).toBe(updated_at);
  expect(time).toBeGreaterThanOrEqual(before);
  expect(time).toBeLessThanOrEqual(Date.now());

  // The expected values come from the database itself.
  const client = new Client();
  await client.connect();
  try {
    const { rows } = await client.query("SHOW max_connections");
    expect(dependencies.database.max_connections).toBe(Number(rows[0].max_connections));
    const version = await client.query("SHOW server_version");
    expect(version.rows[0].server_version.split(" ")[0]).toBe(dependencies.database.version);

    // This test now holds one connection, and the route opens its own.
    const { opened_connections } = (await (await status()).json()).dependencies.database;
    expect(opened_connections).toBeGreaterThanOrEqual(2);
  } finally {
    await client.end();
  }
});
