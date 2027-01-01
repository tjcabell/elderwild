// ============================================================================
// Elderwild Canned-First Dialogue Engine (Tier 1 Pure + Tier 2 Templated)
// Keyed by: CANNED_TABLE[entityKey][gateStatus][bucket] -> string[]
// ============================================================================

const _rotationCounters = new Map();

export const CANNED_TABLE = {
  // --- VENUES (Shop / Inn / Tavern / Smithy / Stables / Hall) ---
  tavern: {
    active: {
      greeting: [
        "Warm hearth-smoke and the clatter of mugs greet you inside {location}. The barkeep wipes a tin cup: \"Coin on the bar or rumors on the wind—what'll it be?\"",
        "The floorboards creak as you step into {location}. A few borderlanders glance up from their stew, keeping one eye on the road outside.",
        "Hearthlight flickers across rough timber in {location}. \"If you're hunting {gateTarget},\" the keeper mutters, \"head {bearing} ({dist}h) and keep your steel loose.\""
      ]
    },
    ready_to_turn_in: {
      greeting: [
        "The room quiets a beat as you step into {location}. \"Word travels fast—better bring that proof straight to {gateTurnIn} before the trail cools.\"",
        "\"Well met, traveler,\" the barkeep grins, sliding a mug down the oak. \"{gateTurnIn} is waiting on your report.\""
      ]
    }
  },
  shop: {
    active: {
      greeting: [
        "The merchant taps the ledger on the counter of {location}. \"Browse the shelves—fair coin buys fair steel.\"",
        "\"Step in, traveler,\" the shopkeep calls from behind stacked crates in {location}. \"Everything's priced on the board.\"",
        "Ironware and travel packs line the walls of {location}. \"Stock up before you push {bearing} toward {gateTarget}.\""
      ]
    },
    ready_to_turn_in: {
      greeting: [
        "\"Looking flush from the road,\" the shopkeep nods inside {location}. \"Take a look at the shelves whenever you're ready.\"",
        "The merchant waves you toward the counter in {location}. \"Good timing—fresh supplies just came off the wain.\""
      ]
    }
  },
  elder_hall: {
    active: {
      greeting: [
        "Lanterns burn low over the carved map table in {location}. The clerk looks up: \"Your current quest stands—{gateVerb} {gateTarget} ({bearing}, {dist}h).\"",
        "Scrolls and wax seals crowd the dais of {location}. \"Clear {gateTitle} and bring word back to {gateTurnIn}.\""
      ]
    },
    ready_to_turn_in: {
      greeting: [
        "The hall steward rises as you enter {location}. \"You've done it—step forward and turn in {gateTitle} to claim your quest reward.\"",
        "\"Well struck,\" the magistrate nods inside {location}. \"Present your proof for {gateTitle} whenever you're ready to close this chapter.\""
      ]
    }
  },

  // --- NPC ROLES (Guards, Scouts, Lords, Wayfarers, Generic) ---
  guard: {
    active: {
      greeting: [
        "{npc} shifts a spear and eyes the treeline. \"Road's been rough to the {bearing}. Keep sharp if you're bound for {gateTarget}.\"",
        "\"Keep your blade peace-tied inside the walls,\" {npc} says evenly. \"Trouble's brewing {dist} hexes {bearing}.\"",
        "{npc} gives you a curt nod. \"Gate's clear for now, though scouts report movement near {gateTarget}.\""
      ],
      lead: [
        "{npc} frowns and shakes a head. \"I stand watch on this post—can't tell you much about that beyond the {bearing} road.\"",
        "\"Heard a whisper or two on the night shift,\" {npc} says, \"mostly pointing {bearing} toward {gateTarget}.\""
      ]
    },
    ready_to_turn_in: {
      greeting: [
        "{npc} salutes with two fingers to the brow. \"Heard you settled things out there. {gateTurnIn} will want to hear it firsthand.\"",
        "\"Clean work on the road,\" {npc} says, stepping aside. \"Go collect what you're owed from {gateTurnIn}.\""
      ]
    }
  },
  scout: {
    active: {
      greeting: [
        "{npc} kneels beside a weathered pack, checking bowstrings. \"Fresh tracks run {bearing}, roughly {dist} hexes out toward {gateTarget}.\"",
        "\"Wind's shifting,\" {npc} murmurs, glancing at {companionNote}. \"If you're after {gateTarget}, stay low on the {bearing} ridge.\"",
        "{npc} taps a charcoal mark on a folded strip of bark. \"{gateTitle} won't wait forever—{bearing} is your best line.\""
      ],
      lead: [
        "{npc} squints toward the horizon. \"I've tracked the border for weeks, and that trail runs cold near here—check {bearing} instead.\"",
        "\"Can't swear to every rumor,\" {npc} admits, \"but the real trouble is {dist} hexes {bearing}.\""
      ]
    },
    ready_to_turn_in: {
      greeting: [
        "{npc} lets out a low whistle. \"Didn't think anyone would pull off {gateTitle} so cleanly. Report back to {gateTurnIn}.\"",
        "\"The ridge is quieter already,\" {npc} grins. \"Head back to {gateTurnIn} and seal the quest.\""
      ]
    }
  },
  generic_npc: {
    active: {
      greeting: [
        "{npc} pauses and looks you over. \"Quiet day in {location}, unless you count the talk about {gateTarget} to the {bearing}.\"",
        "\"Traveler,\" {npc} says with a tired nod. \"If you're working on {gateTitle}, {gateTurnIn} is counting on you.\"",
        "{npc} gestures toward the edge of {location}. \"Watch yourself {bearing} of here—folks haven't been coming back from {gateTarget}.\""
      ],
      lead: [
        "{npc} shrugs apologetically. \"Wish I could help, traveler, but I don't know anything solid about that.\"",
        "\"You're asking the wrong soul,\" {npc} says. \"Try the hall or a scout if you want real word on that.\""
      ]
    },
    ready_to_turn_in: {
      greeting: [
        "{npc} brightens as you approach. \"Word's already reached {location}—{gateTurnIn} will be glad to see you.\"",
        "\"You're back in one piece!\" {npc} says. \"Don't keep {gateTurnIn} waiting.\""
      ]
    }
  },

  // --- POST-COMBAT & CAVE / STASH ONE-LINERS ---
  battle_victory: {
    any: {
      aftermath: [
        "The last foe drops into the dirt. Silence settles over the clearing—check the fallen for anything worth taking.",
        "You catch your breath as the skirmish ends. The threat is down; search the body before moving on.",
        "Steel rings once more and falls still. Your foe is defeated—loot what you can and press on."
      ]
    }
  },
  theft: {
    any: {
      crit_success: [
        "Your fingers move like smoke—you lift {lootDesc} straight off {npc} without a single rustle of cloth.",
        "Cleanest lift of the week. {npc} never even glances down as you pocket {lootDesc}.",
        "A brush of the shoulder, a flick of the wrist—{lootDesc} is yours before {npc} finishes blinking."
      ],
      success: [
        "You slip a light hand into {npc}'s belt pouch and come away with {lootDesc}.",
        "While {npc} looks down the lane, you deftly lift {lootDesc} and step back.",
        "Quick fingers pay off—you palm {lootDesc} from {npc} unnoticed."
      ],
      undetected: [
        "{npc} shifts their stance at the last second. You pull your hand back empty before they notice.",
        "Their coat is stitched too tight—you abort the lift on {npc} and play it off casually.",
        "Nothing worth risking a blade over. You draw back from {npc} without raising suspicion."
      ],
      detected: [
        "{npc} grabs your wrist and shouts: \"Thief! Watch!\" Boots begin pounding across the cobbles!",
        "\"Hands off my purse!\" {npc} bellows, pointing straight at you as the Town Watch converges!",
        "Caught red-handed—{npc} shoves you back and raises the alarm! Guards are sweeping the square!"
      ]
    }
  },
  camp: {
    any: {
      safe: [
        "Embers pop softly as the night passes without trouble. You break camp at dawn—wounds mended and gear tightened.",
        "Warmth from the campfire settles the chill of the wilds. By first light, you and your companions rise fully restored.",
        "A quiet watch under the stars. You douse the coals at sunrise, rested and ready for the road ahead."
      ],
      ambush: [
        "Twigs snap just beyond the firelight! Shadows lunge out of the dark—grab your steel!",
        "The campfire gutters as hostile shapes rush the clearing. No rest tonight—defend the camp!",
        "Your watch is cut short by a sudden rush from the treeline. Enemies crash into the camp!"
      ]
    }
  },
  cave_stash: {
    any: {
      inspect: [
        "You pry through the damp stone niche, brushing aside cobwebs and old timber.",
        "Dust drifts down as you rummage through the forgotten cache tucked against the wall."
      ]
    }
  }
};

