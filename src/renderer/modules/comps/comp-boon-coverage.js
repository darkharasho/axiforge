// Comp-level party coverage — aggregates boons, combo fields, and blast finishers
// across all builds in a comp, per party line (no squad-wide summary).

import { computePartyCoverage } from "../boon-coverage.js";
import { resolveAllWeaponSkills } from "../equipment-weapon-skills.js";
import {
  BOON_DISPLAY_ORDER, CONDITION_DISPLAY_ORDER, BOON_CONDITION_ICONS,
  COMBO_FIELD_COLORS, COMBO_FIELD_DISPLAY_ORDER,
  COMBO_FINISHER_COLORS, COMBO_FINISHER_DISPLAY_ORDER, CC_COLORS,
} from "../constants.js";
import { CC_DISPLAY_ORDER } from "../crowd-control.js";
import { getProfessionSvg } from "../profession-icons.js";
import { formatFactHtml } from "../detail-panel.js";
import { escapeHtml } from "../utils.js";
import { computeBuildConcentration, computeBuildExpertise } from "../stats.js";
import { targetSeriesStyle } from "../../../shared/professions.js";
import { getMajorTraitsByTier } from "../specializations.js";
import { resolveMajorChoices } from "../trait-choices.js";

/**
 * The build with each specialization's majorChoices resolved from axicode
 * traitChoices, as publish resolves them. Store builds from an axicode import
 * keep majorChoices blank until then; without this the desktop coverage would
 * drop those traits while the published link counts them. Published builds
 * are already resolved and pass through unchanged.
 */
function withResolvedTraits(build, catalog) {
  const specs = build.specializations;
  if (!Array.isArray(specs) || !specs.some((s) => s?.traitChoices || s?._traitChoices)) return build;
  return {
    ...build,
    specializations: specs.map((s) => {
      if (!s) return s;
      const specId = Number(s.specializationId || s.id) || 0;
      const specData = catalog.specializationById?.get(specId);
      const tiers = specData && catalog.traitById ? getMajorTraitsByTier(specData, catalog) : null;
      return { ...s, majorChoices: resolveMajorChoices(s, tiers) };
    }),
  };
}


/**
 * Compute party coverage for all filled slots in a comp, per line.
 */
