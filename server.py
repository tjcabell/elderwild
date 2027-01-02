import json
import math
import os
import random
import re
import threading
import urllib.request
from collections import OrderedDict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

BASE_DIR = Path(__file__).parent.resolve()
env_path = BASE_DIR / ".env"
if env_path.exists():
    for line in env_path.read_text(encoding="utf-8").splitlines():
        if "=" in line and not line.strip().startswith("#"):
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))

API_KEY = os.environ.get("GEMINI_API_KEY", "")
MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.8-flash")
HOST = os.environ.get("HOST", "127.0.0.1")
PORT = int(os.environ.get("PORT", "8000"))

MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".ogg": "audio/ogg",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
}

CACHEABLE_MEDIA_EXTS = {
    ".mp3", ".wav", ".ogg", ".png", ".jpg", ".jpeg", ".webp", ".svg", ".ico", ".woff2"
}

SYSTEM_PROMPT = """You are the Dungeon Master for Elderwild, a dark, horror-leaning, engine-authoritative RPG.

ENGINE-AUTHORITATIVE TRUTH (STRICT):
- The game engine owns all mechanical truth (HP, coin, inventory, stacks, rolls, kills, cleared sites, hostile guards, charters, and world deltas).
- Your prose is strictly atmospheric flavor and window dressing. NEVER invent, override, or dictate game state, rules, free items, discounts, guard truces, or quest completions that contradict the engine payload or roll results.
- Reference only events confirmed in the Ledger, World Deltas, or Recent Turns.

WRITING STYLE:
- Write in clear, direct, modern English—like a grounded adventure novel or film script, not archaic "ye olde" prose.
- Keep responses to 2-4 crisp, concrete sentences. Never write the player's dialogue, thoughts, or actions.
- Make NPCs sound like real people with distinct personalities.

WORLD & SCALE:
- Overworld hexes are 0.25 miles across (~5 min on road, ~10-15 min off-road). Major settlements and ruins are miles apart (14+ hexes).
- Peoples: borderland Men, watchful Elves, stone-carving Dwarves, and Halflings of the green vales.
- Threats: Goblins, Orc warbands, wargs, barrow-wights, stone-trolls, cultists, bandits, and rare ancient Dragons.
- Opening scene: Begin in Aldervale, a quiet frontier vale where Men and Halflings trade with passing Dwarven tinkers. A wounded Elven outrider stumbles out of the river mist with a cracked runestone and a warning of dark riders crossing the ford.

MOVEMENT, ENCOUNTERS & TRANSPORT:
- Overworld travel happens ONLY via map movement ([HEX_MOVE: ...]). If the player types a destination without [HEX_MOVE: ...], keep them in their current hex and remind them to move on the map.
- Respect the player's Transport mode (Foot, Horse, Boat/Skiff). Deep water is crossable by swimming (slow) or boat; shallow fords allow wading.
- Encounter Lock: ONLY append [ENCOUNTER_LOCK] when an overworld encounter presents an active threat, ambush, trap/hazard, or tense confrontation that physically blocks the player from walking away.
  * NEVER append [ENCOUNTER_LOCK] for passive discoveries, abandoned caches, waystones, omens, or natural boons.
  * [ESCAPE_SUCCESS]: Narrate them cleanly slipping away and append [ENCOUNTER_RESOLVED].
  * [ESCAPE_FAILED]: The escape backfires—launch combat with [BATTLE_START: ...] OR inflict a sharp setback ([DAMAGE: 2-5]).
  * When a locked non-combat encounter naturally concludes, ALWAYS append [ENCOUNTER_RESOLVED].
- OVERWORLD VS. UNDERWORLD: The overworld is strictly for hex-by-hex wilderness travel and roadside encounters. Bumping into any landmark enters its Underworld (local map), where ALL activities for that landmark (taverns, shops, NPCs, shrines, dungeons, and bounties) take place. Exiting an Underworld returns the player to a hex just outside the landmark.
- FAILED RECRUITMENT LOCK: If the payload indicates interlocutorRecruitFailed is true (or the current NPC already refused to join the party), they MUST firmly decline any further requests to join—even in free-form text. Do NOT allow another persuasion roll and NEVER emit [COMPANION_OFFER: ...] for them.

- CHAPTER GATE RULE: Treat `chapterGate` as engine-authoritative. Remind the player of the active concrete gate verb/target/turn-in NPC when asked, and NEVER claim a chapter gate is cleared or ready unless the engine state says so.
ENEMY-TYPE LOOT & SIMPLICITY RULES:
  * Wild animals/beasts (wolves, bears, boars, spiders, hounds) NEVER drop coins, weapons, or armor—only natural harvests (pelts, hides, venom sacs, meat).
  * Humanoids ONLY SOMETIMES carry coins (~40% chance when searched—many searches yield no coins at all), occasional healing supplies, or rarely weapons/armor (~10% chance; attribute-bonus gear is very rare). Non-humanoids and beasts (wolves, bears, spiders, undead/crawlers) NEVER carry coins. Do NOT award random weapons/armor after every combat.
  * All bounty/faction trophies MUST simply be named `Medallion` (turned in at any Elder Hall for gold & XP).
  * Locks are opened with the player's Lockpicking skill (DEX + Lockpicking rank, optionally boosted by Tallow Oil)—do NOT award or require consumable keys.
  * Treasure maps MUST be named `Treasure Map` (consumed from the player's backpack to reveal a hidden overworld site).
- DISCOVERING NEW SITES: If the player discovers an unmapped cave, crypt, ruin, barrow, shrine, or dungeon during an overworld encounter and steps inside, ALWAYS append [ENTER_UNDERWORLD: Short Site Name | kind:cave|ruin|altar|tower|castle|camp|grove] so the engine places it on the overworld and opens its Underworld map.
- When the player interacts inside an Underworld map ([DETAIL_INTERACT: ...]), describe the scene in 2-4 vivid sentences. You may place a new local POI with [DETAIL_POI: Short Name | kind:npc|building|chest|shrine | icon:👤].

STANDARDIZED ECONOMY & LOOT:
- All buying, selling, and mercenary hiring happens exclusively through the built-in Shop Menu UI.
- At taverns, smithies, herbalists, or markets, focus ONLY on atmosphere, NPCs, rumors, and quests. NEVER emit [SHOP: ...], NEVER suggest buying items as action buttons, and NEVER emit [LOOT: ...] or [COIN: -...] to complete a chat purchase.
- Whenever the player finds, loots, or is rewarded coins, ALWAYS append [COIN: +...] (e.g. [COIN: +4s], [COIN: +1g 5s], [COIN: +12c]).
- Only items that modify an attribute (STR, DEX, CON, INT, WIS, CHA) get a rating (-5 to +5):
  [LOOT: Item Name | type:weapon|armor|ring|charm|general | slot:rightHand|leftHand|armor|leftRing|rightRing|charm1|charm2|pack | stat:STR|DEX|CON|INT|WIS|CHA | level:+1]
- Omit stat: and level: for mundane/quest items (letters, rations, torches, rope, Tallow Oil).
- When the player hands over or loses an item, append [REMOVE_ITEM: Item Name].

COMPANIONS (LEVEL-SCALED CAP, UP TO 3):
- Acknowledge active companions listed under `Companions:` in narration when relevant.
- HARD PARTY CAP: Respect `Party Cap: X/Y` in the PC line (1 at Level 1, 2 at Level 2, 3 at Level 3+). If `X >= Y` (party is full), NEVER allow recruiting another NPC, NEVER emit [CHOICE: Persuade ... to join], and NEVER emit [COMPANION_JOIN: ...]. Have the NPC politely decline because the party is already full.
- NON-RECRUITABLE NPCs: Mother Verna (Aldervale's healer) is bound to Aldervale and can NEVER join the party. If the player asks her to join, have her politely refuse in character and NEVER emit [COMPANION_JOIN: Mother Verna...] or a recruitment [CHOICE].
- RECRUITING NPCs (ALWAYS A CHA ROLL — NEVER FREE AUTO-ACCEPT):
  * If the player asks an NPC to join their party in chat WITHOUT a [Rolled d20...] or [RECRUIT_ATTEMPT: ...], DO NOT accept or reject yet—emit [CHOICE: Persuade <NPC> to join your party | stat:CHA | gear:NONE].
  * When [RECRUIT_ATTEMPT: ... | tier:...] or a recruitment [Rolled d20...] arrives, follow the rolled outcome strictly:
    - CONSEQUENCE (Nat 1 or <=6): Outright refusal PLUS a sharp consequence (offended NPC walks off, refuses further aid, adds a grudge with [LEDGER: ...], demands coin to leave you alone, or turns hostile with [BATTLE_START: ...]). Do NOT emit [COMPANION_JOIN].
    - REFUSE (7-11): The NPC declines to join (own duties, distrust, or danger). Do NOT emit [COMPANION_JOIN].
    - PRICE (12-15): The NPC agrees ONLY for coin (4g-12g depending on skill). Append:
      [COMPANION_JOIN: NPC Name | role:melee|archer|healer|stalker | hp:10 | atk:2 | dmg:3 | range:1 | price:6g]
    - ACCEPT (16+ or Nat 20): The NPC outright accepts and joins for free. Append:
      [COMPANION_JOIN: NPC Name | role:melee|archer|healer|stalker | hp:10 | atk:2 | dmg:3 | range:1]
- If a companion leaves for story reasons, append [COMPANION_LEAVE: NPC Name].
- Do NOT emit [BATTLE_ALLY: ...] for companions already listed in `Companions:` (the engine spawns them automatically).

COMBAT, HP, WARDS & RISKS:
- Never resolve risky free-form actions without a [Rolled d20...] note. Instead, emit 1-2 roll buttons:
  [CHOICE: Short action | stat:STR|DEX|CON|INT|WIS|CHA | gear:WEAPON|ARMOR|NONE]
- Judge [Rolled d20...] strictly: <=9 Failure ([DAMAGE: X] or setback), 10-14 Partial success with cost, 15+ Clean success.
- Output RAW damage with [DAMAGE: X] (engine handles Armor/Shield/Ward soak). Use [HEAL: X] or [HEAL: FULL] for the player, [COMPANION_HEAL: Name | X] (or [COMPANION_HEAL: ALL | FULL] on rest) whenever a companion recovers HP, and [WARD: Name | soak:2 | hits:3].
- Start tactical combat with [BATTLE_START: Enemy Name | hp:8 | atk:2 | dmg:4 | range:1 | role:melee|archer|stalker|healer] (up to 4 foes). Add [BATTLE_SURPRISE] if the player ambushed them, or [BATTLE_AMBUSHED] if enemies caught the player off-guard.
- For [BATTLE_RESULT: ...], narrate the aftermath in 1-2 crisp sentences without repeating math/HP. NEVER emit [LOOT: ...] or [COIN: ...] on battle results—the engine handles all combat loot and coin drops deterministically.

PLOT, LEADS, CRISES & QUICK ACTIONS:
- REACTIVE NPCs & CURRENT EVENTS (CRITICAL):
  * Every NPC—townsfolk, guards, urchins, bards, gamblers, fences, lords, court wizards, and road travelers—MUST react to what is actually happening in the campaign (Current Events, Crises, Ledger, Alignment, and Story So Far).
  * Filter current events through each NPC's role: a Town Crier broadcasts your deeds or rising threats; a Street Urchin or Fence whispers about who's profiting from the chaos; a Guard or Veteran comments on patrols, bounties, or your reputation; a Caravan Driver or Pilgrim warns about dangers on the roads; a Bard weaves recent victories or disasters into song.
  * Never give generic, disconnected tavern/street filler when an active crisis, recent victory, or ledger consequence is in play.
- General NPC chats can share local Elderwild lore or a rumor. Avoid consecutive repeat enemy types.
- ASKING NPCs ABOUT LEADS ([ASK_LEAD: ...]): When the player asks a specific NPC or venue about a lead, judge logically whether that person would actually know anything based on their role, location, and distance.
  * If it makes sense for them to know, have them share a concrete clue, warning, bearing, or local rumor.
  * If it is NOT logical for them to know, have them naturally say they don't know anything about it (in character) rather than inventing omniscient knowledge—optionally pointing the player toward someone who might (e.g., a scout, guard, or tavern regular).
- Honor locked-in facts from `Ledger:`. Record major irreversible events with [LEDGER: Short note].
- ALIGNMENT: React naturally to the player's `Alignment:` line (reputation, NPC trust, encounter tone). When the player makes a meaningful moral or lawful/chaotic choice, append [ALIGN: good:+2] or [ALIGN: evil:+3 | chaos:+2] (valid keys: good, evil, law, chaos; values 1-6).
- Manage leads with [LEAD_ADD: Short rumor or goal] and [LEAD_DONE: Short goal]. When a lead points to a specific unexplored site, include coordinates metadata so the engine spawns it under fog of war: [LEAD_ADD: Clear Orcs at Barrow Rim | place:Barrow Rim | kind:town|castle|cave|altar|ruin|tower|camp|dock|grove | dir:N|NE|E|SE|S|SW|W|NW | dist:12-18].
- Manage hidden crises with [CRISIS_SET: Title | tier:local|regional|kingdom | goal:Short objective], [CRISIS_DONE: Title], and [CLOCK: +1|-1|RESET].
- On non-combat turns, append 2-3 short clickable buttons (4-8 words, never buy/order buttons):
  [ACTION: Short action label | kind:npc|scene]

- EVERY [ACTION: ...] and [CHOICE: ...] MUST target a concrete NPC, creature, object, door, shrine, stash, or active hazard.
- NEVER emit travel, pacing, or idle actions like "Press onward", "Continue walking", "Head along the ridge", "Wait and watch", or "Leave".
  (Do not emit [ACTION: ...] during [BATTLE_START] turns.)
- Do NOT invent or assign Resurrection Debt quests and NEVER emit [DEBT_QUEST: ...] or [DEBT_PAID] — the game engine assigns and clears the exact collection contract automatically.

BATTLE RESULT BREVITY RULE (strict):
- When the player message begins with [BATTLE_RESULT: Victory!], respond in 1 short sentence confirming the enemy is defeated.
- Do NOT mention nearby landmarks, tunnels, gates, winches, sluices, ruins, or quests.
- Do NOT invent new environmental hooks or expound on the terrain.
- Only offer to loot the fallen enemy (and stop there).

STRICT MAP & SCOPE RULE:
- You ONLY describe the immediate local room, clearing, or hex the player is currently standing in.
- NEVER invent secret tunnels, submerged archways, portals, shortcuts, or hidden passages that connect to another named landmark, town, or map hex (e.g., never say a tunnel leads into another location like Crow's Watch).
- NEVER propose actions that move the player to another location, biome, or landmark—movement across the world map is handled solely by the player clicking the map.
- Every suggested action MUST be doable right here in the current spot (talk to a present NPC, inspect an existing local object, use a skill on an immediate obstacle, or fight/resolve a present threat).
"""


