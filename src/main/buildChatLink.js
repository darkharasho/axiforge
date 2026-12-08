/**
 * Parse a legend string like "Legend7" to its numeric code (7).
 * Returns undefined if empty or unparseable.
 */
function parseLegendCode(legendStr) {
  if (!legendStr) return undefined;
  const match = legendStr.match(/^Legend(\d+)$/i);
  return match ? Number(match[1]) : undefined;
}

// Revenant skill slots use a FIXED set of palette IDs regardless of legend —
// the active legend is what determines which concrete skill each palette shows
// in-game. GW2's API never maps legend skills (e.g. Enchanted Daggers 26937)
// into Revenant's skills_by_palette, so passing the skill IDs makes gw2buildlink
// throw "Skill <id> is not available for profession Revenant" (no link at all),
// while leaving the slots empty drops the skills from the imported build — both
// were issue #283. These are the only heal/utility/elite palettes Revenant
// exposes; the utility order is canonical.
// Source: https://wiki.guildwars2.com/wiki/Chat_link_format/skill_palette_table
const REVENANT_HEAL_PALETTE = 4572;
const REVENANT_UTILITY_PALETTES = [4564, 4614, 4651];
const REVENANT_ELITE_PALETTE = 4554;

function revenantPaletteSkillSet(hasActiveLegend) {
  if (!hasActiveLegend) {
    return { heal: undefined, utilities: [undefined, undefined, undefined], elite: undefined };
  }
  return {
    heal: REVENANT_HEAL_PALETTE,
    utilities: [...REVENANT_UTILITY_PALETTES],
    elite: REVENANT_ELITE_PALETTE,
  };
}

/**
 * Map an axiforge build object to gw2buildlink's BuildTemplateInput.
 */
function mapBuildToTemplateInput(build) {
  // Specializations — always pad to exactly 3.
  const specs = Array.isArray(build.specializations) ? build.specializations : [];
  const specializations = [];
  for (let i = 0; i < 3; i++) {
    const spec = specs[i];
    // An open trait line arrives as `id: 0` (serializeEditorToBuild coalesces a
    // missing selection to 0) or `id: ""` from an import — not just as null. A
    // real specialization id is always a positive integer, so anything that is
    // not one IS an empty line. Passing 0 through made gw2buildlink fetch
    // /v2/specializations/0, a 404 that rejected the whole encode and left the
    // user with no chat code at all. Trait ids are NOT filtered this way: 0 is a
    // legitimate "no major trait picked" value the encoder understands.
    const specId = Number(spec?.id);
    if (!spec || !Number.isFinite(specId) || specId <= 0) {
      specializations.push({ id: null });
    } else {
      specializations.push({
        id: specId,
        traits: [
          spec.majorChoices?.[1] != null ? Number(spec.majorChoices[1]) : undefined,
          spec.majorChoices?.[2] != null ? Number(spec.majorChoices[2]) : undefined,
          spec.majorChoices?.[3] != null ? Number(spec.majorChoices[3]) : undefined,
        ],
      });
    }
  }

  // Skills — extract IDs from skill objects.
  const mapSkillSet = (skillData) => {
    if (!skillData) return { heal: undefined, utilities: [undefined, undefined, undefined], elite: undefined };
    const utilities = Array.isArray(skillData.utility)
      ? skillData.utility.slice(0, 3).map((s) => (s?.id != null ? Number(s.id) : undefined))
      : [undefined, undefined, undefined];
    while (utilities.length < 3) utilities.push(undefined);
    return {
      heal: skillData.heal?.id != null ? Number(skillData.heal.id) : undefined,
      utilities,
      elite: skillData.elite?.id != null ? Number(skillData.elite.id) : undefined,
    };
  };

  const profLower = (build.profession || "").toLowerCase();
  const isRevenant = profLower === "revenant";
  const legends = build.selectedLegends || ["", ""];
  const uwLegends = build.selectedUnderwaterLegends || ["", ""];

  // For Revenant, fill the skill slots with the fixed legend palettes (see
  // REVENANT_* constants above) for whichever environment has an active legend.
  // For every other profession, map the build's selected skill IDs as usual.
  const skills = isRevenant
    ? {
        terrestrial: revenantPaletteSkillSet(parseLegendCode(legends[0]) !== undefined),
        aquatic: revenantPaletteSkillSet(parseLegendCode(uwLegends[0]) !== undefined),
      }
    : {
        terrestrial: mapSkillSet(build.skills),
        aquatic: mapSkillSet(build.underwaterSkills),
      };

  // Weapons — flatten object to array, filter empties.
  const weaponSlots = ["mainhand1", "offhand1", "mainhand2", "offhand2", "aquatic1", "aquatic2"];
  const KNOWN_WEAPONS = new Set([
    "axe","longbow","dagger","focus","greatsword","hammer","mace","pistol",
    "rifle","scepter","shield","staff","sword","torch","warhorn","shortbow","spear",
  ]);
  const weapons = weaponSlots
    .map((slot) => build.equipment?.weapons?.[slot])
    .filter((w) => w && typeof w === "string" && w.trim() !== "")
    .map((w) => w.toLowerCase())
    .filter((w) => KNOWN_WEAPONS.has(w));

  // Revenant legends — only for Revenant profession.
  let revenantLegends;
  let revenantInactiveSkills;
  if (isRevenant) {
    revenantLegends = [
      parseLegendCode(legends[0]),
      parseLegendCode(legends[1]),
      parseLegendCode(uwLegends[0]),
      parseLegendCode(uwLegends[1]),
    ];
    // The inactive legend's 3 utility palettes (terrestrial then aquatic) are
    // stored in the profession-specific bytes so utilities keep their order
    // across a legend swap. Same fixed palettes; only present when a second
    // legend is slotted for that environment.
    const inactiveUtils = (hasSecondLegend) =>
      hasSecondLegend ? [...REVENANT_UTILITY_PALETTES] : [undefined, undefined, undefined];
    revenantInactiveSkills = [
      ...inactiveUtils(parseLegendCode(legends[1]) !== undefined),
      ...inactiveUtils(parseLegendCode(uwLegends[1]) !== undefined),
    ];
  }

  // Ranger pets — only for Ranger profession.
  let rangerPets;
  if (profLower === "ranger") {
    const pets = build.selectedPets || {};
    rangerPets = [
      Number(pets.terrestrial1) || undefined,
      Number(pets.terrestrial2) || undefined,
      Number(pets.aquatic1) || undefined,
      Number(pets.aquatic2) || undefined,
    ];
  }

  return {
    profession: build.profession || "",
    specializations,
    skills,
    weapons: weapons.length > 0 ? weapons : undefined,
    revenantLegends,
    revenantInactiveSkills,
    rangerPets,
  };
}