export async function computeCompPartyCoverage(comp, builds, catalogCache, getCatalog, upgradeCatalog = null, overrides = {}) {
  const { catalogFor, upgradeCatalogFor, durationBonusFor } = overrides;
  const lines = comp.partyLines || [];
  const buildMap = new Map(builds.map((b) => [b.id, b]));

  // Pre-warm catalog cache
  const profKeys = new Set();
  for (const line of lines) {
    for (const buildId of line.slots || []) {
      const b = buildMap.get(buildId);
      if (b?.profession) profKeys.add(`${b.profession}|${b.gameMode || "pve"}`);
    }
  }
  if (!catalogFor) {
    await Promise.all(
      [...profKeys].map((key) => {
        const [profession, gameMode] = key.split("|");
        return getCatalog(profession, gameMode);
      })
    );
  }

  const lineResults = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const label = `P${i + 1}`;
    const lineBoonMap = new Map();
    const lineCondMap = new Map();
    const lineFieldMap = new Map();
    const lineFinisherMap = new Map(); // keyed by finisher type (Blast, Whirl, Leap, Projectile)
    const lineCCMap = new Map(); // keyed by CC type (Stun, Daze, Knockback, …)
    const lineBuilds = []; // { profession, eliteSpec } per build in this line
    let hasFilledSlots = false;

    for (const buildId of line.slots || []) {
      const storedBuild = buildMap.get(buildId);
      if (!storedBuild || !storedBuild.profession) continue;

      const cacheKey = `${storedBuild.profession}_${storedBuild.gameMode || "pve"}`;
      const catalog = catalogFor ? catalogFor(storedBuild) : catalogCache.get(cacheKey);
      if (!catalog) continue;
      const build = withResolvedTraits(storedBuild, catalog);

      hasFilledSlots = true;
      const weaponSkills = resolveAllWeaponSkills(catalog, build);
      const coverage = computePartyCoverage(catalog, build, weaponSkills, upgradeCatalogFor ? upgradeCatalogFor(build) : null);
      const buildName = build.title || build.id;
      // A published build carries these precomputed (the viewer has no upgrade
      // catalog); the desktop derives them from equipment.
      const bonus = durationBonusFor ? durationBonusFor(build) : null;
      const concentrationBonus = (bonus ? bonus.concentration : computeBuildConcentration(build, upgradeCatalog)) / 1500;
      // Condition duration scales off Expertise, not Concentration.
      const expertiseBonus = (bonus ? bonus.expertise : computeBuildExpertise(build, upgradeCatalog)) / 1500;

      // Resolve elite spec
      let eliteSpec = null;
      for (const spec of build.specializations || []) {
        if (spec?.elite && spec?.name) { eliteSpec = spec.name; break; }
        const specId = Number(spec?.specializationId || spec?.id) || 0;
        if (!specId) continue;
        const specData = catalog.specializationById?.get(specId);
        if (specData?.elite) { eliteSpec = specData.name || null; break; }
      }

      const profIcon = (eliteSpec && getProfessionSvg(eliteSpec)) || getProfessionSvg(build.profession) || "";
      lineBuilds.push({ profession: build.profession, eliteSpec, profIcon });

      // Aggregate boons
      for (const boon of coverage.boons) {
        if (!lineBoonMap.has(boon.name)) {
          lineBoonMap.set(boon.name, { count: 0, providers: [] });
        }
        const entry = lineBoonMap.get(boon.name);
        entry.count++;
        const sources = (boon.sources || [])
          .filter(s => s.duration > 0)
          .map(s => ({
            type: s.type,
            name: s.name,
            skillIcon: s.skillIcon || "",
            skillDescription: s.skillDescription || "",
            skillFacts: s.skillFacts || [],
            stacks: s.stacks,
            effectiveDuration: +((s.duration * (1 + concentrationBonus)).toFixed(1)),
            context: s.context || "",
            isAlly: s.isAlly,
          }));
        entry.providers.push({ buildId, buildName, profession: build.profession, eliteSpec, profIcon, sources });
      }

      // Aggregate conditions. Self-inflicted conditions (e.g. Corrupt Boon, whose
      // only condition fact is the *self* poison) are recorded so the user can see
      // why a condition is not covered, but they never count toward coverage.
      for (const cond of coverage.conditions || []) {
        if (!lineCondMap.has(cond.name)) {
          lineCondMap.set(cond.name, { count: 0, providers: [] });
        }
        const entry = lineCondMap.get(cond.name);
        const sources = (cond.sources || [])
          .filter(s => s.duration > 0)
          .map(s => ({
            type: s.type,
            name: s.name,
            skillIcon: s.skillIcon || "",
            skillDescription: s.skillDescription || "",
            skillFacts: s.skillFacts || [],
            stacks: s.stacks,
            effectiveDuration: +((s.duration * (1 + expertiseBonus)).toFixed(1)),
            context: s.context || "",
            target: s.target || "foe",
          }));
        if (!sources.length) continue;
        if (sources.some(s => s.target !== "self")) entry.count++;
        entry.providers.push({ buildId, buildName, profession: build.profession, eliteSpec, profIcon, sources });
      }

      // Aggregate combo fields
      for (const field of coverage.comboFields) {
        if (!lineFieldMap.has(field.fieldType)) {
          lineFieldMap.set(field.fieldType, { count: 0, sources: [] });
        }
        const entry = lineFieldMap.get(field.fieldType);
        entry.count++;
        entry.sources.push({
          sourceName: field.sourceName,
          skillIcon: field.skillIcon || "",
          skillDescription: field.skillDescription || "",
          skillFacts: field.skillFacts || [],
          profession: build.profession,
          eliteSpec,
          profIcon,
          kitName: field.kitName || "",
          duration: field.duration,
          radius: field.radius,
        });
      }

      // Aggregate combo finishers (Blast, Whirl, Leap, Projectile)
      for (const fin of coverage.comboFinishers) {
        if (!lineFinisherMap.has(fin.finisherType)) {
          lineFinisherMap.set(fin.finisherType, { count: 0, sources: [] });
        }
        const entry = lineFinisherMap.get(fin.finisherType);
        entry.count++;
        entry.sources.push({
          sourceName: fin.sourceName,
          skillIcon: fin.skillIcon || "",
          skillDescription: fin.skillDescription || "",
          skillFacts: fin.skillFacts || [],
          profession: build.profession,
          eliteSpec,
          profIcon,
          kitName: fin.kitName || "",
          hitCount: fin.hitCount,
          percent: fin.percent,
        });
      }

      // Aggregate crowd control. count = builds in the line that bring this CC type.
      const ccTypesThisBuild = new Set();
      for (const cc of coverage.crowdControl || []) {
        if (!lineCCMap.has(cc.ccType)) {
          lineCCMap.set(cc.ccType, { count: 0, sources: [] });
        }
        const entry = lineCCMap.get(cc.ccType);
        if (!ccTypesThisBuild.has(cc.ccType)) {
          ccTypesThisBuild.add(cc.ccType);
          entry.count++;
        }
        entry.sources.push({
          sourceName: cc.sourceName,
          sourceType: cc.sourceType,
          skillIcon: cc.skillIcon || "",
          skillDescription: cc.skillDescription || "",
          skillFacts: cc.skillFacts || [],
          buildName,
          profession: build.profession,
          eliteSpec,
          profIcon,
        });
      }
    }

    lineResults.push({
      lineId: line.id,
      label,
      hasFilledSlots,
      builds: lineBuilds,
      boons: lineBoonMap,
      conditions: lineCondMap,
      comboFields: lineFieldMap,
      comboFinishers: lineFinisherMap,
      crowdControl: lineCCMap,
    });
  }

  return { lines: lineResults };
}

// ── HTML rendering ────────────────────────────────────────────────────────────

export function buildPartyCoverageHTML(data) {
  const { lines } = data;

  return lines
    .filter((l) => l.hasFilledSlots)
    .map((line) => _renderPartyLine(line))
    .join("");
}

