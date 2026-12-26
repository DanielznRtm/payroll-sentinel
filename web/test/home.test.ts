import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { afterAll, beforeAll, expect, test } from "vitest";

// Tests the real production build over HTTP: `npm test` runs `next build` first.
let server: ChildProcess;
let url: string;

beforeAll(async () => {
  // Port 0: the system picks a free port, so the test never talks to another server.
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "0"], {
    env: { ...process.env, NODE_ENV: "production" }, // Vitest sets it to "test"
    stdio: ["ignore", "pipe", "inherit"],
  });
  url = await new Promise((resolve, reject) => {
    let output = "";
    server.stdout!.on("data", (chunk) => {
      output += chunk;
      const address = output.match(/http:\/\/localhost:\d+/);
      if (address && output.includes("Ready")) resolve(address[0]);
    });
    server.on("exit", (code) => reject(new Error(`next start stopped with code ${code}\n${output}`)));
  });
}, 30_000);

afterAll(async () => {
  if (server.exitCode !== null) return; // it never started
  server.kill();
  await once(server, "exit");
});

test("the home page answers 200 with the upload form", async () => {
  const response = await fetch(url);
  expect(response.status).toBe(200);
  expect(await response.text()).toContain("<h2>1. Envie a folha de pagamento</h2>");
});

test("an unknown address answers 404", async () => {
  const response = await fetch(`${url}/nao-existe`);
  expect(response.status).toBe(404);
});
