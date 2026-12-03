// Pure helpers for the settings backup file (Settings → Data & Cache → Backup).
// Kept free of Electron so they can be unit tested directly.
//
// Only settings.json is covered. Sign-ins (auth.json) are deliberately never
// exported: they are per-machine tokens and should not end up in a file that
// gets copied around.

const SETTINGS_FORMAT = "axiforge-settings";
const SETTINGS_VERSION = 1;

// Keys that describe this machine/install rather than the user's preferences.
// windowBounds would put the window off-screen on a different monitor layout;
// lastSeenVersion would suppress "What's new" on the restored install.
const EXCLUDED_KEYS = ["windowBounds", "lastSeenVersion"];

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function stripExcluded(settings) {
  const out = {};
  if (!isPlainObject(settings)) return out;
  for (const [key, value] of Object.entries(settings)) {
    if (!EXCLUDED_KEYS.includes(key)) out[key] = value;
  }
  return out;
}

function buildSettingsExport(settings, now = new Date()) {
  return {
    format: SETTINGS_FORMAT,
    version: SETTINGS_VERSION,
    exportedAt: now.toISOString(),
    settings: stripExcluded(settings),
  };
}

// Returns the settings object to merge, or throws an Error whose message is
// shown to the user as-is.
function parseSettingsImport(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("That file is not a valid settings file.");
  }
  if (!isPlainObject(parsed) || parsed.format !== SETTINGS_FORMAT || !isPlainObject(parsed.settings)) {
    throw new Error("That file is not an AxiForge settings export.");
  }
  if (typeof parsed.version === "number" && parsed.version > SETTINGS_VERSION) {
    throw new Error("That settings file was made by a newer version of AxiForge. Update AxiForge and try again.");
  }
  return stripExcluded(parsed.settings);
}

module.exports = {
  SETTINGS_FORMAT,
  SETTINGS_VERSION,
  EXCLUDED_KEYS,
  buildSettingsExport,
  parseSettingsImport,
};