function _renderPartyLine(line) {
  const boonPills = _renderBoonPills(line.boons, line.label);
  const condPills = _renderConditionPills(line.conditions || new Map(), line.label);
  const fieldPills = _renderFieldPills(line.comboFields, line.label);
  const finisherPills = _renderFinisherPills(line.comboFinishers, line.label);
  const ccPills = _renderCCPills(line.crowdControl || new Map(), line.label);

  // Profession icons for the collapsed header (SVGs embedded for SPA portability)
  const profIcons = (line.builds || []).map(b => {
    const label = b.eliteSpec || b.profession || "";
    return `<span class="party-cov__header-prof" title="${escapeHtml(label)}">${b.profIcon || ""}</span>`;
  }).join("");

  // Mini boon icons for the collapsed header (all 12, greyed if uncovered)
  // Respects self-boon toggle: data-has-ally marks whether the boon has ally sources
  const headerBoons = BOON_DISPLAY_ORDER.map(boonName => {
    const entry = line.boons.get(boonName);
    const covered = entry && entry.count > 0;
    const hasAllySource = entry?.providers?.some(p =>
      p.sources?.some(s => s.isAlly)
    ) || false;
    const icon = BOON_CONDITION_ICONS[boonName] || "";
    return `<img src="${escapeHtml(icon)}" width="16" height="16" alt="${escapeHtml(boonName)}"
                 class="party-cov__header-boon ${covered ? "" : "party-cov__header-boon--uncovered"}"
                 data-boon-name="${escapeHtml(boonName)}"
                 data-has-ally="${hasAllySource}"
                 data-covered="${covered}" />`;
  }).join("");

  return `
    <div class="party-cov__line" data-line-label="${escapeHtml(line.label)}">
      <div class="party-cov__line-header" data-action="toggle-line">
        <span class="party-cov__line-chevron">&#x25b8;</span>
        <span class="party-cov__line-label">${escapeHtml(line.label)}</span>
        <span class="party-cov__header-profs">${profIcons}</span>
        <span class="party-cov__header-boons">${headerBoons}</span>
      </div>
      <div class="party-cov__line-body party-cov__line-body--collapsed">
        <div class="party-cov__section" data-section="boons">
          <div class="party-cov__section-header">
            <div class="party-cov__section-label">BOONS</div>
            <button type="button" class="party-cov__toggle" data-action="toggle-self-boons"
                    role="switch" aria-checked="false">
              <span class="axi-switch"><span class="axi-switch__knob"></span></span>
              <span class="party-cov__toggle-text">Show self boons</span>
            </button>
          </div>
          <div class="party-cov__pills">${boonPills}</div>
          <div class="party-cov__expand" data-expand-for="boons"></div>
        </div>
        <div class="party-cov__section" data-section="conditions">
          <div class="party-cov__section-label">CONDITIONS</div>
          <div class="party-cov__pills">${condPills}</div>
          <div class="party-cov__expand" data-expand-for="conditions"></div>
        </div>
        <div class="party-cov__section" data-section="fields">
          <div class="party-cov__section-label">COMBO FIELDS</div>
          <div class="party-cov__pills">${fieldPills}</div>
          <div class="party-cov__expand" data-expand-for="fields"></div>
        </div>
        <div class="party-cov__section" data-section="finishers">
          <div class="party-cov__section-label">FINISHERS</div>
          <div class="party-cov__pills">${finisherPills}</div>
          <div class="party-cov__expand" data-expand-for="finishers"></div>
        </div>
        <div class="party-cov__section" data-section="cc">
          <div class="party-cov__section-label">CROWD CONTROL</div>
          <div class="party-cov__pills">${ccPills}</div>
          <div class="party-cov__expand" data-expand-for="cc"></div>
        </div>
      </div>
    </div>`;
}

function _renderBoonPills(boonMap, lineLabel) {
  return BOON_DISPLAY_ORDER.map((boonName) => {
    const entry = boonMap.get(boonName);
    const count = entry?.count || 0;
    const covered = count > 0;
    const icon = BOON_CONDITION_ICONS[boonName] || "";

    // Check if any provider has an ally source
    const hasAllySource = entry?.providers?.some(p =>
      p.sources?.some(s => s.isAlly)
    ) || false;

    const providersJson = covered
      ? escapeHtml(JSON.stringify(entry.providers))
      : "[]";

    const tag = covered ? "button" : "div";
    const typeAttr = covered ? ' type="button"' : "";
    const interactiveAttrs = covered ? ' data-clickable="true" aria-expanded="false"' : "";
    return `
      <${tag}${typeAttr} class="party-cov__pill axi-pill party-cov__pill--boon ${covered ? "" : "party-cov__pill--uncovered"}"
           data-category="boon"
           data-boon-name="${escapeHtml(boonName)}"
           data-has-ally="${hasAllySource}"
           data-count="${count}"
           data-providers="${providersJson}"
           data-line-label="${escapeHtml(lineLabel)}"${interactiveAttrs}>
        <img src="${escapeHtml(icon)}" width="20" height="20" alt="${escapeHtml(boonName)}"
             class="party-cov__pill-icon" />
        <span class="party-cov__pill-name">${escapeHtml(boonName)}</span>
        ${count > 1 ? `<span class="party-cov__pill-badge">&times;${count}</span>` : ""}
      </${tag}>`;
  }).join("");
}