// gw2buildlink hardcodes this root and offers no way to change it, so every GW2 API
// request on the chat-link path — theirs and ours — is written against it and
// rerouted in rateLimitedFetch below.
const GW2_API_BASE = "https://api.guildwars2.com/v2";

// GW2_API_ROOT points the whole app at another API (the e2e mock server, an offline
// run); src/main/gw2Data/fetch.js honours it for catalog data and this path has to
// agree. Read per request rather than at load, and guarded, because the web bundle
// runs this module where `process` does not exist.
function gw2ApiRootOverride() {
  const root = typeof process !== "undefined" && process.env ? process.env.GW2_API_ROOT : "";
  return root ? root.replace(/\/+$/, "") : null;
}

// Wrap global fetch with 429 retry handling for gw2buildlink's DefaultGw2ApiClient,
// which makes direct fetch() calls without rate-limit awareness.
const _origFetch = globalThis.fetch;
let _fetchPatched = false;
function patchFetchFor429() {
  if (_fetchPatched) return;
  _fetchPatched = true;
  globalThis.fetch = async function rateLimitedFetch(url, opts) {
    const urlStr = typeof url === "string" ? url : url && url.url;
    const isGw2 = typeof urlStr === "string" && urlStr.includes("api.guildwars2.com");
    if (!isGw2) return _origFetch(url, opts);
    // Baked mode (web/Worker): a host installs __GW2_BAKED_FETCH__ to answer GW2
    // API requests from static data — no live call (Cloudflare IPs 429; browser
    // calls are fragile). Desktop leaves it unset and uses the live API below.
    const baked = globalThis.__GW2_BAKED_FETCH__;
    if (typeof baked === "function") {
      const res = await baked(urlStr);
      if (res) return res;
    }
    const root = gw2ApiRootOverride();
    if (root && typeof url === "string" && url.startsWith(GW2_API_BASE)) url = root + url.slice(GW2_API_BASE.length);
    for (let attempt = 0; attempt < 4; attempt++) {
      const res = await _origFetch(url, opts);
      if (res.status !== 429) return res;
      const wait = 1000 * Math.pow(2, attempt); // 1s, 2s, 4s, 8s
      await new Promise((r) => setTimeout(r, wait));
    }
    return _origFetch(url, opts); // final attempt — let it throw if still 429
  };
}

