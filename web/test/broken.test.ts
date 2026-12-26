import { expect, inject, test, vi } from "vitest";

const url = inject("url");

test("on purpose: an unused variable", async () => {
  const unused = 1;
  expect((await fetch(url)).status).toBe(200);
});

test("on purpose: a mock", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response("fake"));
  expect(await (await fetch(url)).text()).toBe("fake");
});

test("on purpose: an expect that never runs", async () => {
  const links = (await (await fetch(url)).text()).match(/no-such-text/g) ?? [];
  for (const link of links) expect(link).toBe("no-such-text");
});
