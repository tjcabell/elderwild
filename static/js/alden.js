// ============================================================================
// Alden the Grey — Retro CRPG Chronicler, Plot Guide, Rumors & Free-Form DM
// ============================================================================
import { store, saveState, esc } from "./state.js";
import { viewState, axialDist, compassBearing as owCompassBearing, fmtMiles } from "./world.js";
import { speakDM, stopDMVoice, preloadDMVoice, isVoiceMuted } from "./audio.js";

const ALDEN_NAME = "Alden the Grey";
const ALDEN_TITLE = "Chronicler of the Elderwild";
const ALDEN_PORTRAIT = "/static/img/dm_alden.jpeg";

// Anti-annoyance pacing for unsolicited pop-ups
const MIN_POPUP_MS = 90_000;   // At least 90s between unsolicited pop-ups
const MIN_POPUP_STEPS = 6;     // At least 6 overworld steps between unsolicited pop-ups

const aldenState = {
  open: false,
  askOpen: false,
  busy: false,
  lastPopupAt: 0,
  stepsSincePopup: 0,
  lastPosKey: "",
  seenKeys: new Set(),
  currentCard: null,
  unread: false
};

const LORE_POOL = [
  {
    key: "lore_treasure_maps",
    tag: "📜 Frontier Craft",
    title: "Charts & Treasure Maps",
    text: "Hidden vaults rarely show themselves by chance. Read any Treasure Map from your Loadout to mark a buried hoard on the overworld, or buy a Cartographer Chart at an Elder Hall to reveal distant landmarks."
  },
  {
    key: "lore_iron_oath",
    tag: "📜 Frontier Craft",
    title: "Companions of the Road",
    text: "Sellswords walk for coin at first, traveler—never forget that. Fight beside them and keep their upkeep paid; rising loyalty makes them far less likely to abandon your banner."
  },
  {
    key: "lore_underworld",
    tag: "📜 Frontier Craft",
    title: "What Sleeps Beneath",
    text: "Every cave, watchtower, and sunken crypt holds more than bones. Carry a Torch to push back dungeon darkness, check corners for stashes, and keep healing supplies handy before taking stairs to a deeper level."
  },
  {
    key: "lore_crowns",
    tag: "📜 Frontier Craft",
    title: "The Shifting Frontier",
    text: "Lords hold the keeps while beasts and raiders prowl the wilds. Clearing Tavern bounties, Elder Hall charters, and Chapter objectives is how a wanderer builds renown and coin."
  }
];

const TIP_POOL = [
  {
    key: "tip_high_ground",
    tag: "🧭 Survival Tip",
    title: "Terrain Wins Fights",
    text: "Claim elevated high-ground hexes in combat whenever you can—they grant +2 ATK and give bows and slings +1 extra range, while cover hexes add +2 DEF."
  },
  {
    key: "tip_search",
    tag: "🧭 Survival Tip",
    title: "Search After the Dust Settles",
    text: "Don't rush off after a victory. Searching the battlefield can turn up coin, supplies, or even a +1 gear upgrade for one of your companions."
  },
  {
    key: "tip_tavern_hire",
    tag: "🧭 Survival Tip",
    title: "Strength in Numbers",
    text: "Check the Hire board at Taverns, Mercenary Guildhalls, or Castle Chanceries to recruit allies. Your party cap grows as you level—1 companion at Level 1, up to 3 at Level 3."
  },
  {
    key: "tip_wand_magic",
    tag: "🧭 Survival Tip",
    title: "Wands & Prepared Spells",
    text: "Wielding a Wand lets you cast your 4 prepared spells from up to 5 hexes away (keys 1–4 in battle) and earns Wand XP toward new spells—just remember casting forfeits armor and shield soak."
  },
  {
    key: "tip_lockpicking",
    tag: "🧭 Survival Tip",
    title: "Locks & Tallow Oil",
    text: "Locked dungeon stashes rely on your DEX and Lockpicking rank—no consumable keys required. Every attempt builds your skill, and applying Tallow Oil from Loadout grants +2 on your next pick or frees a jammed lock."
  },
  {
    key: "tip_compass",
    tag: "🧭 Survival Tip",
    title: "Follow the Pulsing Border",
    text: "Track any rumor, contract, or chapter lead to light up its pulsing gold hex border and compass heading across the overworld map."
  }
];

