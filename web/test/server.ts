import { spawn } from "node:child_process";
import { once } from "node:events";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    url: string;
  }
}

/** Starts the production build once for all tests, with the local database, and stops it at the end. */
export default async function setup(project: TestProject) {
  process.loadEnvFile(".env.development"); // `next start` does not read this file
  // Port 0: the system picks a free port, so the tests never talk to another server.
  const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "0"], {
    env: { ...process.env, NODE_ENV: "production" }, // Vitest sets it to "test"
    stdio: ["ignore", "pipe", "inherit"],
  });
  const url = await new Promise<string>((resolve, reject) => {
    let output = "";
    server.stdout.on("data", (chunk) => {
      output += chunk;
      const address = output.match(/http:\/\/localhost:\d+/);
      if (address && output.includes("Ready")) resolve(address[0]);
    });
    server.on("exit", (code) => reject(new Error(`next start stopped with code ${code}\n${output}`)));
  });
  project.provide("url", url);

  return async function teardown() {
    if (server.exitCode !== null) return;
    server.kill();
    await once(server, "exit");
  };
}