function _renderConditionPills(condMap, lineLabel) {
  return CONDITION_DISPLAY_ORDER.map((condName) => {
    const entry = condMap.get(condName);
    const count = entry?.count || 0;
    const covered = count > 0;
    // A condition with sources that are *all* self-inflicted isn't coverage, but
    // it's worth showing distinctly rather than as a plain gap — the user can
    // expand it to see that the necro is poisoning itself, not the enemy.
    const selfOnly = !covered && (entry?.providers?.length || 0) > 0;
    const icon = BOON_CONDITION_ICONS[condName] || "";

    const providersJson = entry?.providers?.length
      ? escapeHtml(JSON.stringify(entry.providers))
      : "[]";

    const stateClass = covered
      ? ""
      : (selfOnly ? "party-cov__pill--self-condi" : "party-cov__pill--uncovered");

    const clickable = covered || selfOnly;
    const tag = clickable ? "button" : "div";
    const typeAttr = clickable ? ' type="button"' : "";
    const interactiveAttrs = clickable ? ' data-clickable="true" aria-expanded="false"' : "";
    return `
      <${tag}${typeAttr} class="party-cov__pill axi-pill party-cov__pill--condi ${stateClass}"
           data-category="condition"
           data-condition-name="${escapeHtml(condName)}"
           data-count="${count}"
           data-providers="${providersJson}"
           data-line-label="${escapeHtml(lineLabel)}"${interactiveAttrs}>
        <img src="${escapeHtml(icon)}" width="20" height="20" alt="${escapeHtml(condName)}"
             class="party-cov__pill-icon" />
        <span class="party-cov__pill-name">${escapeHtml(condName)}</span>
        ${count > 1 ? `<span class="party-cov__pill-badge">&times;${count}</span>` : ""}
      </${tag}>`;
  }).join("");
}

function _renderFieldPills(fieldMap, lineLabel) {
  return COMBO_FIELD_DISPLAY_ORDER
    .filter((ft) => fieldMap.has(ft))
    .map((fieldType) => {
      const entry = fieldMap.get(fieldType);
      const count = entry.count || 0;
      const colors = COMBO_FIELD_COLORS[fieldType] || { text: "var(--axi-text-faint)" };
      const sourcesJson = escapeHtml(JSON.stringify(entry.sources));

      return `
        <button type="button" class="party-cov__pill axi-pill party-cov__pill--field"
             data-category="field"
             data-field-type="${escapeHtml(fieldType)}"
             data-count="${count}"
             data-sources="${sourcesJson}"
             data-line-label="${escapeHtml(lineLabel)}"
             data-clickable="true"
             aria-expanded="false"
             style="--axi-series: ${colors.text};">
          <span class="party-cov__pill-emoji">${colors.emoji || ""}</span>
          <span class="party-cov__pill-name">${escapeHtml(fieldType)}</span>
          ${count > 1 ? `<span class="party-cov__pill-badge">&times;${count}</span>` : ""}
        </button>`;
    }).join("");
}

function _renderFinisherPills(finisherMap, lineLabel) {
  return COMBO_FINISHER_DISPLAY_ORDER
    .filter((ft) => finisherMap.has(ft))
    .map((finisherType) => {
      const entry = finisherMap.get(finisherType);
      const count = entry.count || 0;
      const colors = COMBO_FINISHER_COLORS[finisherType] || { text: "var(--axi-text-faint)" };
      const sourcesJson = escapeHtml(JSON.stringify(entry.sources));

      return `
        <button type="button" class="party-cov__pill axi-pill party-cov__pill--finisher"
             data-category="finisher"
             data-finisher-type="${escapeHtml(finisherType)}"
             data-count="${count}"
             data-sources="${sourcesJson}"
             data-line-label="${escapeHtml(lineLabel)}"
             data-clickable="true"
             aria-expanded="false"
             style="--axi-series: ${colors.text};">
          <span class="party-cov__pill-emoji">${colors.emoji || ""}</span>
          <span class="party-cov__pill-name">${escapeHtml(finisherType)}</span>
          ${count > 1 ? `<span class="party-cov__pill-badge">&times;${count}</span>` : ""}
        </button>`;
    }).join("");
}

function _renderCCPills(ccMap, lineLabel) {
  return CC_DISPLAY_ORDER
    .filter((t) => ccMap.has(t))
    .map((ccType) => {
      const entry = ccMap.get(ccType);
      const count = entry.count || 0;
      const colors = CC_COLORS[ccType] || { text: "var(--axi-text-faint)" };
      const sourcesJson = escapeHtml(JSON.stringify(entry.sources));

      return `
        <button type="button" class="party-cov__pill axi-pill party-cov__pill--cc"
             data-category="cc"
             data-cc-type="${escapeHtml(ccType)}"
             data-count="${count}"
             data-sources="${sourcesJson}"
             data-line-label="${escapeHtml(lineLabel)}"
             data-clickable="true"
             aria-expanded="false"
             style="--axi-series: ${colors.text};">
          <span class="party-cov__pill-emoji">${colors.emoji || ""}</span>
          <span class="party-cov__pill-name">${escapeHtml(ccType)}</span>
          ${count > 1 ? `<span class="party-cov__pill-badge">&times;${count}</span>` : ""}
        </button>`;
    }).join("");
}

// ── Expanded source detail panels ──────────────────────────────────────────