function hexDist(a, b) { return axialDist(a, b); }

function compassBearing(from, to) { return owCompassBearing(from, to); }

function stripEngineTags(text) {
  return String(text || "")
    .replace(/\[(?:CHOICE|LOOT|COIN|COINS|GOLD|ATLAS|CRISIS|LEDGER|DEBT_QUEST|DEBT_PAID|WARD|HEAL|DAMAGE|COMPANION_JOIN|COMPANION_LEAVE|BATTLE_START|BATTLE_RESULT|ASK_LEAD|RECRUIT_ATTEMPT|DETAIL_INTERACT|HEX_MOVE)[^\]]*\]/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function getChapterBeat() {
  const gate = store.chapterGate;
  if (!gate || typeof gate !== "object") return null;
  const pos = store.atlasState?.playerPos || { q: 0, r: 0 };
  const stage = gate.stage || gate.status || "checklist";
  const isTurnIn = stage === "ready_to_turn_in" || stage === "bypassed";
  const isReportNpc = stage === "report_to_npc";
  const hasTarget = typeof gate.targetQ === "number" && typeof gate.targetR === "number";

  if (isTurnIn) {
    const dest = { q: gate.turnInQ ?? 0, r: gate.turnInR ?? 0 };
    const dist = hexDist(pos, dest);
    const dir = compassBearing(pos, dest);
    const name = gate.turnInNpc ? `${gate.turnInNpc} in Aldervale` : "Aldervale";
    return {
      key: `chap_turnin_${gate.chapter || 1}`,
      tag: "📖 Main Plot",
      title: `Report Back: Chapter ${gate.chapter || 1}`,
      text: dist === 0
        ? `You've done what was asked, traveler. Speak to ${gate.turnInNpc || "your contact"} here to turn in the chapter.`
        : `Your task is complete! Make your way ${fmtMiles(dist)} ${dir} back to ${name} to report in and unlock the next chapter.`,
      trackTarget: { id: `chap_turnin_${dest.q}_${dest.r}`, name: "Aldervale", q: dest.q, r: dest.r }
    };
  }

  if (isReportNpc) {
    const dest = { q: gate.turnInQ ?? 0, r: gate.turnInR ?? 0 };
    const dist = hexDist(pos, dest);
    const dir = compassBearing(pos, dest);
    const npc = gate.contactNpc || "your chapter contact";
    return {
      key: `chap_report_${gate.chapter || 1}`,
      tag: "📖 Main Plot",
      title: `Seek ${npc}`,
      text: dist === 0
        ? `Your Chapter ${gate.chapter || 1} checklist is complete! Speak with ${npc} here to uncover the location of ${gate.lairName || "the boss lair"}.`
        : `Your Chapter ${gate.chapter || 1} checklist is complete! Head ${fmtMiles(dist)} ${dir} back to Aldervale and speak with ${npc} to reveal ${gate.lairName || "the boss lair"}.`,
      trackTarget: { id: `chap_report_${dest.q}_${dest.r}`, name: "Aldervale", q: dest.q, r: dest.r }
    };
  }

  if (hasTarget) {
    const dest = { q: gate.targetQ, r: gate.targetR };
    const dist = hexDist(pos, dest);
    const dir = compassBearing(pos, dest);
    const name = gate.lairName || gate.targetName || "your chapter objective";
    return {
      key: `chap_obj_${gate.chapter || 1}_${dest.q}_${dest.r}`,
      tag: "📖 Main Plot",
      title: `Next Step: ${name}`,
      text: dist === 0
        ? `You stand at ${name}. Enter the area, steel your party, and defeat ${gate.bossName || "the foe within"}.`
        : `The main thread leads ${fmtMiles(dist)} ${dir} to ${name}. Track it on your compass and prepare your party before stepping inside.`,
      trackTarget: { id: `chap_obj_${dest.q}_${dest.r}`, name, q: dest.q, r: dest.r }
    };
  }

  if (stage === "checklist" && Array.isArray(gate.checklist)) {
    const remaining = gate.checklist.filter((item) => item && !item.done);
    if (remaining.length) {
      const doneCount = gate.checklist.length - remaining.length;
      const nextTask = remaining[0];
      return {
        key: `chap_check_${gate.chapter || 1}_${doneCount}`,
        tag: "📖 Main Plot",
        title: `Chapter ${gate.chapter || 1}: ${gate.title || "Frontier Trials"}`,
        text: `Open the Ch. ${gate.chapter || 1} button on your HUD to check your progress (${doneCount}/${gate.checklist.length}). Next up: ${nextTask.label} (${nextTask.progress || 0}/${nextTask.target || 1}).`
      };
    }
  }
  return null;
}

function findBestRumorTarget() {
  const pos = store.atlasState?.playerPos || { q: 0, r: 0 };
  const leads = Array.isArray(store.leads) ? store.leads : [];
  const untracked = leads.find((l) => l && typeof l === "object" && !l.tracked && l.status !== "done" && typeof l.targetQ === "number");
  if (untracked) {
    const dist = hexDist(pos, { q: untracked.targetQ, r: untracked.targetR });
    const dir = compassBearing(pos, { q: untracked.targetQ, r: untracked.targetR });
    return {
      kind: "lead",
      id: untracked.id,
      name: untracked.targetName || untracked.text || "an untracked lead",
      q: untracked.targetQ,
      r: untracked.targetR,
      text: `Word along the road still points ${fmtMiles(dist)} ${dir} toward ${untracked.targetName || untracked.text}. Track it on your compass when you're ready to press the trail.`
    };
  }
  const nodes = Object.values(store.atlasState?.nodes || {});
  const interesting = nodes
    .filter((n) => n && typeof n.q === "number" && typeof n.r === "number" && (n.q !== pos.q || n.r !== pos.r))
    .filter((n) => /ruin|delve|crypt|barrow|castle|keep|tower|cave|shrine|fort/i.test(`${n.kind || ""} ${n.name || ""}`))
    .map((n) => ({ ...n, dist: hexDist(pos, n), dir: compassBearing(pos, n) }))
    .sort((a, b) => a.dist - b.dist);

  const pick = interesting.find((n) => !aldenState.seenKeys.has(`rumor_${n.q}_${n.r}`)) || interesting[0];
  if (pick) {
    return {
      kind: "node",
      id: `alden_rumor_${pick.q}_${pick.r}`,
      name: pick.name || "a forgotten site",
      q: pick.q,
      r: pick.r,
      text: `Travelers whisper of movement near ${pick.name || "an old ruin"}, ${fmtMiles(pick.dist)} ${pick.dir}. Mark it on your map if you seek coin, lore, or a thread of the greater plot.`
    };
  }
  return null;
}

function pickNextAldenBeat(force = false) {
  const c = store.character;
  if (!c) return null;

  // 1. Opening story orientation (once per session)
  if (!aldenState.seenKeys.has("intro_plot")) {
    aldenState.seenKeys.add("intro_plot");
    const chap = getChapterBeat();
    if (chap) {
      aldenState.seenKeys.add(chap.key);
      return {
        tag: "📖 Story Guidance",
        title: `Well Met, ${c.name || "Traveler"}`,
        text: `I am Alden. ${chap.text}`,
        trackTarget: chap.trackTarget
      };
    }
    const starterVillage = store.atlasState?.nodes?.starter_village;
    const pos = store.atlasState?.playerPos || { q: 0, r: 0 };
    if (starterVillage) {
      const dist = hexDist(pos, starterVillage);
      const dir = compassBearing(pos, starterVillage);
      return {
        tag: "📖 Story Guidance",
        title: `Well Met, ${c.name || "Traveler"}`,
        text: `I am Alden. The frontier opens before you—Aldervale lies just beside you with its Tavern and Elder Hall, and ${starterVillage.name} sits ${fmtMiles(dist)} ${dir} along the road. Step into either settlement for supplies, contracts, and allies, or explore the wilds.`,
        trackTarget: { id: starterVillage.id, name: starterVillage.name, q: starterVillage.q, r: starterVillage.r }
      };
    }
    return {
      tag: "📖 Story Guidance",
      title: `Well Met, ${c.name || "Traveler"}`,
      text: "I am Alden. Visit Aldervale's Tavern or Elder Hall for contracts and allies, then follow your compass into the wilds—I'll appear when the trail grows cold or whispers reach my ears."
    };
  }

  // 2. Urgent survival nudge if battered
  if (c.hp > 0 && c.hp <= Math.max(3, Math.floor((c.maxHp || 12) * 0.35)) && !aldenState.seenKeys.has("low_hp")) {
    aldenState.seenKeys.add("low_hp");
    return {
      tag: "🧭 Survival Tip",
      title: "Tend Your Wounds",
      text: "You're bleeding badly, friend. Use healing supplies from your Loadout, make Camp on the overworld, or buy a meal and lodging at a Tavern before another fight catches you."
    };
  }

  // 3. Active chapter plot beat if unseen (or when player asks for guidance)
  const chap = getChapterBeat();
  if (chap && (!aldenState.seenKeys.has(chap.key) || (force && Math.random() < 0.45))) {
    aldenState.seenKeys.add(chap.key);
    return chap;
  }

  // 4. Actionable rumor if nothing is tracked or player clicked Rumor/Hint
  const hasTracked = (store.leads || []).some((l) => l && l.tracked) || Boolean(store.compassTarget);
  if (!hasTracked || force) {
    const rumor = findBestRumorTarget();
    if (rumor && (!aldenState.seenKeys.has(`rumor_${rumor.q}_${rumor.r}`) || force)) {
      aldenState.seenKeys.add(`rumor_${rumor.q}_${rumor.r}`);
      return {
        tag: "🗣️ Frontier Rumor",
        title: `Whispers of ${rumor.name}`,
        text: rumor.text,
        trackTarget: rumor
      };
    }
  }

  // 5. Unseen lore or survival tip
  const combined = [...LORE_POOL, ...TIP_POOL];
  const fresh = combined.find((item) => !aldenState.seenKeys.has(item.key));
  if (fresh) {
    aldenState.seenKeys.add(fresh.key);
    return { tag: fresh.tag, title: fresh.title, text: fresh.text };
  }

  if (force) {
    const pick = combined[Math.floor(Math.random() * combined.length)];
    return { tag: pick.tag, title: pick.title, text: pick.text };
  }
  return null;
}

function trackAldenTarget(target) {
  if (!target || typeof target.q !== "number" || typeof target.r !== "number") return;
  if (Array.isArray(store.leads)) {
    store.leads.forEach((l) => { if (l && typeof l === "object") l.tracked = false; });
    const existing = store.leads.find((l) => l && (l.id === target.id || (l.targetQ === target.q && l.targetR === target.r)));
    if (existing) {
      existing.tracked = true;
    } else {
      store.leads.unshift({
        id: target.id || `alden_${target.q}_${target.r}`,
        text: `Alden's Lead: ${target.name}`,
        kind: "rumor",
        status: "active",
        tracked: true,
        targetQ: target.q,
        targetR: target.r,
        targetName: target.name
      });
    }
  }
  store.compassTarget = {
    id: target.id || `alden_${target.q}_${target.r}`,
    kind: "rumor",
    text: `🧭 ${target.name}`,
    targetQ: target.q,
    targetR: target.r,
    tracked: true
  };
  saveState();
  window.dispatchEvent(new CustomEvent("elderwild-alden-track"));
}

function cleanDrawerClutter() {
  const drawer = document.getElementById("story-drawer");
  if (!drawer) return;
  const inp = drawer.querySelector("#action-input");
  if (inp) {
    const box = inp.closest("form, .action-box, .composer, .input-row, .drawer-input") || inp.parentElement;
    if (box && box !== drawer) box.style.display = "none";
  }
  const elab = drawer.querySelector("#btn-dm-elaborate");
  if (elab) elab.style.display = "none";
  const latest = drawer.querySelector("#latest-exchange");
  if (latest && /DM is thinking/i.test(latest.textContent || "")) {
    latest.innerHTML = "";
  }
}

function ensureAldenDOM() {
  if (document.getElementById("alden-dock")) return;

  const dock = document.createElement("button");
  dock.id = "alden-dock";
  dock.type = "button";
  dock.className = "alden-dock hidden";
  dock.title = `Consult ${ALDEN_NAME} (Plot, Rumors & Free-Form Questions)`;
  dock.innerHTML = `
    <img class="alden-dock-img" src="${ALDEN_PORTRAIT}" alt="${ALDEN_NAME}" />
    <span class="alden-dock-label">Alden</span>
    <span id="alden-dot" class="alden-dot hidden"></span>
  `;
  dock.addEventListener("click", () => {
    if (aldenState.open) {
      closeAldenCard();
    } else {
      if (!aldenState.currentCard) {
        aldenState.currentCard = pickNextAldenBeat(true);
      }
      openAldenCard(aldenState.currentCard, { auto: false });
    }
  });
  document.body.appendChild(dock);

  const card = document.createElement("section");
  card.id = "alden-card";
  card.className = "alden-card hidden";
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-label", ALDEN_NAME);
  card.innerHTML = `
    <div class="alden-head">
      <div class="alden-portrait-wrap">
        <img class="alden-portrait" src="${ALDEN_PORTRAIT}" alt="${ALDEN_NAME}" />
      </div>
      <div class="alden-meta">
        <div class="alden-name-row">
          <strong class="alden-name">${ALDEN_NAME}</strong>
          <span id="alden-tag" class="alden-tag">📖 Story Guidance</span>
        </div>
        <div class="alden-sub">${ALDEN_TITLE}</div>
        <div id="alden-title" class="alden-title"></div>
      </div>
      <button type="button" id="alden-close" class="alden-close" title="Dismiss (Esc)">✕</button>
    </div>
    <div id="alden-body" class="alden-body"></div>
    <div id="alden-actions" class="alden-actions"></div>
    <form id="alden-ask-form" class="alden-ask-form hidden">
      <input id="alden-ask-input" type="text" placeholder="Ask Alden about the plot, a rumor, or what to do next..." autocomplete="off" />
      <button type="submit" id="alden-ask-send" class="alden-btn primary">Ask</button>
    </form>
  `;
  document.body.appendChild(card);

  card.querySelector("#alden-close").addEventListener("click", closeAldenCard);
  card.querySelector("#alden-ask-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const inp = card.querySelector("#alden-ask-input");
    const q = (inp.value || "").trim();
    if (!q || aldenState.busy) return;
    inp.value = "";
    await askAldenLive(q);
  });
}

