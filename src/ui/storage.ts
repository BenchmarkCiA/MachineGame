// localStorage wrapper. Keys keep the prototype's "kontra_" prefix so progress carries over.
export const store = {
  get<T>(k: string, d: T): T { try { const v = localStorage.getItem('kontra_' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k: string, v: unknown) { try { localStorage.setItem('kontra_' + k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } },
};