function _buildBoonExpandHTML(boonName, providers) {
  const icon = BOON_CONDITION_ICONS[boonName] || "";
  const totalSources = providers.reduce((n, p) => n + (p.sources?.length || 0), 0);

  const sourceRows = providers.flatMap(p =>
    (p.sources || []).map(s => {
      const profIconHtml = p.profIcon || "";
      const skillIconHtml = s.skillIcon
        ? `<img src="${escapeHtml(s.skillIcon)}" width="20" height="20" alt="${escapeHtml(s.name)}"
                class="party-cov__src-skill-icon"
                data-skill-name="${escapeHtml(s.name)}"
                data-skill-desc="${escapeHtml(s.skillDescription || "")}"
                data-skill-icon="${escapeHtml(s.skillIcon)}"
                data-skill-facts="${escapeHtml(JSON.stringify(s.skillFacts || []))}" />`
        : "";
      const dur = `${s.effectiveDuration}s`;
      const stacksHtml = s.stacks > 1
        ? `<span class="party-cov__src-stacks">&times;${s.stacks}</span>` : "";
      const targetRole = s.isAlly ? "ally" : "self";
      const targetClass = `party-cov__src-target--${targetRole}`;
      const targetLabel = s.isAlly ? "ALLY" : "SELF";
      return `<div class="party-cov__src-row">
        <span class="party-cov__src-icon">${profIconHtml}</span>
        ${skillIconHtml}
        <span class="party-cov__src-name">${escapeHtml(s.name)}</span>
        ${stacksHtml}
        <span class="party-cov__src-dur">${escapeHtml(dur)}</span>
        <span class="party-cov__src-target axi-chip ${targetClass}" style="${escapeHtml(targetSeriesStyle(targetRole))}">${targetLabel}</span>
      </div>`;
    })
  ).join("");

  return `
    <div class="party-cov__expand-header party-cov__expand-header--cap" style="--axi-series: var(--axi-ok);">
      <img src="${escapeHtml(icon)}" width="18" height="18" alt="${escapeHtml(boonName)}" class="party-cov__expand-icon" />
      <span class="party-cov__expand-title">${escapeHtml(boonName)} — ${totalSources} source${totalSources !== 1 ? "s" : ""}</span>
    </div>
    <div class="party-cov__expand-body party-cov__expand-body--cap">
      ${sourceRows}
    </div>`;
}

const _CONDI_TARGET_LABELS = {
  foe:   { cls: "party-cov__src-target--foe",       label: "FOE",      role: "foe" },
  self:  { cls: "party-cov__src-target--selfcondi", label: "SELF",     role: "selfcondi" },
  mixed: { cls: "party-cov__src-target--mixed",     label: "SELF+FOE", role: "mixed" },
};

function _buildConditionExpandHTML(condName, providers) {
  const icon = BOON_CONDITION_ICONS[condName] || "";
  // Only foe-facing sources count as coverage; self-inflicted ones are listed
  // below but excluded from the headline count.
  const applied = providers.reduce(
    (n, p) => n + (p.sources || []).filter(s => s.target !== "self").length, 0);

  const sourceRows = providers.flatMap(p =>
    (p.sources || []).map(s => {
      const profIconHtml = p.profIcon || "";
      const skillIconHtml = s.skillIcon
        ? `<img src="${escapeHtml(s.skillIcon)}" width="20" height="20" alt="${escapeHtml(s.name)}"
                class="party-cov__src-skill-icon"
                data-skill-name="${escapeHtml(s.name)}"
                data-skill-desc="${escapeHtml(s.skillDescription || "")}"
                data-skill-icon="${escapeHtml(s.skillIcon)}"
                data-skill-facts="${escapeHtml(JSON.stringify(s.skillFacts || []))}" />`
        : "";
      const dur = `${s.effectiveDuration}s`;
      const stacksHtml = s.stacks > 1
        ? `<span class="party-cov__src-stacks">&times;${s.stacks}</span>` : "";
      const t = _CONDI_TARGET_LABELS[s.target] || _CONDI_TARGET_LABELS.foe;
      const rowCls = s.target === "self" ? " party-cov__src-row--self-condi" : "";
      return `<div class="party-cov__src-row${rowCls}">
        <span class="party-cov__src-icon">${profIconHtml}</span>
        ${skillIconHtml}
        <span class="party-cov__src-name">${escapeHtml(s.name)}</span>
        ${stacksHtml}
        <span class="party-cov__src-dur">${escapeHtml(dur)}</span>
        <span class="party-cov__src-target axi-chip ${t.cls}" style="${escapeHtml(targetSeriesStyle(t.role))}">${t.label}</span>
      </div>`;
    })
  ).join("");

  const note = applied === 0
    ? `<div class="party-cov__expand-note">Self-inflicted only \u2014 not applied to enemies.</div>`
    : "";

  return `
    <div class="party-cov__expand-header party-cov__expand-header--cap" style="--axi-series: var(--axi-danger);">
      <img src="${escapeHtml(icon)}" width="18" height="18" alt="${escapeHtml(condName)}" class="party-cov__expand-icon" />
      <span class="party-cov__expand-title">${escapeHtml(condName)} \u2014 ${applied} source${applied !== 1 ? "s" : ""}</span>
    </div>
    <div class="party-cov__expand-body party-cov__expand-body--cap">
      ${note}
      ${sourceRows}
    </div>`;
}