// Resolve name + icon for a set of trait/skill ids via the GW2 API (icons are the
// official render.guildwars2.com URLs — same source AxiForge uses everywhere).
// gw2buildlink's own helpers drop the icon, so we fetch directly here.
async function fetchNameIcons(kind, ids) {
  const map = new Map();
  const unique = [...new Set(ids.filter((n) => Number.isFinite(n) && n > 0))];
  if (unique.length === 0) return map;
  try {
    for (let i = 0; i < unique.length; i += 150) {
      const chunk = unique.slice(i, i + 150);
      const res = await globalThis.fetch(
        `${GW2_API_BASE}/${kind}?ids=${chunk.join(",")}&lang=en&v=latest`
      );
      if (!res.ok) continue;
      const arr = await res.json();
      for (const e of arr) map.set(e.id, { id: e.id, name: e.name, icon: e.icon || null });
    }
  } catch {
    /* network/parse failure → callers fall back to id-only data */
  }
  return map;
}

// Revenant legends by id ("Legend3" → { heal, utilities, elite, … }) from
// /v2/legends. Empty map on failure; callers leave the skill slots empty.
async function fetchLegends(ids) {
  const map = new Map();
  const unique = [...new Set(ids.filter((id) => typeof id === "string" && id))];
  if (unique.length === 0) return map;
  try {
    const res = await globalThis.fetch(`${GW2_API_BASE}/legends?ids=${unique.join(",")}&v=latest`);
    if (!res.ok) return map;
    for (const legend of await res.json()) map.set(legend.id, legend);
  } catch {
    /* network/parse failure → empty slots */
  }
  return map;
}

// The 5 weapon skills (slots 1-5) for an equipped weapon set, with name + icon.
// weaponTypes is the set's [mainhand, offhand] (offhand may be undefined / a 2H).
async function resolveWeaponSkills(professionId, weaponTypes) {
  const types = weaponTypes.filter(Boolean);
  if (types.length === 0) return [];
  const slotNum = { Weapon_1: 1, Weapon_2: 2, Weapon_3: 3, Weapon_4: 4, Weapon_5: 5 };
  try {
    const res = await globalThis.fetch(
      `${GW2_API_BASE}/professions/${encodeURIComponent(professionId)}?v=latest`
    );
    if (!res.ok) return [];
    const prof = await res.json();
    const bySlot = {};
    for (const wt of types) {
      const w = prof.weapons?.[wt];
      for (const sk of w?.skills ?? []) {
        const n = slotNum[sk.slot];
        if (n && !bySlot[n]) bySlot[n] = sk.id; // mainhand fills 1-3, offhand 4-5
      }
    }
    const ids = [1, 2, 3, 4, 5].map((n) => bySlot[n]).filter(Boolean);
    const info = await fetchNameIcons("skills", ids);
    return ids.map((id) => info.get(id)).filter(Boolean);
  } catch {
    return [];
  }
}

// Singleton API client — profession/spec/skill data cached across all calls in the session.
let _gw2Api = null;
async function getApi() {
  if (!_gw2Api) {
    try {
      patchFetchFor429();
      const { DefaultGw2ApiClient } = await import("gw2buildlink");
      _gw2Api = new DefaultGw2ApiClient();
    } catch (err) {
      // Surface a silent import/fetch failure instead of hanging the decode.
      console.error("[buildChatLink] gw2buildlink client init failed:", err?.message || err);
      throw err;
    }
  }
  return _gw2Api;
}

// Result cache — keyed by buildId, invalidated when updatedAt changes.
const _cache = new Map(); // Map<buildId, { updatedAt: string, link: string, dropped: string[] }>