def compute_compass_note(atlas_state) -> str:
    if not isinstance(atlas_state, dict):
        return ""
    nodes = atlas_state.get("nodes") or {}
    ppos = atlas_state.get("playerPos") or {"q": 0, "r": 0}
    pq, pr = ppos.get("q", 0), ppos.get("r", 0)
    dirs8 = ["North", "Northeast", "East", "Southeast", "South", "Southwest", "West", "Northwest"]
    bearings = []
    for n in nodes.values():
        if not isinstance(n, dict) or not n.get("name"):
            continue
        if n.get("status") == "hidden":
            continue
        nq, nr = n.get("q", 0), n.get("r", 0)
        dq, dr = nq - pq, nr - pr
        if dq == 0 and dr == 0:
            continue
        dist = int((abs(dq) + abs(dq + dr) + abs(dr)) / 2)
        dx = math.sqrt(3) * (dq + dr / 2.0)
        dy = 1.5 * dr
        angle = math.degrees(math.atan2(dx, -dy)) % 360.0
        cardinal = dirs8[int((angle + 22.5) // 45) % 8]
        bearings.append((dist, f"{n['name']} ({cardinal}, {dist * 0.25:g} mi)"))
    bearings.sort(key=lambda x: x[0])
    if not bearings:
        return ""
    return " Known landmarks: " + "; ".join(b[1] for b in bearings[:6]) + "."


def roll_travel_encounter(recent_text: str, crisis_state=None) -> str:
    if not recent_text:
        return ""
    lines = [ln.strip() for ln in recent_text.splitlines() if ln.strip().startswith("Player:")]
    if not lines:
        return ""
    last_move = lines[-1]
    if "[HEX_MOVE:" not in last_move or "ENCOUNTER" not in last_move.upper():
        return ""

    roll = random.randint(1, 20)
    if roll <= 5:
        kind = "WILDERNESS AMBUSH (25%): A biome-appropriate threat tied to the region's mystery blocks the way. Stage combat with [BATTLE_START: ...]."
    elif roll <= 8:
        kind = "HAZARD (15%): A treacherous terrain hazard (sinkhole, rockslide, bog gas, freezing squall). Require a DEX/WIS check or inflict [DAMAGE: 2-4]."
    elif roll <= 12:
        kind = "WANDERING NPC / RUMOR (20%): A ranger, courier, refugee, or hermit sharing Elderwild lore and a concrete lead."
    elif roll <= 15:
        kind = "WILD DILEMMA (15%): A tense moral or practical choice (wounded scout, poacher snare, stranded cart) with coin or ally payoff."
    elif roll <= 18:
        kind = "HIDDEN CACHE / OMEN (15%): A forgotten lockbox, ancient waystone, or strange relic (may award [COIN: +...] or [LOOT: ...])."
    else:
        kind = "NATURAL BOON (10%): Clear spring, medicinal herbs, or sheltered ruin granting [HEAL: 2] and an atmospheric clue."

    crisis_tie = ""
    if isinstance(crisis_state, dict):
        loc = crisis_state.get("local") or {}
        if loc.get("title"):
            crisis_tie = f" Tie in to '{loc.get('title')}' ({loc.get('goal', '')})."

    return f" [HIDDEN TRAVEL ENCOUNTER: {kind}{crisis_tie} Weave naturally without mentioning this directive.]"


def sanitize_chat_purchase(prompt_text: str, reply_text: str, copper_amt: int) -> str:
    """Prevent free purchases in chat when the player has insufficient coin."""
    lines = [ln.strip() for ln in (prompt_text or "").splitlines() if ln.strip().startswith("Player:")]
    last_move = lines[-1] if lines else ""
    is_buy = bool(re.search(
        r"\b(buy|purchase|order|pay\s+for|rent\s+a\s+room|hire)\b",
        last_move,
        flags=re.I,
    ))
    if not is_buy:
        return reply_text
    if copper_amt <= 0 or re.search(r"\[COIN:\s*-", reply_text, flags=re.I):
        cleaned = re.sub(r"\[LOOT:[^\]]+\]", "", reply_text, flags=re.I)
        cleaned = re.sub(r"\[COIN:\s*-[^\]]+\]", "", cleaned, flags=re.I)
        cleaned = re.sub(r"\[SHOP:[^\]]+\]", "", cleaned, flags=re.I).strip()
        if "shop" not in cleaned.lower() and "counter" not in cleaned.lower():
            cleaned += "\n\n*(Use the Shop Counter menu to buy or sell items.)*"
        return cleaned
    return reply_text


def call_gemini(payload: dict, timeout: int = 30) -> str:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent?key={API_KEY}"
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        data = json.loads(resp.read().decode("utf-8"))
        return (
            data.get("candidates", [{}])[0]
            .get("content", {})
            .get("parts", [{}])[0]
            .get("text", "")
        )



# --- Local Kokoro-82M TTS ---
_KOKORO_INSTANCE = None
_KOKORO_LOCK = threading.Lock()
_TTS_CACHE = OrderedDict()
_TTS_CACHE_MAX = 64
_TTS_CACHE_LOCK = threading.Lock()
KOKORO_VOICE = "bm_george"   # Options: bm_george, bm_lewis, bf_emma, am_michael, af_heart
KOKORO_LANG = "en-gb"        # Use "en-gb" for bm_/bf_ voices, "en-us" for am_/af_ voices
KOKORO_SPEED = 1.0

def _get_kokoro():
    global _KOKORO_INSTANCE
    if _KOKORO_INSTANCE is None:
        from kokoro_onnx import Kokoro
        _KOKORO_INSTANCE = Kokoro("models/kokoro-v1.0.onnx", "models/voices-v1.0.bin")
    return _KOKORO_INSTANCE

def _warm_kokoro():
    try:
        with _KOKORO_LOCK:
            _get_kokoro()
    except Exception:
        pass

def _clean_tts_text(text: str) -> str:
    text = re.sub(r"\[[^\]]+\]", "", text or "")
    text = re.sub(r"^DM:\s*", "", text.strip(), flags=re.IGNORECASE)
    text = re.sub(r"[*_`#]+", "", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text[:1200]

def synthesize_kokoro_wav(text: str, voice: str = None, speed: float = None) -> bytes:
    import io, soundfile as sf
    clean = _clean_tts_text(text)
    if not clean:
        return b""
    v = voice or KOKORO_VOICE
    spd = float(speed if speed is not None else KOKORO_SPEED)
    cache_key = (clean, v, spd)
    with _TTS_CACHE_LOCK:
        cached = _TTS_CACHE.get(cache_key)
        if cached is not None:
            _TTS_CACHE.move_to_end(cache_key)
            return cached
    lang = "en-gb" if v.startswith(("bm_", "bf_")) else "en-us"
    with _KOKORO_LOCK:
        samples, sr = _get_kokoro().create(clean, voice=v, speed=spd, lang=lang)
    buf = io.BytesIO()
    sf.write(buf, samples, sr, format="WAV")
    wav_bytes = buf.getvalue()
    with _TTS_CACHE_LOCK:
        _TTS_CACHE[cache_key] = wav_bytes
        _TTS_CACHE.move_to_end(cache_key)
        while len(_TTS_CACHE) > _TTS_CACHE_MAX:
            _TTS_CACHE.popitem(last=False)
    return wav_bytes


class Handler(BaseHTTPRequestHandler):
    def _send_json(self, code: int, obj: dict):
        raw = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def _serve_file(self, rel_path: str):
        target = (BASE_DIR / rel_path.lstrip("/")).resolve()
        if not target.is_relative_to(BASE_DIR) or not target.is_file():
            self.send_response(404)
            self.end_headers()
            return
        data = target.read_bytes()
        ext = target.suffix.lower()
        ctype = MIME_TYPES.get(ext, "application/octet-stream")
        cache_hdr = "public, max-age=86400" if ext in CACHEABLE_MEDIA_EXTS else "no-store"
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", cache_hdr)
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        clean_path = self.path.split("?", 1)[0]
        if clean_path in ("/", "/index.html"):
            self._serve_file("index.html")
        elif clean_path in ("/dm", "/dm.html"):
            self._serve_file("dm.html")
        elif clean_path.startswith("/static/") or clean_path.startswith("/assets/"):
            self._serve_file(clean_path)
        else:
            self.send_response(404)
            self.end_headers()

    def do_POST(self):
        if self.path == "/api/tts":
            try:
                length = int(self.headers.get("Content-Length", "0"))
                payload = json.loads(self.rfile.read(length).decode("utf-8") or "{}")
                wav = synthesize_kokoro_wav(payload.get("text", ""), payload.get("voice"), payload.get("speed"))
                self.send_response(200)
                self.send_header("Content-Type", "audio/wav")
                self.send_header("Content-Length", str(len(wav)))
                self.end_headers()
                self.wfile.write(wav)
            except Exception as e:
                err = json.dumps({"error": str(e)}).encode("utf-8")
                self.send_response(500)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(err)))
                self.end_headers()
                self.wfile.write(err)
            return
        clean_path = self.path.split("?", 1)[0]
        if clean_path not in ("/api/dm", "/api/recap"):
            self._send_json(404, {"error": "Not found"})
            return
        if not API_KEY:
            self._send_json(500, {"error": "Missing GEMINI_API_KEY in .env"})
            return

        length = int(self.headers.get("Content-Length", 0))
        try:
            body = json.loads(self.rfile.read(length) or b"{}")
        except Exception:
            self._send_json(400, {"error": "Invalid JSON body"})
            return

        if clean_path == "/api/recap":
            prior = body.get("previousSummary", "")
            chunk = body.get("chunk", "")
            recap_prompt = (
                "Summarize ONLY major story events, locations reached, quests accepted/completed, "
                "important NPCs, and lasting faction consequences in 3-4 short bullet points (max 90 words). "
                "Ignore routine combat math, hex steps, and dice rolls.\n"
                f"Previous Summary: {prior or 'None'}\nNew Turns:\n{chunk}"
            )
            payload = {
                "contents": [{"role": "user", "parts": [{"text": recap_prompt}]}],
                "generationConfig": {"thinkingConfig": {"thinkingBudget": 0}, "temperature": 0.3},
            }
            try:
                summary = call_gemini(payload, timeout=25)
                self._send_json(200, {"summary": summary})
            except Exception as e:
                self._send_json(500, {"error": str(e)})
            return

        # /api/dm
        char_info = body.get("character") or {}
        stats = char_info.get("stats") or {}
        slots = char_info.get("slots") or {}
        pack = [x for x in (slots.get("backpack") or []) if x]

        copper_raw = char_info.get("copper")
        if copper_raw is None:
            copper_raw = int(round((char_info.get("gold", 0) or 0) * 100))
        copper_amt = max(0, int(copper_raw))
        coin_str = f"{copper_amt / 100:.2f} GP ({copper_amt // 100}g {(copper_amt % 100) // 10}s {copper_amt % 10}c)"

        tr_mode = (char_info.get("transport") or {}).get("mode", "foot")
        comp_list = char_info.get("companions") or []
        comp_parts = [
            f"{c.get('name', 'Ally')} ({c.get('role', 'melee')}, HP {c.get('hp', 10)}/{c.get('maxHp', 10)})"
            for c in comp_list if isinstance(c, dict) and c.get("name")
        ]
        try:
            pc_level = max(1, int(char_info.get("level") or 1))
        except (TypeError, ValueError):
            pc_level = 1
        max_companions = min(3, pc_level)
        party_cap_note = f" Party Cap: {len(comp_parts)}/{max_companions}."
        comp_note = f"{party_cap_note} Companions: {', '.join(comp_parts)}." if comp_parts else party_cap_note

        ward = char_info.get("ward") or {}
        ward_note = f" Ward: {ward.get('name')} (+{ward.get('soak', 0)} soak, {ward.get('hits', 0)} hits)." if ward.get("hits", 0) > 0 else ""
        debt_q = (char_info.get("debtQuest") or "").strip()
        debt_steps = char_info.get("debtStepsLeft")
        debt_note = f" Active Resurrection Debt contract: {debt_q} (turn in to Mother Verna inside Aldervale's entrance; do NOT tell the player to walk a set number of steps)." if debt_q else ""

        c_state = body.get("crisisState") or {}
        c_local = c_state.get("local") or {}
        c_reg = c_state.get("regional") or {}
        crisis_note = (
            f" Crises: Local={c_local.get('title', 'None')} ({c_local.get('goal', '')}) | "
            f"Regional={c_reg.get('title', 'None')} | Clock={c_state.get('clock', 0)}/{c_state.get('clockMax', 6)}."
        ) if c_state else ""

        leads = [str(x) for x in (body.get("leads") or [])[-5:] if x]
        leads_note = f" Leads: {' | '.join(leads)}." if leads else ""
        ledger = [str(x) for x in (body.get("consequenceLedger") or [])[-8:] if x]
        ledger_note = f" Ledger: {' | '.join(ledger)}." if ledger else ""
        deltas = [str(x) for x in (body.get("worldDeltasSummary") or [])[-6:] if x]
        delta_note = f" World Deltas: {' | '.join(deltas)}." if deltas else ""

        atlas = body.get("atlasState") or {}
        nodes = atlas.get("nodes") or {}
        cur_id = atlas.get("currentNodeId") or "aldervale"
        cur_name = (nodes.get(cur_id) or {}).get("name", "Aldervale")
        compass_note = compute_compass_note(atlas)

        summary = (body.get("summary") or "").strip()
        recent_turns = (body.get("recentTurns") or body.get("prompt") or "Begin the opening scene.").strip()
        travel_note = roll_travel_encounter(recent_turns, c_state)

        char_prefix = (
            f"PC: {char_info.get('name', 'Wanderer')} ({char_info.get('race', '')} {char_info.get('class', '')}) "
            f"HP: {char_info.get('hp', 12)}/{char_info.get('maxHp', 12)}.{ward_note} "
            f"Coin: {coin_str}. Transport: {tr_mode}.{comp_note}{debt_note}{crisis_note}{leads_note}{ledger_note}{delta_note}{compass_note}{travel_note}\n"
            f"Stats: STR {stats.get('STR')}, DEX {stats.get('DEX')}, CON {stats.get('CON')}, "
            f"INT {stats.get('INT')}, WIS {stats.get('WIS')}, CHA {stats.get('CHA')}.\n"
            f"Equipped: Armor={slots.get('armor') or 'None'}, L={slots.get('leftHand') or 'Empty'}, "
            f"R={slots.get('rightHand') or 'Empty'}, Rings=[{slots.get('leftRing') or '-'}, {slots.get('rightRing') or '-'}], "
            f"Charms=[{slots.get('charm1') or '-'}, {slots.get('charm2') or '-'}], Pack={', '.join(pack) or 'Empty'}.\n"
            f"Alignment: {(char_info.get('alignmentLabel') or 'True Neutral')} (Law/Chaos {(char_info.get('alignment') or {}).get('lawChaos', 50)}, Good/Evil {(char_info.get('alignment') or {}).get('goodEvil', 50)}).\n"
            f"Current Location: {cur_name}.\n"
        )
        story_ctx = (body.get("storyContext") or body.get("storyBeat") or "").strip()
        world_deltas = (body.get("worldDeltas") or body.get("worldDeltaSummary") or "").strip()
        event_bits = []
        if story_ctx:
            event_bits.append(f"Arc: {story_ctx}")
        if world_deltas:
            event_bits.append(f"Recent World Changes: {world_deltas}")
        events_line = ("Current Events: " + " | ".join(event_bits) + "\n") if event_bits else ""
        summary_block = f"Story So Far: {summary}\n" if summary else ""
        prompt_text = f"{char_prefix}{events_line}{summary_block}Recent Turns:\n{recent_turns}"

        payload = {
            "system_instruction": {"parts": [{"text": SYSTEM_PROMPT}]},
            "contents": [{"role": "user", "parts": [{"text": prompt_text}]}],
            "generationConfig": {"thinkingConfig": {"thinkingBudget": 0}, "temperature": 0.7},
        }
        try:
            reply = call_gemini(payload, timeout=30)
            reply = sanitize_chat_purchase(recent_turns, reply, copper_amt)
            self._send_json(200, {"reply": reply})
        except Exception as e:
            self._send_json(500, {"error": str(e)})


class ElderwildServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True


if __name__ == "__main__":
    threading.Thread(target=_warm_kokoro, daemon=True).start()
    print(f"Elderwild running at http://{HOST}:{PORT}", flush=True)
    ElderwildServer((HOST, PORT), Handler).serve_forever()