function _buildFieldExpandHTML(fieldType, sources) {
  const colors = COMBO_FIELD_COLORS[fieldType] || { text: "var(--axi-text-faint)" };

  const sourceRows = sources.map(s => {
    const profIconHtml = s.profIcon || "";
    const skillIconHtml = s.skillIcon
      ? `<img src="${escapeHtml(s.skillIcon)}" width="20" height="20" alt="${escapeHtml(s.sourceName)}"
              class="party-cov__src-skill-icon"
              data-skill-name="${escapeHtml(s.sourceName)}"
              data-skill-desc="${escapeHtml(s.skillDescription || "")}"
              data-skill-icon="${escapeHtml(s.skillIcon)}"
              data-skill-facts="${escapeHtml(JSON.stringify(s.skillFacts || []))}" />`
      : "";
    const kitHtml = s.kitName ? ` <span class="party-cov__src-kit">(${escapeHtml(s.kitName)})</span>` : "";
    const durHtml = s.duration ? `<span class="party-cov__src-dur">${s.duration}s</span>` : "";
    const radiusHtml = s.radius ? `<span class="party-cov__src-radius">${s.radius} radius</span>` : "";
    return `<div class="party-cov__src-row">
      <span class="party-cov__src-icon">${profIconHtml}</span>
      ${skillIconHtml}
      <span class="party-cov__src-name">${escapeHtml(s.sourceName)}${kitHtml}</span>
      ${durHtml}
      ${radiusHtml}
    </div>`;
  }).join("");

  return `
    <div class="party-cov__expand-header" style="--axi-series: ${colors.text};">
      <span class="party-cov__expand-title">${escapeHtml(fieldType)} Field — ${sources.length} source${sources.length !== 1 ? "s" : ""}</span>
    </div>
    <div class="party-cov__expand-body" style="--axi-series: ${colors.text};">
      ${sourceRows}
    </div>`;
}

function _buildFinisherExpandHTML(finisherType, sources) {
  const colors = COMBO_FINISHER_COLORS[finisherType] || { text: "var(--axi-text-faint)" };

  const sourceRows = sources.map(s => {
    const profIconHtml = s.profIcon || "";
    const skillIconHtml = s.skillIcon
      ? `<img src="${escapeHtml(s.skillIcon)}" width="20" height="20" alt="${escapeHtml(s.sourceName)}"
              class="party-cov__src-skill-icon"
              data-skill-name="${escapeHtml(s.sourceName)}"
              data-skill-desc="${escapeHtml(s.skillDescription || "")}"
              data-skill-icon="${escapeHtml(s.skillIcon)}"
              data-skill-facts="${escapeHtml(JSON.stringify(s.skillFacts || []))}" />`
      : "";
    const kitHtml = s.kitName ? ` <span class="party-cov__src-kit">(${escapeHtml(s.kitName)})</span>` : "";
    const countLabel = s.hitCount > 1 ? `<span class="party-cov__src-blasts">&times;${s.hitCount}</span>` : "";
    const pctHtml = s.percent < 100
      ? `<span class="party-cov__src-pct">(${s.percent}%)</span>` : "";
    return `<div class="party-cov__src-row">
      <span class="party-cov__src-icon">${profIconHtml}</span>
      ${skillIconHtml}
      <span class="party-cov__src-name">${escapeHtml(s.sourceName)}${kitHtml}</span>
      ${countLabel}
      ${pctHtml}
    </div>`;
  }).join("");

  return `
    <div class="party-cov__expand-header" style="--axi-series: ${colors.text};">
      <span class="party-cov__expand-title">${escapeHtml(finisherType)} — ${sources.length} source${sources.length !== 1 ? "s" : ""}</span>
    </div>
    <div class="party-cov__expand-body" style="--axi-series: ${colors.text};">
      ${sourceRows}
    </div>`;
}

export function buildCCExpandHTML(ccType, sources) {
  const colors = CC_COLORS[ccType] || { text: "var(--axi-text-faint)" };

  const sourceRows = sources.map(s => {
    const skillIconHtml = s.skillIcon
      ? `<img src="${escapeHtml(s.skillIcon)}" width="20" height="20" alt="${escapeHtml(s.sourceName)}"
              class="party-cov__src-skill-icon"
              data-skill-name="${escapeHtml(s.sourceName)}"
              data-skill-desc="${escapeHtml(s.skillDescription || "")}"
              data-skill-icon="${escapeHtml(s.skillIcon)}"
              data-skill-facts="${escapeHtml(JSON.stringify(s.skillFacts || []))}" />`
      : "";
    const traitHtml = s.sourceType === "trait" ? ` <span class="party-cov__src-kit">(trait)</span>` : "";
    return `<div class="party-cov__src-row">
      <span class="party-cov__src-icon" title="${escapeHtml(s.buildName || s.eliteSpec || s.profession || "")}">${s.profIcon || ""}</span>
      ${skillIconHtml}
      <span class="party-cov__src-name">${escapeHtml(s.sourceName)}${traitHtml}</span>
    </div>`;
  }).join("");

  return `
    <div class="party-cov__expand-header" style="--axi-series: ${colors.text};">
      <span class="party-cov__expand-title">${escapeHtml(ccType)} — ${sources.length} source${sources.length !== 1 ? "s" : ""}</span>
    </div>
    <div class="party-cov__expand-body" style="--axi-series: ${colors.text};">
      ${sourceRows}
    </div>`;
}

// ── Event binding ─────────────────────────────────────────────────────────

let _activeExpand = null; // { expandEl, pillEl }
let _skillTooltip = null;

function _closeExpand() {
  if (!_activeExpand) return;
  _activeExpand.expandEl.classList.remove("party-cov__expand--open");
  _activeExpand.pillEl.setAttribute("aria-expanded", "false");
  _activeExpand = null;
}