function renderAldenCard() {
  ensureAldenDOM();
  const card = document.getElementById("alden-card");
  const dot = document.getElementById("alden-dot");
  const data = aldenState.currentCard;

  if (dot) dot.classList.toggle("hidden", !aldenState.unread || aldenState.open);
  if (!card || !data) return;

  card.querySelector("#alden-tag").textContent = data.tag || "📖 Story Guidance";
  card.querySelector("#alden-title").textContent = data.title || "";
  card.querySelector("#alden-body").textContent = data.text || "";

  const actEl = card.querySelector("#alden-actions");
  actEl.innerHTML = "";

  if (data.trackTarget) {
    const trBtn = document.createElement("button");
    trBtn.type = "button";
    trBtn.className = "alden-btn accent";
    trBtn.textContent = `🧭 Track ${data.trackTarget.name}`;
    trBtn.onclick = () => {
      trackAldenTarget(data.trackTarget);
      trBtn.textContent = `✓ Tracking ${data.trackTarget.name}`;
      trBtn.disabled = true;
    };
    actEl.appendChild(trBtn);
  }

  const askBtn = document.createElement("button");
  askBtn.type = "button";
  askBtn.className = "alden-btn";
  askBtn.textContent = aldenState.askOpen ? "Hide Question Box" : "💬 Ask Alden…";
  askBtn.onclick = () => {
    aldenState.askOpen = !aldenState.askOpen;
    const form = card.querySelector("#alden-ask-form");
    form.classList.toggle("hidden", !aldenState.askOpen);
    if (aldenState.askOpen) card.querySelector("#alden-ask-input").focus();
    askBtn.textContent = aldenState.askOpen ? "Hide Question Box" : "💬 Ask Alden…";
  };
  actEl.appendChild(askBtn);

  const nextBtn = document.createElement("button");
  nextBtn.type = "button";
  nextBtn.className = "alden-btn";
  nextBtn.textContent = "🗣️ Rumor / Plot Hint";
  nextBtn.onclick = () => {
    const next = pickNextAldenBeat(true);
    if (next) openAldenCard(next, { auto: false });
  };
  actEl.appendChild(nextBtn);

  const form = card.querySelector("#alden-ask-form");
  form.classList.toggle("hidden", !aldenState.askOpen);
}