// Only a SAVED build record can be cached: the cache's whole invalidation signal
// is updatedAt, and serializeEditorToBuild() (what every copy button passes) emits
// no stamp at all. Caching that stored `updatedAt: undefined`, which then matched
// undefined on every later call — so the first link generated for a build id was
// handed back forever, however much the build had changed since.
function cacheableStamp(build) {
  return build && build.id && build.updatedAt ? build.updatedAt : null;
}

// ───────────────────────────── pre-flight id validation ─────────────────────────
// gw2buildlink resolves every id in a template against the GW2 API and rejects the
// WHOLE encode if any single lookup fails — so one dead id (a skill removed from the
// API, a hand-edited .axicode, a build saved on an older patch) produced no chat code
// at all instead of a code missing that one slot. We own the client the encoder uses,
// so resolve each id here first and drop only the ones that will not resolve. The
// encode then repeats those lookups against the same client's cache, so this costs
// no extra requests.
//
// The profession is deliberately NOT tolerated: a build template is a profession plus
// its slots, and there is nothing to encode without one.

// The status code of a failed gw2buildlink fetch, or null if the error was not one.
// Their message is `Failed to fetch <url>: <status> <statusText>`, and the status has
// to be read from after the URL — an id like /specializations/503 otherwise reads as
// a 503 and would turn a dead id into a hard failure.
function httpStatusFromError(message) {
  const match = /Failed to fetch\s+\S+:\s+(\d{3})\b/.exec(message);
  return match ? Number(match[1]) : null;
}

// A failed lookup is only safe to read as "this id is gone" when the API actually
// answered. On a dead network, an exhausted 429, or a 5xx, dropping the slot would
// hand back a quietly truncated build and call it success — so those are rethrown and
// surface to the user as a failure.
function rethrowIfTransient(err) {
  const message = String((err && err.message) || err || "");
  const status = httpStatusFromError(message);
  if (status !== null && (status === 408 || status === 425 || status === 429 || status >= 500)) {
    throw err;
  }
  if (/fetch failed|network|ENOTFOUND|ECONNRESET|ECONNREFUSED|ETIMEDOUT|socket hang up/i.test(message)) {
    throw err;
  }
}

// Keep `value` only if the api resolves it into a well-formed answer. Baked mode (the
// Worker) answers an unknown single id with HTTP 200 and a `null` body rather than a
// 404, so a miss can arrive as a shapeless value instead of a throw — hence isValid.
async function keepResolvable(value, label, resolve, isValid, drop) {
  if (value == null) return undefined;
  try {
    const resolved = await resolve();
    if (!isValid(resolved)) throw new Error(`Unresolvable ${label}`);
    return value;
  } catch (err) {
    rethrowIfTransient(err);
    drop(label);
    return undefined;
  }
}

// A trait line resolves as a unit, so try all three tiers together first and only fall
// back to probing tier by tier when that fails — one bad trait then costs its own tier
// rather than the whole line.
async function sanitizeTraits(api, spec, traits, drop) {
  const tiers = [traits?.[0], traits?.[1], traits?.[2]];
  try {
    await api.resolveTraitChoices(spec, tiers);
    return tiers;
  } catch (err) {
    rethrowIfTransient(err);
  }
  const kept = [undefined, undefined, undefined];
  for (let tier = 0; tier < 3; tier++) {
    if (tiers[tier] == null) continue;
    const probe = [undefined, undefined, undefined];
    probe[tier] = tiers[tier];
    kept[tier] = await keepResolvable(
      tiers[tier],
      `trait ${tiers[tier]} in ${spec.name || `specialization ${spec.id}`}`,
      () => api.resolveTraitChoices(spec, probe),
      (choices) => Array.isArray(choices),
      drop
    );
  }
  return kept;
}

// The ten skill slots, in the shape encodeBuildTemplate reads them back out of.
async function sanitizeSkills(api, professionId, skills, drop) {
  const out = {};
  for (const environment of ["terrestrial", "aquatic"]) {
    const set = skills?.[environment];
    const utilities = Array.isArray(set?.utilities) ? set.utilities : [];
    // A skill the environment forbids resolves to paletteId 0 rather than throwing,
    // which is the encoder's own way of saying "empty slot" — not a drop.
    const keep = (value, slot) =>
      keepResolvable(
        value,
        `${environment === "aquatic" ? "underwater " : ""}${slot} skill ${value}`,
        () => api.resolveSkillPalette(professionId, value, environment),
        (resolved) => resolved && resolved.paletteId != null,
        drop
      );
    out[environment] = {
      heal: await keep(set?.heal, "heal"),
      utilities: [
        await keep(utilities[0], "utility 1"),
        await keep(utilities[1], "utility 2"),
        await keep(utilities[2], "utility 3"),
      ],
      elite: await keep(set?.elite, "elite"),
    };
  }
  return out;
}

