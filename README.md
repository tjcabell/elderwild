# Elderwild

A dark fantasy, engine-authoritative hex-crawl RPG with an HTML5 Canvas 2.5D/isometric overworld, local dungeon/town submaps, turn-based tactical combat, an AI Dungeon Master powered by Gemini, and optional local Kokoro-82M voice synthesis.

## Features

- **Hex-Crawl Overworld & Local Submaps**: Wrapping hex world with biomes, weather, lighting/line-of-sight, landmarks, and enterable towns, ruins, caves, and shrines (`static/js/world.js`, `static/js/app.js`).
- **Tactical Hex Combat**: Turn-based combat with stances (Attack, Brace, Taunt, Heal), spells, status effects, and companion allies (`static/js/combat.js`).
- **Engine-Authoritative AI DM**: Mechanical state (HP, coins, gear, rolls, quests, alignment, consequences) is owned by the engine while Gemini narrates the world and NPCs (`server.py`, `static/js/dm.js`, `static/js/canned.js`).
- **Alden the Grey**: Built-in CRPG chronicler and rumor/plot guide (`static/js/alden.js`).
- **Behind the DM Screen**: Companion campaign inspector at `/dm.html` for managing the consequence ledger, escalation clock, crises, and raw `localStorage` save state.
- **Audio & Voice**: Adaptive Web Audio SFX, ambient soundtrack, and optional local Kokoro-82M neural TTS with browser speech fallback (`static/js/audio.js`).

## Quick Start

1. **Configure environment**
   ```bash
   cp .env.example .env
   ```
   Set `GEMINI_API_KEY` in `.env`.

2. **Run the server**
   The core game server uses only the Python standard library:
   ```bash
   python3 server.py
   ```
   Open [http://127.0.0.1:8000](http://127.0.0.1:8000) in your browser (DM screen at `/dm.html`).

3. **Optional: Enable local Kokoro-82M DM Voice**
   ```bash
   python3 -m venv .venv
   source .venv/bin/activate
   pip install -r requirements.txt
   ```
   Download the Kokoro v1.0 ONNX model files (`kokoro-v1.0.onnx` and `voices-v1.0.bin`) from the `kokoro-onnx` releases and place them in `models/`:
   ```text
   models/
   ├── kokoro-v1.0.onnx
   └── voices-v1.0.bin
   ```
   (If the model files are not installed, the client falls back to browser speech synthesis.)
