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

export const TIME_CYCLE_STEPS = 32;
export const TIME_META = {
  dawn:      { icon: "🌅", label: "Dawn",      accent: "#fdba74" },
  day:       { icon: "☀️", label: "Day",       accent: "#facc15" },
  dusk:      { icon: "🌇", label: "Dusk",      accent: "#fb923c" },
  night:     { icon: "🌙", label: "Night",     accent: "#93c5fd" },
  sheltered: { icon: "🪨", label: "Sheltered", accent: "#a8a29e" },
};

const VALID_KINDS = ["clear", "fog", "rain", "snow"];
const CAVE_NAME_RE = /\b(dungeon|cave|cavern|crypt|barrow|vault|mine|grotto|delve|tomb|catacomb|cellar)\b/i;

export function getTimeOfDayState() {
  if (!store.atlasState) {
    return { step: 8, phase: "day", meta: TIME_META.day, isDawn: false, isDay: true, isDusk: false, isNight: false, progress: 0.25 };
  }
  if (!store.atlasState.timeOfDay || typeof store.atlasState.timeOfDay.step !== "number" || !Number.isFinite(store.atlasState.timeOfDay.step)) {
    store.atlasState.timeOfDay = { step: 8 };
  }
  const step = ((Math.floor(store.atlasState.timeOfDay.step) % TIME_CYCLE_STEPS) + TIME_CYCLE_STEPS) % TIME_CYCLE_STEPS;
  store.atlasState.timeOfDay.step = step;
  const phase = step < 4 ? "dawn" : (step < 20 ? "day" : (step < 24 ? "dusk" : "night"));
  return {
    step,
    phase,
    meta: TIME_META[phase] || TIME_META.day,
    isDawn: phase === "dawn",
    isDay: phase === "day",
    isDusk: phase === "dusk",
    isNight: phase === "night",
    progress: step / TIME_CYCLE_STEPS,
  };
}

export function advanceOverworldTime(steps = 1) {
  const tod = getTimeOfDayState();
  if (!store.atlasState) return tod;
  const inc = Math.max(0, Math.floor(Number(steps) || 0));
  store.atlasState.timeOfDay = { step: (tod.step + inc) % TIME_CYCLE_STEPS };
  return getTimeOfDayState();
}

export function advanceTimeToDawn() {
  if (!store.atlasState) return getTimeOfDayState();
  store.atlasState.timeOfDay = { step: 1 };
  return getTimeOfDayState();
}

export function hasTorchInPack(c = store.character) {
  const pack = Array.isArray(c?.slots?.backpack) ? c.slots.backpack : [];
  return pack.some((it) => /\btorch(es)?\b/i.test(String(it || "")));
}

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
  const tod = getTimeOfDayState();
  const isNight = !sheltered && tod.isNight;
  const hasTorch = hasTorchInPack(c);
  const clearFullMoon = isNight && kind === "clear";

  const fx = {
    kind,
    sheltered,
    weatherproof,
    timePhase: sheltered ? "sheltered" : tod.phase,
    isNight,
    hasTorch,
    clearFullMoon,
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
    fx.summaryLines = ["Sheltered underground — surface weather and night effects do not reach caves or dungeons."];
    return fx;
  }

  const applyNightFlavor = () => {
    if (!isNight) return;
    fx.campAmbushDelta = Number((fx.campAmbushDelta + 0.10).toFixed(2));
    if (!hasTorch) {
      fx.overworldRevealRadius = Math.min(fx.overworldRevealRadius, 1);
    }
    if (clearFullMoon) {
      fx.summaryLines.push(
        hasTorch
          ? "Full Moon (Clear Night): silver moonlight shimmers around you. Camp ambush +10% without Watchfire; Torch keeps 2-hex sight."
          : "Full Moon (Clear Night): silver moonlight shimmers around you. Camp ambush +10% without Watchfire; sight 1 hex without a Torch."
      );
    } else {
      fx.summaryLines.push(
        hasTorch
          ? "Nightfall: camp ambush +10% without Watchfire; Torch keeps 2-hex night sight."
          : "Nightfall: camp ambush +10% without Watchfire; sight 1 hex without a Torch."
      );
    }
  };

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
    applyNightFlavor();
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
      "Battle: Bows, crossbows & slings -1 ATK (wands unaffected), Escape +1.",
    ];
    applyNightFlavor();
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
    applyNightFlavor();
    return fx;
  }

  fx.summaryLines = ["Clear skies — normal sight, travel speed, camping, and battle conditions."];
  applyNightFlavor();
  return fx;
}