function pickRotating(key, list) {
  if (!Array.isArray(list) || !list.length) return "";
  const idx = _rotationCounters.get(key) || 0;
  _rotationCounters.set(key, (idx + 1) % list.length);
  return list[idx];
}

function interpolate(tpl, vars) {
  return String(tpl || "").replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : ""));
}

function classifyEntity(targetName = "", locationName = "") {
  const t = String(targetName || "").toLowerCase();
  const l = String(locationName || "").toLowerCase();
  if (/\b(tavern|inn|hearth|alehouse)\b/.test(t) || /\b(tavern|inn)\b/.test(l)) return "tavern";
  if (/\b(shop|smithy|market|herbalist|apothecary|stables|merchant|trader|vendor)\b/.test(t)) return "shop";
  if (/\b(elder\s*hall|magistrate|steward|lord|hall|keep|charter)\b/.test(t)) return "elder_hall";
  if (/\b(guard|watch|sentry|knight|captain)\b/.test(t)) return "guard";
  if (/\b(scout|ranger|hunter|tracker|outrider)\b/.test(t)) return "scout";
  return "generic_npc";
}

function lookupLine(entityKey, gateStatus, bucket, vars) {
  const ent = CANNED_TABLE[entityKey] || CANNED_TABLE.generic_npc;
  const statusKey = (gateStatus === "ready_to_turn_in" || gateStatus === "bypassed") ? "ready_to_turn_in" : "active";
  const pool =
    ent?.[statusKey]?.[bucket] ||
    ent?.any?.[bucket] ||
    ent?.active?.[bucket] ||
    CANNED_TABLE.generic_npc.active.greeting;
  const raw = pickRotating(`${entityKey}:${statusKey}:${bucket}`, pool);
  return interpolate(raw, vars);
}