function _showSkillTooltip(iconEl) {
  _hideSkillTooltip();
  const name = iconEl.dataset.skillName || "";
  const desc = iconEl.dataset.skillDesc || "";
  const icon = iconEl.dataset.skillIcon || "";
  if (!name) return;

  let factsHtml = "";
  try {
    const facts = JSON.parse(iconEl.dataset.skillFacts || "[]");
    const items = facts
      .filter(f => f.type !== "NoData")
      .map(f => formatFactHtml(f))
      .filter(Boolean)
      .slice(0, 12);
    if (items.length) {
      factsHtml = `<ul class="hover-preview__facts">${items.map(h => `<li>${h}</li>`).join("")}</ul>`;
    }
  } catch { /* */ }

  const tip = document.createElement("div");
  tip.className = "party-cov__skill-tooltip axi-picker__pop axi-picker__pop--fixed";
  tip.innerHTML = `
    <div class="party-cov__skill-tooltip-head">
      ${icon ? `<img src="${escapeHtml(icon)}" width="40" height="40" class="party-cov__skill-tooltip-icon" />` : ""}
      <span class="party-cov__skill-tooltip-name">${escapeHtml(name)}</span>
    </div>
    ${desc ? `<p class="party-cov__skill-tooltip-desc">${escapeHtml(desc)}</p>` : ""}
    ${factsHtml}`;
  document.body.appendChild(tip);
  _skillTooltip = tip;

  const ir = iconEl.getBoundingClientRect();
  const tr = tip.getBoundingClientRect();
  const vw = window.innerWidth;
  let top = ir.top - tr.height - 6;
  let left = ir.left + ir.width / 2 - tr.width / 2;
  if (top < 4) top = ir.bottom + 6;
  if (left < 4) left = 4;
  if (left + tr.width > vw - 4) left = vw - tr.width - 4;
  tip.style.top = `${top}px`;
  tip.style.left = `${left}px`;
}

function _hideSkillTooltip() {
  if (_skillTooltip) { _skillTooltip.remove(); _skillTooltip = null; }
}

export function closePartyCoverageExpand() { _closeExpand(); }

/**
 * Write the self-boon visibility state onto a toggle and its line.
 *
 * This *sets* `showSelf` rather than reading-and-flipping, so it is safe to call
 * both from the click handler (which computes the flip) and at bind time to
 * prime the rendered default. An earlier form of this code computed the flip
 * inline and primed by dispatching a synthetic click, which inverted the
 * default: every panel opened with self boons shown.
 */
function _applySelfBoonState(toggle, showSelf) {
  const lineEl = toggle.closest(".party-cov__line");
  if (!lineEl) return;
  toggle.setAttribute("aria-checked", String(showSelf));
  // Update body pills — grey out self-only boons, update badge counts
  lineEl.querySelectorAll('.party-cov__pill--boon').forEach(pill => {
    const hasAlly = pill.dataset.hasAlly === "true";
    const totalCount = Number(pill.dataset.count) || 0;
    if (!totalCount) return; // naturally uncovered, leave as-is
    if (!showSelf && !hasAlly) {
      // Not a status assertion while every source is hidden. The click
      // handler already no-ops for self-only pills, so the button is
      // genuinely disabled — a real runtime state, not a paint switch —
      // and aria-disabled says so.
      if (_activeExpand?.pillEl === pill) _closeExpand();
      pill.classList.add("party-cov__pill--self-only");
      pill.setAttribute("aria-disabled", "true");
    } else {
      pill.classList.remove("party-cov__pill--self-only");
      pill.removeAttribute("aria-disabled");
    }
    // Recount providers based on toggle — count only providers with ally sources when self is off
    let visibleCount = totalCount;
    if (!showSelf) {
      try {
        const providers = JSON.parse(pill.dataset.providers || "[]");
        visibleCount = providers.filter(p => p.sources?.some(s => s.isAlly)).length;
      } catch { /* */ }
    }
    const badge = pill.querySelector(".party-cov__pill-badge");
    if (badge) {
      badge.textContent = visibleCount > 1 ? `×${visibleCount}` : "";
    }
  });
  // Update header boon icons to match
  lineEl.querySelectorAll('.party-cov__header-boon').forEach(img => {
    const covered = img.dataset.covered === "true";
    const hasAlly = img.dataset.hasAlly === "true";
    if (!covered) {
      img.classList.add("party-cov__header-boon--uncovered");
    } else if (!showSelf && !hasAlly) {
      img.classList.add("party-cov__header-boon--uncovered");
    } else {
      img.classList.remove("party-cov__header-boon--uncovered");
    }
  });
  // Hide/show SELF source rows in any open expansion, update source count header
  lineEl.querySelectorAll('.party-cov__src-target--self').forEach(badge => {
    const row = badge.closest('.party-cov__src-row');
    if (row) row.style.display = showSelf ? "" : "none";
  });
  // Update "N sources" count in expand headers
  lineEl.querySelectorAll('.party-cov__expand--open').forEach(expandEl => {
    const rows = expandEl.querySelectorAll('.party-cov__src-row');
    let visible = 0;
    rows.forEach(r => { if (r.style.display !== "none") visible++; });
    const titleEl = expandEl.querySelector('.party-cov__expand-title');
    if (titleEl) {
      titleEl.textContent = titleEl.textContent.replace(/— \d+ source(s?)/, `— ${visible} source${visible !== 1 ? "s" : ""}`);
    }
  });
}