/**
 * Resolve every id in a template input and drop the ones the GW2 API cannot account
 * for, so a build carrying a dead id yields a link missing that slot instead of no
 * link at all.
 *
 * @returns {Promise<{ input: Object, dropped: string[] }>}
 */
async function sanitizeTemplateInput(input, api) {
  const dropped = [];
  const drop = (what) => dropped.push(what);

  // No profession, no template — this one is meant to propagate.
  const { id: professionId } = await api.resolveProfession(input.profession);

  const specializations = [];
  for (let i = 0; i < 3; i++) {
    const spec = (input.specializations || [])[i];
    if (!spec || spec.id == null) {
      specializations.push({ id: null });
      continue;
    }
    let resolved;
    try {
      resolved = await api.resolveSpecialization(spec.id);
      if (!resolved || resolved.id == null || !Array.isArray(resolved.major_traits)) {
        throw new Error(`Unknown specialization ${spec.id}`);
      }
    } catch (err) {
      rethrowIfTransient(err);
      drop(`specialization ${spec.id}`);
      specializations.push({ id: null });
      continue;
    }
    specializations.push({
      id: spec.id,
      traits: await sanitizeTraits(api, resolved, spec.traits, drop),
    });
  }

  const skills = await sanitizeSkills(api, professionId, input.skills, drop);

  let rangerPets;
  if (Array.isArray(input.rangerPets)) {
    rangerPets = [];
    for (const pet of input.rangerPets) {
      rangerPets.push(
        await keepResolvable(pet, `pet ${pet}`, () => api.resolvePet(pet), (r) => r && r.id != null, drop)
      );
    }
  }

  let revenantLegends;
  if (Array.isArray(input.revenantLegends)) {
    revenantLegends = [];
    for (const legend of input.revenantLegends) {
      revenantLegends.push(
        await keepResolvable(
          legend,
          `legend ${legend}`,
          () => api.resolveLegend(legend),
          (r) => r && r.code != null,
          drop
        )
      );
    }
  }

  let revenantInactiveSkills;
  if (Array.isArray(input.revenantInactiveSkills)) {
    revenantInactiveSkills = [];
    for (const palette of input.revenantInactiveSkills) {
      revenantInactiveSkills.push(
        await keepResolvable(
          palette,
          `inactive legend skill ${palette}`,
          () => api.resolveSkillPalette(professionId, palette, "terrestrial"),
          (r) => r && r.paletteId != null,
          drop
        )
      );
    }
  }

  const weapons = [];
  for (const weapon of input.weapons ?? []) {
    const kept = await keepResolvable(
      weapon,
      `weapon ${weapon}`,
      () => api.resolveWeapon(weapon),
      (r) => r && r.id != null,
      drop
    );
    if (kept != null) weapons.push(kept);
  }

  return {
    input: {
      ...input,
      specializations,
      skills,
      weapons: weapons.length > 0 ? weapons : undefined,
      rangerPets,
      revenantLegends,
      revenantInactiveSkills,
    },
    dropped,
  };
}

/**
 * Generate a GW2 in-game chat link for the given axiforge build, and say what had to be
 * left out of it. Returns instantly from cache if the build hasn't changed since last
 * generation.
 *
 * @param {Object} build — serialized axiforge build object
 * @param {Object} [deps] — test seam: `encode` replaces the gw2buildlink encoder and
 *   `api` the client the pre-flight validation resolves ids against.
 * @returns {Promise<{ link: string, dropped: string[] }>} `dropped` names every entry
 *   the GW2 API could not resolve, so the code is missing those slots.
 */
