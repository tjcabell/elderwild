// ============================================================================
// Elderwild Weather System — Clear, Fog, Rain, Snow (Sheltered in Caves)
// ============================================================================
import { store } from "./state.js";

export const WEATHER_META = {
  clear:     { icon: "☀️", label: "Clear",     accent: "#facc15" },
  fog:       { icon: "🌫️", label: "Fog",       accent: "#cbd5e1" },
  rain:      { icon: "🌧️", label: "Rain",      accent: "#38bdf8" },
  snow:      { icon: "❄️", label: "Snow",      accent: "#bae6fd" },
  sheltered: { icon: "🪨", label: "Sheltered", accent: "#a8a29e" },
};

const VALID_KINDS = ["clear", "fog", "rain", "snow"];
const CAVE_NAME_RE = /\b(dungeon|cave|cavern|crypt|barrow|vault|mine|grotto|delve|tomb|catacomb|cellar)\b/i;

export function getOverworldWeatherState() {
  if (!store.atlasState) return { kind: "clear", stepsLeft: 14 };
  if (!store.atlasState.weather || !VALID_KINDS.includes(store.atlasState.weather.kind)) {
    store.atlasState.weather = { kind: "clear", stepsLeft: 14 };
  }
  // Clear legacy manual override so weather always evolves naturally
  if (store.atlasState.weather.manual) {
    store.atlasState.weather.manual = false;
  }
  return store.atlasState.weather;
}

export function hasWeatherProtection(c = store.character) {
  if (!c) return false;
  const sl = c.slots || {};
  const gear = [sl.armor, sl.charm1, sl.charm2, ...(Array.isArray(sl.backpack) ? sl.backpack : [])];
  if (gear.some((it) => /\bwatchman'?s\s+cloak\b/i.test(String(it || "")))) return true;
  if (c.ward && Number(c.ward.hits) > 0 && /bearskin/i.test(String(c.ward.name || ""))) return true;
  return false;
}

export function isShelteredFromWeather(vs = null, arenaContext = null) {
  if (!vs || vs.mode === "overworld") return false;
  const tpl = String(vs.submapTemplate || "").toLowerCase();
  const arenaTpl = String(arenaContext?.submapTemplate || "").toLowerCase();
  if (tpl === "dungeon" || arenaTpl === "dungeon") return true;
  if (tpl === "encounter_room" || arenaTpl === "encounter_room") {
    const label = `${vs.biomeKey || ""} ${vs.submapTitle || ""}`;
    if (CAVE_NAME_RE.test(label)) return true;
  }
  return false;
}

export function getEffectiveWeatherKind(vs = null, arenaContext = null) {
  if (isShelteredFromWeather(vs, arenaContext)) return "sheltered";
  return getOverworldWeatherState().kind || "clear";
}

export function getWeatherEffects(vs = null, arenaContext = null, c = store.character) {
  const sheltered = isShelteredFromWeather(vs, arenaContext);
  const weatherproof = hasWeatherProtection(c);
  const kind = sheltered ? "sheltered" : (getOverworldWeatherState().kind || "clear");

  const fx = {
    kind,
    sheltered,
    weatherproof,
    // Overworld
    overworldRevealRadius: 2,
    roamingAggroRadius: 1,
    roamingChaseCap: 6,
    campAmbushDelta: 0,
    campRestPenalty: 0,
    offroadTrudgeMs: 0,
    offroadTrudgeColor: "",
    offroadTrudgeLabel: "",
    // Open-air submap
    submapVisionDelta: 0,
    ruinAggroRadius: 3,
    // Open-air battle
    spellMaxRange: 5,
    rangedRangeDelta: 0,
    fogLongShotAtkDelta: 0,
    bowAtkDelta: 0,
    lightningDmgDelta: 0,
    fireDmgDelta: 0,
    lavaRounds: 2,
    lavaDmgDelta: 0,
    snowballBonusDmg: 0,
    iceSheetDmgDelta: 0,
    fireVsFrozenBonus: 0,
    escapeRollDelta: 0,
    badgeSuffix: "",
    summaryLines: [],
  };

  if (kind === "sheltered") {
    fx.summaryLines = ["Sheltered underground — surface weather has no effect inside caves or dungeons."];
    return fx;
  }

  if (kind === "fog") {
    fx.overworldRevealRadius = 1;
    fx.roamingAggroRadius = 0;
    fx.roamingChaseCap = 3;
    fx.campAmbushDelta = -0.10;
    fx.submapVisionDelta = -2;
    fx.ruinAggroRadius = 2;
    fx.spellMaxRange = 4;
    fx.rangedRangeDelta = -1;
    fx.fogLongShotAtkDelta = -1;
    fx.escapeRollDelta = 2;
    fx.badgeSuffix = "👁️-1 🏃+2";
    fx.summaryLines = [
      "Overworld sight radius reduced (1 hex); enemies only aggro on bump & chase shorter.",
      "Camp ambush risk -10%.",
      "Open-air ruin sight reduced (-2) & patrol detection lowered (2 hexes).",
      "Battle: spells max 4 hexes, ranged range -1 (min 2), shots 3+ hexes take -1 ATK, Escape +2.",
    ];
    return fx;
  }

  if (kind === "rain") {
    fx.campRestPenalty = weatherproof ? 0 : 1;
    fx.offroadTrudgeMs = weatherproof ? 0 : 420;
    fx.offroadTrudgeColor = "#38bdf8";
    fx.offroadTrudgeLabel = "Slogging through rain-soaked mud...";
    fx.bowAtkDelta = -1;
    fx.lightningDmgDelta = 2;
    fx.fireDmgDelta = -1;
    fx.lavaRounds = 1;
    fx.lavaDmgDelta = -1;
    fx.escapeRollDelta = 1;
    fx.badgeSuffix = "⚡+2 🔥-1 🏹-1";
    fx.summaryLines = [
      weatherproof
        ? "Protected from mud slowdown & camp rest penalty (Watchman's Cloak / Bearskin Wrap)."
        : "Off-road mud slows travel (roads & horses stay fast). Camp rest -1 HP without Watchfire.",
      "Battle: Lightning +2 DMG, Fire Ball & Lava -1 DMG (Lava lasts 1 round).",
      "Battle: Bows & slings -1 ATK (crossbows & wands unaffected), Escape +1.",
    ];
    return fx;
  }

  if (kind === "snow") {
    fx.campRestPenalty = weatherproof ? 0 : 1;
    fx.offroadTrudgeMs = weatherproof ? 0 : 520;
    fx.offroadTrudgeColor = "#bae6fd";
    fx.offroadTrudgeLabel = "Trudging through deep snow...";
    fx.snowballBonusDmg = 2;
    fx.iceSheetDmgDelta = 1;
    fx.fireVsFrozenBonus = 1;
    fx.escapeRollDelta = -1;
    fx.badgeSuffix = "❄️+2 🏃-1";
    fx.summaryLines = [
      weatherproof
        ? "Protected from deep snow slowdown & camp rest penalty (Watchman's Cloak / Bearskin Wrap)."
        : "Deep snow slows off-road travel (roads & horses stay clear). Camp rest -1 HP without Watchfire.",
      "Battle: Snow Ball deals +2 frost DMG alongside Freeze; Ice Sheet +1 DMG.",
      "Battle: Fire Ball melts frozen foes for +1 bonus DMG; Escape -1.",
    ];
    return fx;
  }

  fx.summaryLines = ["Clear skies — normal sight, travel speed, camping, and battle conditions."];
  return fx;
}