/**
 * Tier 1 & Tier 2 Canned-First Resolver.
 * Returns { handled: true, reply, quickActions, tier } or { handled: false } to fall through to Tier 3 (/api/dm).
 */
export function resolveCannedTurn(cleanMsg, ctx = {}) {
  const msg = String(cleanMsg || "").trim();
  if (!msg) return { handled: false };

  // Always let Tier 3 LLM handle dice rolls, recruitment negotiations, death revives, or opening scene
  if (/\[Rolled d20|\[RECRUIT_ATTEMPT|\[DEATH_REVIVE|^Begin the opening scene/i.test(msg)) {
    return { handled: false };
  }

  const gate = ctx.chapterGate || {};
  const gateStatus = gate.status || "active";
  const companions = Array.isArray(ctx.companions) ? ctx.companions : [];
  const compName = companions[0]?.name || "";

  const vars = {
    npc: ctx.targetName || ctx.interlocutorName || "the local",
    location: ctx.locationName || "the settlement",
    gateTitle: gate.title || "the chapter quest",
    gateVerb: gate.verb || "hunt",
    gateTarget: gate.targetName || "the threat",
    gateTurnIn: gate.turnInNpc || "the Magistrate",
    bearing: (ctx.bearing && ctx.bearing !== "here") ? ctx.bearing : (gate.lairDir || "outward"),
    dist: (typeof ctx.dist === "number" && ctx.dist > 0) ? ctx.dist : (gate.lairDist || "several"),
    companionNote: compName ? `${compName} at your shoulder` : "your gear"
  };

  // 1. Post-combat victory one-liner (Tier 1)
  if (/^\[BATTLE_RESULT:\s*Victory!/i.test(msg)) {
    const reply = lookupLine("battle_victory", "any", "aftermath", vars);
    return {
      handled: true,
      tier: 1,
      reply,
      quickActions: [{ label: "Loot the fallen enemy", stat: "WIS", dc: 10 }]
    };
  }

  // 2. Detail map NPC / Building bump ([DETAIL_INTERACT: ...]) (Tier 1/2)
  const detailMatch = msg.match(/^\[DETAIL_INTERACT:\s*location="([^"]*)"\s*\|\s*target="([^"]*)"[^\]]*\]/i);
  if (detailMatch) {
    const loc = detailMatch[1] || vars.location;
    const target = detailMatch[2] || vars.npc;
    vars.location = loc;
    vars.npc = target;
    const entityKey = classifyEntity(target, loc);
    const reply = lookupLine(entityKey, gateStatus, "greeting", vars);
    const quickActions = entityKey === "shop" || entityKey === "tavern"
      ? []
      : [{ label: `Ask ${target} about ${vars.gateTitle}`, stat: null, dc: null }];
    return { handled: true, tier: 2, reply, quickActions };
  }

  // 3. Routine lead question ([ASK_LEAD: ...]) (Tier 2)
  const leadMatch = msg.match(/\[ASK_LEAD:\s*target="([^"]*)"\s*\|\s*lead="([^"]*)"\]/i);
  if (leadMatch) {
    vars.npc = leadMatch[1] || vars.npc;
    const entityKey = classifyEntity(vars.npc, vars.location);
    const reply = lookupLine(entityKey, gateStatus, "lead", vars);
    return { handled: true, tier: 2, reply, quickActions: [] };
  }

  // 4. Simple greeting or "Ask about <gate>" click (Tier 2)
  if (/^(?:hello|hi|greetings|hail|talk to|speak to|ask .+ about )/i.test(msg) && msg.length < 90) {
    const entityKey = classifyEntity(vars.npc, vars.location);
    const bucket = /^ask /i.test(msg) ? "lead" : "greeting";
    const reply = lookupLine(entityKey, gateStatus, bucket, vars);
    return { handled: true, tier: 2, reply, quickActions: [] };
  }

  // Everything else (off-script free text, negotiations, custom ideas) -> Tier 3 LLM
  return { handled: false };
}

export function getTheftLine(bucket, vars = {}) {
  const pool = CANNED_TABLE.theft?.any?.[bucket] || CANNED_TABLE.theft.any.undetected;
  const raw = pickRotating(`theft:any:${bucket}`, pool);
  return interpolate(raw, vars);
}

export function getCampLine(bucket, vars = {}) {
  const pool = CANNED_TABLE.camp?.any?.[bucket] || CANNED_TABLE.camp.any.safe;
  const raw = pickRotating(`camp:any:${bucket}`, pool);
  return interpolate(raw, vars);
}