let _aldenOpenSeq = 0;
let _aldenPoolWarmed = false;

function isAldenBlockedByModal() {
  return Array.from(
    document.querySelectorAll(".modal-backdrop, #alignment-modal, #noticeboard-modal, #creator-screen, #ew-chapter-modal, #ew-worldmap-modal, #ew-recruit-modal")
  ).some((el) => {
    if (!el || el.classList.contains("hidden") || el.style?.display === "none") return false;
    if (el.matches("#ew-chapter-modal, #ew-worldmap-modal") && !el.classList.contains("open")) return false;
    return typeof window === "undefined" || !window.getComputedStyle || window.getComputedStyle(el).display !== "none";
  });
}

async function warmAldenVoicePool() {
  const pool = [...LORE_POOL, ...TIP_POOL];
  for (const item of pool) {
    if (isVoiceMuted()) return;
    if (item && item.text) {
      await preloadDMVoice(item.text);
      await new Promise((r) => setTimeout(r, 120));
    }
  }
}

export async function openAldenCard(cardData, { auto = true, syncVoice = true } = {}) {
  if (!cardData) return;
  ensureAldenDOM();
  if (auto && isAldenBlockedByModal()) {
    aldenState.currentCard = cardData;
    aldenState.unread = true;
    const dot = document.getElementById("alden-dot");
    if (dot) dot.classList.remove("hidden");
    return;
  }
  const seq = ++_aldenOpenSeq;
  if (syncVoice && cardData.text && !isVoiceMuted()) {
    await preloadDMVoice(cardData.text, { timeoutMs: 4500 });
    if (seq !== _aldenOpenSeq) return;
    if (auto && (viewState?.mode === "combat" || isAldenBlockedByModal())) {
      aldenState.currentCard = cardData;
      aldenState.unread = true;
      const dot = document.getElementById("alden-dot");
      if (dot) dot.classList.remove("hidden");
      return;
    }
  }
  aldenState.currentCard = cardData;
  aldenState.open = true;
  aldenState.unread = false;
  if (auto) {
    aldenState.lastPopupAt = Date.now();
    aldenState.stepsSincePopup = 0;
  }
  renderAldenCard();
  const card = document.getElementById("alden-card");
  if (card) card.classList.remove("hidden");
  if (cardData.text) speakDM(cardData.text);
}

