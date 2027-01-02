import io
import json
import sys
import types
import unittest
from email.message import Message
from unittest import mock

import server


class ServerHelperTests(unittest.TestCase):
    def test_compute_compass_note_sorts_by_distance_and_skips_hidden(self):
        atlas = {
            "playerPos": {"q": 0, "r": 0},
            "nodes": {
                "origin": {"name": "Aldervale", "q": 0, "r": 0, "status": "visited"},
                "far": {"name": "Iron Peak", "q": 6, "r": -12, "status": "known"},
                "near": {"name": "Millford", "q": 4, "r": 0, "status": "known"},
                "secret": {"name": "Hidden Crypt", "q": 1, "r": 0, "status": "hidden"},
            },
        }
        note = server.compute_compass_note(atlas)
        self.assertIn("Millford (East, 1 mi)", note)
        self.assertIn("Iron Peak (North, 3 mi)", note)
        self.assertNotIn("Hidden Crypt", note)
        self.assertNotIn("Aldervale", note)
        self.assertLess(note.index("Millford"), note.index("Iron Peak"))

    def test_sanitize_chat_purchase_blocks_unpaid_loot_and_coin(self):
        prompt = "Player: I want to buy the iron longsword from the smith."
        reply = "The smith slides it across. [LOOT: Iron Longsword | type:weapon] [COIN: -5g]"
        cleaned = server.sanitize_chat_purchase(prompt, reply, copper_amt=0)
        self.assertNotIn("[LOOT:", cleaned)
        self.assertNotIn("[COIN:", cleaned)
        self.assertIn("Shop Counter", cleaned)

    def test_sanitize_chat_purchase_leaves_non_buy_turns_intact(self):
        prompt = "Player: I search the fallen bandit's satchel."
        reply = "You find a pouch of silver. [COIN: +4s]"
        cleaned = server.sanitize_chat_purchase(prompt, reply, copper_amt=0)
        self.assertEqual(cleaned, reply)

    def test_roll_travel_encounter_requires_hex_move_encounter(self):
        self.assertEqual(server.roll_travel_encounter("Player: Hello barkeep."), "")
        self.assertEqual(
            server.roll_travel_encounter("Player: [HEX_MOVE: Forest (1, 0)]"), ""
        )
        res = server.roll_travel_encounter(
            "Player: [HEX_MOVE: Forest (1, 0) | ENCOUNTER]",
            crisis_state={"local": {"title": "Ash Riders", "goal": "Clear the ford"}},
        )
        self.assertIn("HIDDEN TRAVEL ENCOUNTER", res)
        self.assertIn("Ash Riders", res)

    def test_clean_tts_text_strips_tags_and_markdown(self):
        raw = "DM: **Mist** curls over [ACTION: Look around | kind:scene] the *bridge*."
        self.assertEqual(server._clean_tts_text(raw), "Mist curls over the bridge.")
        self.assertEqual(len(server._clean_tts_text("a" * 2000)), 1200)

    def test_synthesize_kokoro_wav_caches_repeat_calls(self):
        calls = []

        class FakeKokoro:
            def create(self, text, voice=None, speed=None, lang=None):
                calls.append((text, voice, speed, lang))
                return [0.0, 0.1, -0.1], 24000

        fake_sf = types.SimpleNamespace(
            write=lambda buf, samples, sr, format="WAV": buf.write(b"RIFFFAKEWAV")
        )
        server._TTS_CACHE.clear()
        try:
            with mock.patch.dict(sys.modules, {"soundfile": fake_sf}), mock.patch.object(
                server, "_get_kokoro", return_value=FakeKokoro()
            ):
                w1 = server.synthesize_kokoro_wav("Hello traveler.", voice="bm_george", speed=1.0)
                w2 = server.synthesize_kokoro_wav("Hello traveler.", voice="bm_george", speed=1.0)
                w3 = server.synthesize_kokoro_wav("Different line.", voice="bm_george", speed=1.0)
            self.assertEqual(w1, b"RIFFFAKEWAV")
            self.assertEqual(w2, b"RIFFFAKEWAV")
            self.assertEqual(w3, b"RIFFFAKEWAV")
            self.assertEqual(len(calls), 2)
        finally:
            server._TTS_CACHE.clear()


class ServerHttpTests(unittest.TestCase):
    def _invoke(self, method, path, body=b""):
        h = server.Handler.__new__(server.Handler)
        h.path = path
        h.command = method
        h.request_version = "HTTP/1.1"
        h.headers = Message()
        if body:
            h.headers["Content-Length"] = str(len(body))
        h.rfile = io.BytesIO(body)
        h.wfile = io.BytesIO()
        h.status_code = None
        h.resp_headers = {}

        def send_response(code, message=None):
            h.status_code = code

        def send_header(k, v):
            h.resp_headers[k] = v

        def end_headers():
            pass

        h.send_response = send_response
        h.send_header = send_header
        h.end_headers = end_headers

        if method == "GET":
            h.do_GET()
        elif method == "POST":
            h.do_POST()
        return h.status_code, h.resp_headers, h.wfile.getvalue()

    def test_index_and_dm_html_served_no_store(self):
        code, headers, body = self._invoke("GET", "/")
        self.assertEqual(code, 200)
        self.assertIn("text/html", headers["Content-Type"])
        self.assertEqual(headers["Cache-Control"], "no-store")
        self.assertIn("Elderwild", body.decode("utf-8"))

        code2, headers2, _ = self._invoke("GET", "/dm.html")
        self.assertEqual(code2, 200)
        self.assertIn("text/html", headers2["Content-Type"])

    def test_mp3_mime_and_cache_headers(self):
        code, headers, body = self._invoke("GET", "/static/audio/Town.mp3")
        self.assertEqual(code, 200)
        self.assertEqual(headers["Content-Type"], "audio/mpeg")
        self.assertIn("max-age=86400", headers["Cache-Control"])
        self.assertGreater(len(body), 1000)

    def test_blocks_secret_files_and_path_traversal(self):
        for bad_path in ("/.env", "/server.py", "/static/../../.env"):
            code, _, _ = self._invoke("GET", bad_path)
            self.assertEqual(code, 404, msg=f"Expected 404 for {bad_path}")

    def test_unknown_post_endpoint_returns_404_json(self):
        code, headers, body = self._invoke("POST", "/api/does-not-exist", b"{}")
        self.assertEqual(code, 404)
        self.assertIn("application/json", headers["Content-Type"])
        payload = json.loads(body.decode("utf-8"))
        self.assertIn("error", payload)


if __name__ == "__main__":
    unittest.main()
