import { describe, it, expect, beforeEach } from "vitest";
import { POST } from "../+server.js";
import { analytics } from "#lib/server/state.js";
import { resetAnalytics } from "#lib/server/services/analytics/buffer.js";

const PC = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0";
const lot = {
  v: "6f1c2b4e-8d3a-4c5b-9e7f-1a2b3c4d5e6f",
  s: "7a2d3c5f-9e4b-4d6c-8f80-2b3c4d5e6f70",
  e: [{ n: "page_vue", p: "/salon", d: 0 }],
};

const post = (body, headers = {}) =>
  POST({
    request: new Request("http://x/api/e", {
      method: "POST",
      body,
      headers: {
        "content-type": "application/json",
        "user-agent": PC,
        "x-real-ip": "203.0.113.9",
        ...headers,
      },
    }),
  });

beforeEach(() => resetAnalytics());

describe("POST /api/e", () => {
  it("204 tout de suite, le lot part dans le tampon", async () => {
    const res = await post(JSON.stringify(lot));
    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
    expect(analytics.queue).toHaveLength(1);
  });

  it("entrées hostiles : toujours 204, rien en tampon", async () => {
    for (const body of ["", "{", "null", "[1,2]", JSON.stringify({ e: [] })]) {
      expect((await post(body)).status).toBe(204);
    }
    const gros = JSON.stringify({ ...lot, x: "a".repeat(20_000) });
    expect((await post(gros)).status).toBe(204);
    expect(
      (await post(JSON.stringify(lot), { "content-length": "999999" })).status,
    ).toBe(204);
    expect(analytics.queue).toEqual([]);
  });
});