export function closeAldenCard() {
  _aldenOpenSeq += 1;
  aldenState.open = false;
  aldenState.askOpen = false;
  const card = document.getElementById("alden-card");
  if (card) card.classList.add("hidden");
  stopDMVoice();
  const dot = document.getElementById("alden-dot");
  if (dot) dot.classList.toggle("hidden", !aldenState.unread);
}

async function askAldenLive(question) {
  const card = document.getElementById("alden-card");
  const sendBtn = card?.querySelector("#alden-ask-send");
  const bodyEl = card?.querySelector("#alden-body");
  aldenState.busy = true;
  if (sendBtn) { sendBtn.disabled = true; sendBtn.textContent = "…"; }
  if (bodyEl) bodyEl.textContent = "Alden strokes his grey beard, considering your question…";

  try {
    const promptLine = `Player asks Alden the Grey (wise in-world chronicler & guide, answer concisely in 2-3 sentences with actionable frontier advice grounded strictly in actual Elderwild mechanics: hex overworld travel, towns/taverns/elder halls/keeps, Treasure Maps for hidden vaults, Cartographer Charts, keyless Lockpicking skill + Tallow Oil, Wands with 4 prepared spells in Loadout, Character Profile for attributes/perks, camping on the overworld, and level-scaled companions up to 3—never invent mechanics or landmarks that do not exist, no meta tags): ${question}`;
    const res = await fetch("/api/dm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        character: store.character,
        atlasState: store.atlasState,
        crisisState: store.crisisState || {},
        summary: store.storySummary || "",
        recentTurns: promptLine
      })
    });
    const data = await res.json().catch(() => ({}));
    const raw = data.reply || data.text || data.response || data.error || "The road keeps its secrets for now—try asking again in a moment.";
    const clean = stripEngineTags(raw) || "Keep your lantern trimmed and your compass true, traveler.";
    if (!isVoiceMuted()) await preloadDMVoice(clean, { timeoutMs: 4500 });
    aldenState.currentCard = {
      tag: "🧙 Alden Answers",
      title: `“${question.slice(0, 48)}${question.length > 48 ? "…" : ""}”`,
      text: clean
    };
    renderAldenCard();
    speakDM(clean);
  } catch (err) {
    aldenState.currentCard = {
      tag: "🧙 Alden the Grey",
      title: "Lost in the Mist",
      text: "My voice cannot reach across the ether right now (make sure server.py is running)."
    };
    renderAldenCard();
  } finally {
    aldenState.busy = false;
    const sb = document.getElementById("alden-ask-send");
    if (sb) { sb.disabled = false; sb.textContent = "Ask"; }
  }
}