export function bindPartyCoverageEvents(container) {
  // Skill icon hover tooltip (delegated — works for dynamically created expand content)
  container.addEventListener("mouseenter", (e) => {
    if (e.target.classList?.contains("party-cov__src-skill-icon")) _showSkillTooltip(e.target);
  }, true);
  container.addEventListener("mouseleave", (e) => {
    if (e.target.classList?.contains("party-cov__src-skill-icon")) _hideSkillTooltip();
  }, true);

  // Line collapse/expand toggle
  container.querySelectorAll('[data-action="toggle-line"]').forEach(header => {
    header.addEventListener("click", () => {
      const lineEl = header.closest(".party-cov__line");
      if (!lineEl) return;
      const body = lineEl.querySelector(".party-cov__line-body");
      const chevron = header.querySelector(".party-cov__line-chevron");
      if (!body) return;
      const collapsed = body.classList.toggle("party-cov__line-body--collapsed");
      if (chevron) chevron.innerHTML = collapsed ? "&#x25b8;" : "&#x25be;";
    });
  });

  // Self-boon toggle — updates pills, header icons, badges, and expanded source rows
  container.querySelectorAll('[data-action="toggle-self-boons"]').forEach(toggle => {
    toggle.addEventListener("click", () => {
      _applySelfBoonState(toggle, toggle.getAttribute("aria-checked") !== "true");
    });
    // Prime the rendered default. Markup renders aria-checked="false", and
    // _applySelfBoonState *writes* the state it is handed rather than flipping
    // the attribute, so priming is idempotent and cannot invert the default.
    // (A synthetic click here would go through the flip and open the panel ON,
    // counting self-only sources as coverage.)
    _applySelfBoonState(toggle, false);
  });

  // Click to expand pills
  container.querySelectorAll('.party-cov__pill[data-clickable="true"]').forEach(pillEl => {
    pillEl.addEventListener("click", (e) => {
      e.stopPropagation();

      // Don't expand pills with nothing behind them. Self-only *condition* pills
      // stay expandable — seeing the self-inflicted source is the whole point.
      if (pillEl.classList.contains("party-cov__pill--uncovered") ||
          pillEl.classList.contains("party-cov__pill--self-only")) return;

      // Toggle: clicking active pill closes it
      if (_activeExpand?.pillEl === pillEl) {
        _closeExpand();
        return;
      }
      _closeExpand();

      const section = pillEl.closest(".party-cov__section");
      const expandEl = section?.querySelector(".party-cov__expand");
      if (!expandEl) return;

      const category = pillEl.dataset.category;
      let html = "";

      if (category === "boon") {
        let providers = [];
        try { providers = JSON.parse(pillEl.dataset.providers || "[]"); } catch { /* */ }
        html = _buildBoonExpandHTML(pillEl.dataset.boonName, providers);
      } else if (category === "condition") {
        let providers = [];
        try { providers = JSON.parse(pillEl.dataset.providers || "[]"); } catch { /* */ }
        html = _buildConditionExpandHTML(pillEl.dataset.conditionName, providers);
      } else if (category === "field") {
        let sources = [];
        try { sources = JSON.parse(pillEl.dataset.sources || "[]"); } catch { /* */ }
        html = _buildFieldExpandHTML(pillEl.dataset.fieldType, sources);
      } else if (category === "finisher") {
        let sources = [];
        try { sources = JSON.parse(pillEl.dataset.sources || "[]"); } catch { /* */ }
        html = _buildFinisherExpandHTML(pillEl.dataset.finisherType, sources);
      } else if (category === "cc") {
        let sources = [];
        try { sources = JSON.parse(pillEl.dataset.sources || "[]"); } catch { /* */ }
        html = buildCCExpandHTML(pillEl.dataset.ccType, sources);
      }

      expandEl.innerHTML = html;
      pillEl.setAttribute("aria-expanded", "true");
      _activeExpand = { expandEl, pillEl };

      // Apply current self-toggle state to newly rendered SELF source rows + update count
      const lineEl = pillEl.closest(".party-cov__line");
      const toggleEl = lineEl?.querySelector('[data-action="toggle-self-boons"]');
      // Scoped to boons: the SELF/ALLY toggle is a boon concept, and its row-hiding
      // recount would clobber the condition panel's foe-only source count.
      if (category === "boon" && toggleEl && toggleEl.getAttribute("aria-checked") !== "true") {
        expandEl.querySelectorAll('.party-cov__src-target--self').forEach(badge => {
          const row = badge.closest('.party-cov__src-row');
          if (row) row.style.display = "none";
        });
        // Update source count in header
        const rows = expandEl.querySelectorAll('.party-cov__src-row');
        let visible = 0;
        rows.forEach(r => { if (r.style.display !== "none") visible++; });
        const titleEl = expandEl.querySelector('.party-cov__expand-title');
        if (titleEl) {
          titleEl.textContent = titleEl.textContent.replace(/— \d+ source(s?)/, `— ${visible} source${visible !== 1 ? "s" : ""}`);
        }
      }

      requestAnimationFrame(() => expandEl.classList.add("party-cov__expand--open"));
    });
  });
}