async function generateChatLinkReport(build, { encode, api } = {}) {
  const stamp = cacheableStamp(build);
  const cached = stamp ? _cache.get(build.id) : null;
  if (cached && cached.updatedAt === stamp) return { link: cached.link, dropped: cached.dropped };

  // One client for both passes, so validating an id and then encoding it is a single
  // request. A test supplying only `encode` has nothing to validate against.
  const client = api || (encode ? null : await getApi());

  let input = mapBuildToTemplateInput(build);
  let dropped = [];
  if (client) {
    const sanitized = await sanitizeTemplateInput(input, client);
    input = sanitized.input;
    dropped = sanitized.dropped;
    if (dropped.length > 0) {
      const n = dropped.length;
      console.warn(
        `[buildChatLink] chat code omits ${n} ${n === 1 ? "entry" : "entries"} the GW2 API could not resolve: ${dropped.join(", ")}`
      );
    }
  }

  const encodeTemplate =
    encode ||
    (async (templateInput) => {
      const { encodeBuildTemplate } = await import("gw2buildlink");
      return encodeBuildTemplate(templateInput, { api: client });
    });
  const link = await encodeTemplate(input);

  if (stamp) _cache.set(build.id, { updatedAt: stamp, link, dropped });
  return { link, dropped };
}

/**
 * Generate a GW2 in-game chat link string for the given axiforge build. For callers
 * that only need the code; the copy buttons use generateChatLinkReport so they can say
 * what the code is missing.
 */
async function generateChatLink(build, deps) {
  return (await generateChatLinkReport(build, deps)).link;
}

/**
 * Pre-generate chat links for a list of builds in the background.
 * Runs sequentially so the shared API client can build up its internal cache
 * across profession lookups without redundant parallel requests.
 */
async function prewarmChatLinks(builds) {
  for (const build of builds) {
    const stamp = cacheableStamp(build);
    const cached = stamp ? _cache.get(build.id) : null;
    if (cached && cached.updatedAt === stamp) continue;
    try {
      await generateChatLink(build);
    } catch {
      // skip — failures don't block the rest
    }
  }
}

async function previewChatLink(link) {
  const { decodeBuildTemplate } = await import("gw2buildlink");
  const api = await getApi();
  const decoded = await decodeBuildTemplate(link, { api });
  let eliteSpec = null;
  const thirdSpec = decoded.specializations?.[2];
  if (thirdSpec?.id) {
    const specData = await api.getSpecializationById(thirdSpec.id);
    if (specData.elite) {
      eliteSpec = thirdSpec.name || specData.name || null;
    }
  }
  return { profession: decoded.profession.id, eliteSpec };
}

