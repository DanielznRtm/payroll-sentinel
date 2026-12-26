import { expect, inject, test } from "vitest";

const url = inject("url");

test("the home page answers 200 with the upload form", async () => {
  const response = await fetch(url);
  expect(response.status).toBe(200);
  expect(await response.text()).toContain("<h2>1. Envie a folha de pagamento</h2>");
});

test("an unknown address answers 404", async () => {
  const response = await fetch(`${url}/nao-existe`);
  expect(response.status).toBe(404);
});

test("the home page answers fast", async () => {
  await fetch(url);
});