function canAutoPop() {
  const stage = document.getElementById("game-stage");
  if (!stage || stage.classList.contains("hidden")) return false;
  if (!store.character) return false;
  if (viewState?.mode === "combat") return false;
  if (aldenState.open) return false;
  if (document.getElementById("ew-recruit-modal") || document.getElementById("ew-comp-save-modal")) return false;
  return (Date.now() - aldenState.lastPopupAt >= MIN_POPUP_MS) && (aldenState.stepsSincePopup >= MIN_POPUP_STEPS);
}

function initAldenWatcher() {
  ensureAldenDOM();
  cleanDrawerClutter();

  setInterval(() => {
    cleanDrawerClutter();
    const stage = document.getElementById("game-stage");
    const dock = document.getElementById("alden-dock");
    if (!dock) return;
    const inGame = Boolean(stage && !stage.classList.contains("hidden") && store.character);
    dock.classList.toggle("hidden", !inGame);
    if (!inGame) return;

    if (!_aldenPoolWarmed) {
      _aldenPoolWarmed = true;
      setTimeout(() => { void warmAldenVoicePool(); }, 3500);
    }

    if (viewState?.mode === "combat" && aldenState.open) {
      closeAldenCard();
    }

    const pos = store.atlasState?.playerPos;
    if (pos) {
      const key = `${pos.q},${pos.r}`;
      if (aldenState.lastPosKey && aldenState.lastPosKey !== key) {
        aldenState.stepsSincePopup += 1;
        if (canAutoPop()) {
          const beat = pickNextAldenBeat(false);
          if (beat) void openAldenCard(beat, { auto: true });
        }
      }
      aldenState.lastPosKey = key;
    }

    if (!aldenState.seenKeys.has("intro_plot") && viewState?.mode !== "combat" && !aldenState.open) {
      const intro = pickNextAldenBeat(false);
      if (intro) {
        if (intro.text) void preloadDMVoice(intro.text);
        setTimeout(() => {
          if (viewState?.mode !== "combat" && !aldenState.open) void openAldenCard(intro, { auto: true });
        }, 1800);
      }
    }
  }, 850);

  window.addEventListener("elderwild-xp-gained", (ev) => {
    const d = ev?.detail;
    if (!d?.leveledUp) return;
    openAldenCard({
      tag: "✨ Milestone",
      title: `Level ${d.newLevel} Reached`,
      text: `You grow stronger, ${store.character?.name || "traveler"}. Click your Level pill to open your Character Profile and spend your new attribute point—your party capacity and companion level cap grow as you rise.`
    }, { auto: true });
  });

  window.addEventListener("elderwild-comp-levelup", (ev) => {
    const list = ev?.detail?.leveled || [];
    if (!list.length || viewState?.mode === "combat") return;
    const first = list[0];
    openAldenCard({
      tag: "🤝 Party Bond",
      title: `${first.name} Reached Level ${first.level}`,
      text: `Hard roads forge steadfast allies. ${first.name} has grown sharper in battle and far more loyal to your banner.`
    }, { auto: true });
  });

  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && aldenState.open) {
      closeAldenCard();
    }
  });
}

window.aldenDM = { open: openAldenCard, close: closeAldenCard, ask: askAldenLive };

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initAldenWatcher);
} else {
  initAldenWatcher();
}