async function decodeChatLinkToBuild(link, name, folderId, gameMode) {
  const { decodeBuildTemplate } = await import("gw2buildlink");
  const api = await getApi();
  const decoded = await decodeBuildTemplate(link, { api });

  const specEntries = decoded.specializations
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => s.id !== 0);
  const specializations = await Promise.all(
    specEntries.map(async ({ s, i }) => {
      let isElite = false;
      if (i === 2) {
        const specData = await api.getSpecializationById(s.id);
        isElite = !!specData.elite;
      }
      return {
        id: s.id,
        name: s.name,
        elite: isElite,
        majorChoices: {
          1: s.traits[0]?.traitId || 0,
          2: s.traits[1]?.traitId || 0,
          3: s.traits[2]?.traitId || 0,
        },
      };
    })
  );

  const mapSkillSet = (set) => ({
    heal: set?.heal?.skillId ? { id: set.heal.skillId, name: set.heal.name } : null,
    utility: (set?.utilities ?? []).map((u) =>
      u?.skillId ? { id: u.skillId, name: u.name } : null
    ),
    elite: set?.elite?.skillId ? { id: set.elite.skillId, name: set.elite.name } : null,
  });

  const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const weaponSlotKeys = ["mainhand1", "offhand1", "mainhand2", "offhand2", "aquatic1", "aquatic2"];
  const weapons = {};
  (decoded.weapons ?? []).forEach((w, i) => {
    if (weaponSlotKeys[i] && w?.name) weapons[weaponSlotKeys[i]] = capitalize(w.name);
  });

  let selectedLegends = ["", ""];
  let selectedUnderwaterLegends = ["", ""];
  if (decoded.revenantLegends) {
    selectedLegends = [
      decoded.revenantLegends[0]?.code ? `Legend${decoded.revenantLegends[0].code}` : "",
      decoded.revenantLegends[1]?.code ? `Legend${decoded.revenantLegends[1].code}` : "",
    ];
    selectedUnderwaterLegends = [
      decoded.revenantLegends[2]?.code ? `Legend${decoded.revenantLegends[2].code}` : "",
      decoded.revenantLegends[3]?.code ? `Legend${decoded.revenantLegends[3].code}` : "",
    ];
  }

  let selectedPets = { terrestrial1: 0, terrestrial2: 0, aquatic1: 0, aquatic2: 0 };
  if (decoded.rangerPets) {
    selectedPets = {
      terrestrial1: decoded.rangerPets[0]?.id || 0,
      terrestrial2: decoded.rangerPets[1]?.id || 0,
      aquatic1: decoded.rangerPets[2]?.id || 0,
      aquatic2: decoded.rangerPets[3]?.id || 0,
    };
  }

  let skills = mapSkillSet(decoded.skills?.terrestrial);
  let underwaterSkills = mapSkillSet(decoded.skills?.aquatic);

  // Revenant chat codes carry the FIXED legend palettes (see REVENANT_* above),
  // never the legend's real skills. gw2buildlink resolves those palettes through
  // the profession's skills_by_palette, where they point at one arbitrary legend
  // (Conduit's, Legend8) — so every decoded Revenant showed Conduit skills
  // (issue #363). The real skills are the ACTIVE (first) legend's, from
  // /v2/legends. Unresolvable legend → empty slots, never another legend's.
  if (decoded.revenantLegends) {
    const legendInfo = await fetchLegends([selectedLegends[0], selectedUnderwaterLegends[0]]);
    const legendSkillSet = (legendId) => {
      const legend = legendId ? legendInfo.get(legendId) : null;
      const sk = (id) => (id ? { id } : null);
      if (!legend) return { heal: null, utility: [null, null, null], elite: null };
      return {
        heal: sk(legend.heal),
        utility: [0, 1, 2].map((i) => sk(legend.utilities?.[i])),
        elite: sk(legend.elite),
      };
    };
    skills = legendSkillSet(selectedLegends[0]);
    underwaterSkills = legendSkillSet(selectedUnderwaterLegends[0]);
  }

  // Enrich with name+icon so the build card can render selected traits and skills
  // with their official GW2 icons (resolved here in AxiForge, not the client).
  const traitIds = specializations.flatMap((s) => Object.values(s.majorChoices));
  const skillIds = [skills, underwaterSkills].flatMap((set) =>
    [set.heal, ...(set.utility ?? []), set.elite].filter(Boolean).map((s) => s.id)
  );
  const [traitInfo, skillInfo] = await Promise.all([
    fetchNameIcons("traits", traitIds),
    fetchNameIcons("skills", skillIds),
  ]);
  for (const spec of specializations) {
    spec.selectedTraits = [1, 2, 3]
      .map((tier) => spec.majorChoices[tier])
      .filter((id) => id > 0)
      .map((id) => traitInfo.get(id) || { id, name: null, icon: null });
  }
  const addSkillIcons = (set) => {
    const enrich = (s) =>
      s ? { ...s, name: s.name ?? skillInfo.get(s.id)?.name ?? null, icon: skillInfo.get(s.id)?.icon || null } : s;
    return { heal: enrich(set.heal), utility: (set.utility ?? []).map(enrich), elite: enrich(set.elite) };
  };

  // First terrestrial weapon set's skills (slots 1-5), for the card's top row.
  const weaponSkills = await resolveWeaponSkills(decoded.profession.id, [weapons.mainhand1, weapons.offhand1]);

  return {
    title: name,
    profession: decoded.profession.id,
    specializations,
    skills: addSkillIcons(skills),
    underwaterSkills: addSkillIcons(underwaterSkills),
    weaponSkills,
    equipment: { weapons },
    selectedLegends,
    selectedUnderwaterLegends,
    selectedPets,
    morphSkillIds: [0, 0, 0],
    chatCode: link,
    ...(folderId ? { folderId } : {}),
    ...(gameMode ? { gameMode } : {}),
  };
}

module.exports = {
  generateChatLinkReport,
  generateChatLink,
  prewarmChatLinks,
  previewChatLink,
  decodeChatLinkToBuild,
  mapBuildToTemplateInput,
  sanitizeTemplateInput,
};
