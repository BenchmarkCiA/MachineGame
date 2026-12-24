// localStorage wrapper. Keys keep the prototype's "kontra_" prefix so progress carries over.
export const store = {
  get<T>(k: string, d: T): T { try { const v = localStorage.getItem('kontra_' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  /** False when the browser refused (storage full or blocked): tell the player when it is their work. */
  set(k: string, v: unknown): boolean { try { localStorage.setItem('kontra_' + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
};
