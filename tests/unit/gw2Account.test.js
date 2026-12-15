"use strict";
const { checkKey, listMyGuilds, subtoken } = require("../../src/main/gw2Account");

const json = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
function route(map) {
  return jest.fn(async (url, init) => {
    const u = new URL(url);
    const hit = map[u.pathname];
    if (!hit) return json(404, {});
    return typeof hit === "function" ? hit(u, init) : hit;
  });
}

describe("checkKey", () => {
  test("ok with the account name when tokeninfo lists account", async () => {
    const f = route({
      "/v2/tokeninfo": json(200, { permissions: ["account", "guilds"] }),
      "/v2/account": json(200, { name: "Morph.1234" }),
    });
    await expect(checkKey("KEY", f)).resolves.toEqual({ ok: true, accountName: "Morph.1234" });
    expect(f.mock.calls[0][1].headers.Authorization).toBe("Bearer KEY");
  });
  test("refuses a key without the account permission", async () => {
    const f = route({ "/v2/tokeninfo": json(200, { permissions: ["guilds"] }) });
    await expect(checkKey("KEY", f)).resolves.toEqual({ ok: false, reason: "no_account_permission" });
  });
  test("refused when GW2 rejects the key", async () => {
    const f = route({ "/v2/tokeninfo": json(403, {}) });
    await expect(checkKey("KEY", f)).resolves.toEqual({ ok: false, reason: "refused" });
  });
  test("unavailable on network failure or 5xx", async () => {
    await expect(checkKey("K", jest.fn(async () => { throw new Error("down"); }))).resolves.toEqual({ ok: false, reason: "unavailable" });
    await expect(checkKey("K", route({ "/v2/tokeninfo": json(503, {}) }))).resolves.toEqual({ ok: false, reason: "unavailable" });
  });
});

describe("listMyGuilds", () => {
  test("maps ids to name and tag", async () => {
    const f = route({
      "/v2/account": json(200, { name: "Morph.1234", guilds: ["AAA", "BBB"] }),
      "/v2/guild/AAA": json(200, { id: "AAA", name: "Alpha", tag: "AL" }),
      "/v2/guild/BBB": json(200, { id: "BBB", name: "Beta", tag: "BE" }),
    });
    await expect(listMyGuilds("KEY", f)).resolves.toEqual([
      { id: "AAA", name: "Alpha", tag: "AL" }, { id: "BBB", name: "Beta", tag: "BE" },
    ]);
  });
  test("no guilds gives an empty list", async () => {
    const f = route({ "/v2/account": json(200, { name: "M" }) });
    await expect(listMyGuilds("KEY", f)).resolves.toEqual([]);
  });
});

describe("subtoken", () => {
  test("asks for account permission, expiring in about five minutes", async () => {
    const f = route({ "/v2/createsubtoken": json(200, { subtoken: "SUB" }) });
    await expect(subtoken("KEY", f)).resolves.toBe("SUB");
    const u = new URL(f.mock.calls[0][0]);
    expect(u.searchParams.get("permissions")).toBe("account");
    const ms = Date.parse(u.searchParams.get("expire")) - Date.now();
    expect(ms).toBeGreaterThan(4 * 60_000);
    expect(ms).toBeLessThanOrEqual(5 * 60_000);
    expect(f.mock.calls[0][1].headers.Authorization).toBe("Bearer KEY");
  });
  test("throws when GW2 refuses", async () => {
    await expect(subtoken("KEY", route({ "/v2/createsubtoken": json(401, {}) }))).rejects.toThrow(/refused/i);
    await expect(subtoken("KEY", route({ "/v2/createsubtoken": json(403, {}) }))).rejects.toThrow(/refused/i);
  });
  test("a GW2 outage isn't blamed on the key", async () => {
    const outage = /^The Guild Wars 2 API isn't answering\. Try again shortly\.$/;
    await expect(subtoken("KEY", route({ "/v2/createsubtoken": json(503, {}) }))).rejects.toThrow(outage);
    await expect(subtoken("KEY", route({ "/v2/createsubtoken": json(500, {}) }))).rejects.toThrow(outage);
    await expect(subtoken("KEY", jest.fn(async () => { throw new Error("down"); }))).rejects.toThrow(outage);
    const unreadable = jest.fn(async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError("bad"); } }));
    await expect(subtoken("KEY", unreadable)).rejects.toThrow(outage);
  });
});
