// Minimal browser global shims so Elderwild ES modules run cleanly under `node --test`.
const _storage = new Map();

globalThis.localStorage = {
  getItem(k) { return _storage.has(String(k)) ? _storage.get(String(k)) : null; },
  setItem(k, v) { _storage.set(String(k), String(v)); },
  removeItem(k) { _storage.delete(String(k)); },
  clear() { _storage.clear(); }
};

if (typeof globalThis.CustomEvent === "undefined") {
  globalThis.CustomEvent = class CustomEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.detail = init.detail;
    }
  };
}

if (typeof globalThis.window === "undefined") {
  const listeners = new Map();
  globalThis.window = {
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatchEvent(ev) {
      const set = listeners.get(ev?.type);
      if (set) for (const fn of set) fn(ev);
      return true;
    },
    location: { search: "" }
  };
}
