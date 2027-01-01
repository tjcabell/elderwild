// ============================================================================
// Alden the Grey — Retro CRPG Chronicler, Plot Guide, Rumors & Free-Form DM
// ============================================================================
import { store, saveState, esc } from "./state.js";
import { viewState, axialDist, compassBearing as owCompassBearing, fmtMiles } from "./world.js";
import { speakDM, stopDMVoice } from "./audio.js";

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
    key: "lore_waystones",
    tag: "📜 Ancient Lore",
    title: "The Old Frontier Markers",
    text: "Before the border roads fell quiet, the Wardens raised cairns at every crossroads. Even where towns have crumbled, the stones still point toward forgotten vaults."
  },
  {
    key: "lore_iron_oath",
    tag: "📜 Ancient Lore",
    title: "Companions of the Road",
    text: "Sellswords walk for coin at first, traveler—never forget that. Fight beside them, keep their wages paid, and share what you uncover; loyalty turns a hireling into a sworn shield."
  },
  {
    key: "lore_underworld",
    tag: "📜 Ancient Lore",
    title: "What Sleeps Beneath",
    text: "Every barrow and sunken crypt along the Elderwild holds more than bones. Bring torches, check the corners, and keep a healing draught close before descending a second stair."
  },
  {
    key: "lore_crowns",
    tag: "📜 Ancient Lore",
    title: "The Shifting Frontier",
    text: "The lords in the keeps watch their borders closely, yet beasts and raiders still slip through the timberline. Clearing tavern bounties and hall charters is how a wanderer earns a name."
  }
];

const TIP_POOL = [
  {
    key: "tip_high_ground",
    tag: "🧭 Survival Tip",
    title: "Take the High Ground",
    text: "In open-air skirmishes, claim the pale sunlit hexes whenever you can—high ground grants +2 ATK and lets your archers dominate the field."
  },
  {
    key: "tip_search",
    tag: "🧭 Survival Tip",
    title: "Search After the Dust Settles",
    text: "Don't rush off after a clear. Searching the area can turn up coin, supplies, or even a +1 gear upgrade for one of your companions."
  },
  {
    key: "tip_tavern_hire",
    tag: "🧭 Survival Tip",
    title: "Strength in Numbers",
    text: "Check the Tavern Hire board whenever you visit a settlement. Each visit brings a fresh roster of mercenaries—a healer or vanguard beside you doubles your odds in the wilds."
  },
  {
    key: "tip_compass",
    tag: "🧭 Survival Tip",
    title: "Follow the Pulsing Border",
    text: "Track any rumor, contract, or chapter lead to light up its pulsing hex border across the frontier map."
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
  const isTurnIn = gate.status === "ready_to_turn_in" || gate.status === "bypassed";
  const hasTarget = typeof gate.targetQ === "number" && typeof gate.targetR === "number";

  if (isTurnIn) {
    const dest = { q: gate.turnInQ ?? 0, r: gate.turnInR ?? 0 };
    const dist = hexDist(pos, dest);
    const dir = compassBearing(pos, dest);
    const name = gate.turnInName || "Aldervale";
    return {
      key: `chap_turnin_${gate.chapter || 1}`,
      tag: "📖 Main Plot",
      title: `Return to ${name}`,
      text: dist === 0
        ? `You've done what was asked, traveler. Step inside ${name} and report your success to advance the chapter.`
        : `Your task is complete! Make your way ${fmtMiles(dist)} ${dir} back to ${name} to report in and unlock the next chapter.`,
      trackTarget: { id: `chap_turnin_${dest.q}_${dest.r}`, name, q: dest.q, r: dest.r }
    };
  }

  if (hasTarget) {
    const dest = { q: gate.targetQ, r: gate.targetR };
    const dist = hexDist(pos, dest);
    const dir = compassBearing(pos, dest);
    const name = gate.targetName || gate.lairName || "your chapter objective";
    return {
      key: `chap_obj_${gate.chapter || 1}_${dest.q}_${dest.r}`,
      tag: "📖 Main Plot",
      title: `Next Step: ${name}`,
      text: dist === 0
        ? `You stand at ${name}. Enter the area, steel your party, and see the matter through.`
        : `The main thread leads ${fmtMiles(dist)} ${dir} to ${name}. Track it on your compass and prepare your party before stepping inside.`,
      trackTarget: { id: `chap_obj_${dest.q}_${dest.r}`, name, q: dest.q, r: dest.r }
    };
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
      text: "You're bleeding badly, friend. Patch up from your Loadout or fall back to the nearest Tavern hearth before another ambush catches you on the road."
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

export function openAldenCard(cardData, { auto = true } = {}) {
  if (!cardData) return;
  ensureAldenDOM();
  const blockingModalOpen = Array.from(
    document.querySelectorAll(".modal-backdrop, #alignment-modal, #noticeboard-modal, #creator-screen, #ew-chapter-modal, #ew-worldmap-modal, #ew-recruit-modal")
  ).some((el) => {
    if (!el || el.classList.contains("hidden") || el.style?.display === "none") return false;
    if (el.matches("#ew-chapter-modal, #ew-worldmap-modal") && !el.classList.contains("open")) return false;
    return typeof window === "undefined" || !window.getComputedStyle || window.getComputedStyle(el).display !== "none";
  });
  if (auto && blockingModalOpen) {
    aldenState.currentCard = cardData;
    aldenState.unread = true;
    const dot = document.getElementById("alden-dot");
    if (dot) dot.classList.remove("hidden");
    return;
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
    const promptLine = `Player asks Alden the Grey (wise in-world chronicler & guide, answer concisely in 2-3 sentences with actionable frontier advice, plot guidance, or lore, no meta tags): ${question}`;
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
          if (beat) openAldenCard(beat, { auto: true });
        }
      }
      aldenState.lastPosKey = key;
    }

    if (!aldenState.seenKeys.has("intro_plot") && viewState?.mode !== "combat" && !aldenState.open) {
      const intro = pickNextAldenBeat(false);
      if (intro) {
        setTimeout(() => {
          if (viewState?.mode !== "combat" && !aldenState.open) openAldenCard(intro, { auto: true });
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
      text: `You grow stronger, ${store.character?.name || "traveler"}. Spend your new attribute point in Loadout—and remember, your companions can now climb to Level ${d.newLevel} alongside you.`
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
