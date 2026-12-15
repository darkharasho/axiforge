"use strict";
const { checkKey, listMyGuilds } = require("../../src/main/gw2Account");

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
  test("a guild the API won't describe is left out", async () => {
    const f = route({
      "/v2/account": json(200, { name: "M", guilds: ["AAA", "BBB"] }),
      "/v2/guild/AAA": json(503, {}),
      "/v2/guild/BBB": json(200, { id: "BBB", name: "Beta", tag: "BE" }),
    });
    await expect(listMyGuilds("KEY", f)).resolves.toEqual([{ id: "BBB", name: "Beta", tag: "BE" }]);
  });
  test("no guilds gives an empty list", async () => {
    const f = route({ "/v2/account": json(200, { name: "M" }) });
    await expect(listMyGuilds("KEY", f)).resolves.toEqual([]);
  });
});
