// The player's library, kept in this browser (localStorage, "kontra_" keys):
//  - machines: named sandbox machines (the placed parts), with a small thumbnail;
//  - my levels: challenges made from a machine (versioned level JSON, validated on load).
// Also the two dialogs: the library itself and "turn into a challenge" (checks + findability).
import { allParts } from '../parts';
import { parseLevel, CURRENT_FORMAT } from '../levels/schema';
import { checkChallenge, goalCandidates, makeChallenge, removalSet } from '../levels/challenge';
import { decodeLevel, encodeLevel } from '../levels/share';
import { levelFile, machineFile, readKontraptziaFile } from '../levels/files';
import { repairPartIds } from '../levels/ids';
import { LEVELS } from '../levels';
import type { AnyPart, Level, Part } from '../sim/types';
import { drawWith } from '../render/draw';
import { sceneItems } from '../render/scene';
import { store } from './storage';

export interface Machine { id: string; name: string; updated: number; formatVersion: number; placed: AnyPart[]; thumb?: string }

/* ---------- storage ---------- */
export function loadMachines(): Machine[] {
  const raw = store.get<Machine[]>('machines', []);
  const reserved = LEVELS.find(l => l.sandbox)!.fixed.map(p => p.id);
  return Array.isArray(raw) ? raw.filter(m => m && Array.isArray(m.placed)).map(m => ({ ...m, placed: repairPartIds(m.placed, reserved) })) : [];
}
function saveMachines(list: Machine[]): boolean { return store.set('machines', list); }

export function loadMyLevels(): Level[] {
  const raw = store.get<unknown[]>('myLevels', []), out: Level[] = [];
  for (const r of Array.isArray(raw) ? raw : []) { try { out.push(parseLevel(r)); } catch (e) { console.warn('skipping a saved level that no longer loads', e); } }
  return out;
}
function saveMyLevels(list: Level[]): boolean { return store.set('myLevels', list); }

/** The browser refused to save: say it where the player is looking. */
function saveFailed(d: HTMLElement, host: LibraryHost) {
  const text = 'לא הצלחתי לשמור: האחסון של הדפדפן מלא או חסום. מחק מכונות ישנות, או ייצא לקובץ כדי לא לאבד אותן.';
  let p = d.querySelector('.savefail');
  if (!p) { p = document.createElement('p'); p.className = 'savefail'; d.querySelector('.dlg-head')!.after(p); }
  p.textContent = text; p.scrollIntoView({ block: 'nearest' }); host.say(text);
}

const newId = (p: string) => p + '-' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);

/** A small picture of the board with these parts. */
export function thumbnail(level: Level, placed: AnyPart[], w = 240): string {
  const c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * 0.6);
  const x = c.getContext('2d')!; const parts = allParts(level, placed);
  const anchorPos = (id: string) => { const p: any = parts.find(q => q.id === id); return p ? { x: p.x, y: p.y } : null; };
  drawWith(x, () => {
    x.setTransform(w / 1000, 0, 0, w / 1000, 0, 0);
    for (const it of sceneItems({ mode: 'build', parts, anchorPos, link: null, sel: null, drag: null, hint: null })) it.draw();
  });
  return c.toDataURL('image/webp', 0.8);
}

/* ---------- dialogs ---------- */
export interface LibraryHost {
  sandbox(): Level;
  /** Is the sandbox open (saving a machine only makes sense there)? */
  inSandbox(): boolean;
  /** Parts currently on the sandbox board. */
  placed(): AnyPart[];
  setPlaced(p: AnyPart[], machineId: string | null): void;
  currentMachine(): string | null;
  /** Start choosing which parts to take out of the current machine. */
  startPick(): void;
  /** The level list changed (a level was added or deleted); optionally open one by id. */
  levelsChanged(openId?: string): void;
  say(text: string): void;
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

function dialog(id: string): HTMLDialogElement {
  let d = document.getElementById(id) as HTMLDialogElement | null;
  if (!d) { d = document.createElement('dialog'); d.id = id; d.className = 'dlg'; document.body.appendChild(d); }
  return d;
}

export function openLibrary(host: LibraryHost) {
  const d = dialog('lib');
  const render = () => {
    const ms = loadMachines(), ls = loadMyLevels(), cur = host.currentMachine();
    d.innerHTML = `
      <form method="dialog" class="dlg-head"><h2>המכונות שלי</h2><button class="btn" value="close" aria-label="סגור">✕</button></form>
      <div class="dlg-row">
        ${host.inSandbox() ? `<label>שם <input id="mname" maxlength="40" value="${esc(cur ? (ms.find(m => m.id === cur)?.name || '') : 'מכונה ' + (ms.length + 1))}"></label>
        <button class="btn play" data-a="save-new">שמור כמכונה חדשה</button>
        ${cur ? '<button class="btn" data-a="save">עדכן את המכונה הפתוחה</button>' : ''}` : '<span>כדי לשמור מכונה, פתח את ארגז החול.</span>'}
        <button class="btn" data-a="import">ייבא מקובץ</button>
      </div>
      <div class="cards">${ms.length ? ms.map(m => `
        <div class="mcard${m.id === cur ? ' cur' : ''}">
          ${m.thumb ? `<img src="${m.thumb}" alt="">` : '<div class="nothumb"></div>'}
          <b>${esc(m.name)}</b><small>${m.placed.length} חלקים</small>
          <div class="acts">
            <button class="btn" data-a="open" data-id="${m.id}">פתח</button>
            <button class="btn" data-a="dup" data-id="${m.id}">שכפל</button>
            <button class="btn" data-a="del" data-id="${m.id}" aria-label="מחק את ${esc(m.name)}">מחק</button>
            <button class="btn" data-a="mexport" data-id="${m.id}">ייצא לקובץ</button>
            <button class="btn play" data-a="challenge" data-id="${m.id}">הפוך לאתגר</button>
          </div>
        </div>`).join('') : '<p class="empty">עוד אין מכונות שמורות. בנה משהו בארגז החול ושמור אותו כאן.</p>'}</div>
      <h2>השלבים שלי</h2>
      <div class="cards">${ls.length ? ls.map(l => `
        <div class="mcard">
          <b>${esc(l.name)}</b><small>${Object.values(l.inv).reduce((a, b) => a + (b || 0), 0)} חלקים לשחקן${l.findability != null ? ' · קל למצוא: ' + (l.findability * 100).toFixed(1) + '%' : ''}</small>
          <div class="acts">
            <button class="btn play" data-a="play" data-id="${l.id}">שחק</button>
            <button class="btn" data-a="share" data-id="${l.id}">שתף קישור</button>
            <button class="btn" data-a="lexport" data-id="${l.id}">ייצא לקובץ</button>
            <button class="btn" data-a="dellevel" data-id="${l.id}" aria-label="מחק את ${esc(l.name)}">מחק</button>
          </div>
        </div>`).join('') : '<p class="empty">כאן יופיעו האתגרים שתיצור ממכונות.</p>'}</div>`;
  };
  d.onclick = e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-a]'); if (!b) return;
    const a = b.dataset.a, id = b.dataset.id, ms = loadMachines(), name = (d.querySelector('#mname') as HTMLInputElement)?.value.trim() || 'מכונה';
    if (a === 'save-new' || a === 'save') {
      const placed = JSON.parse(JSON.stringify(host.placed()));
      const m: Machine = { id: a === 'save' && host.currentMachine() ? host.currentMachine()! : newId('m'), name, updated: Date.now(), formatVersion: CURRENT_FORMAT, placed, thumb: thumbnail(host.sandbox(), placed) };
      const i = ms.findIndex(q => q.id === m.id); if (i >= 0) ms[i] = m; else ms.unshift(m);
      if (!saveMachines(ms)) { saveFailed(d, host); return; }
      host.setPlaced(placed, m.id); host.say('המכונה נשמרה: ' + name); render();
    } else if (a === 'open') { const m = ms.find(q => q.id === id); if (m) { host.setPlaced(JSON.parse(JSON.stringify(m.placed)), m.id); d.close(); host.say('נפתחה: ' + m.name); } }
    else if (a === 'dup') { const m = ms.find(q => q.id === id); if (m) { ms.unshift({ ...m, id: newId('m'), name: m.name + ' (עותק)', updated: Date.now() }); if (saveMachines(ms)) render(); else saveFailed(d, host); } }
    else if (a === 'del') { const m = ms.find(q => q.id === id); if (m && confirm(`למחוק את "${m.name}"? אי אפשר לבטל את זה.`)) { saveMachines(ms.filter(q => q.id !== id)); if (host.currentMachine() === id) host.setPlaced(host.placed(), null); render(); } }
    else if (a === 'challenge') { const m = ms.find(q => q.id === id); if (m) { host.setPlaced(JSON.parse(JSON.stringify(m.placed)), m.id); d.close(); host.startPick(); } }
    else if (a === 'play') { d.close(); host.levelsChanged(id); }
    else if (a === 'share') { const l = loadMyLevels().find(q => q.id === id); if (l) shareDialog(l); }
    else if (a === 'lexport') { const l = loadMyLevels().find(q => q.id === id); if (l) download(l.name, levelFile(l)); }
    else if (a === 'mexport') { const m = ms.find(q => q.id === id); if (m) download(m.name, machineFile(m.name, m.placed)); }
    else if (a === 'import') importFile(host, render);
    else if (a === 'dellevel') { const ls = loadMyLevels(), l = ls.find(q => q.id === id); if (l && confirm(`למחוק את השלב "${l.name}"? אי אפשר לבטל את זה.`)) { saveMyLevels(ls.filter(q => q.id !== id)); host.levelsChanged(); render(); } }
  };
  render(); d.showModal();
}

/** After picking parts: name the challenge, choose the goal ball, run the checks, measure findability, save. */
export function openChallengeDialog(host: LibraryHost, chosen: Set<string>, machineName: string, onDone: () => void) {
  const d = dialog('chal');
  const placed = host.placed(), removing = removalSet(placed, chosen), sb = host.sandbox();
  const id = newId('my');
  const cands = goalCandidates(sb, placed, chosen);
  // default goal: the sandbox's own ball if it is still there, else the first ball, else any ball
  let goal: string = cands.some(p => p.id === 'b') ? 'b' : cands.length ? cands[0].id : '';
  const ballName = (p: AnyPart) => (p.type === 'bowling' ? 'כדור באולינג' : 'כדור ' + ({ red: 'אדום', blue: 'כחול' } as Record<string, string>)[(p as any).color || 'red'] || 'כדור');
  d.innerHTML = `
    <form method="dialog" class="dlg-head"><h2>אתגר חדש</h2><button class="btn" value="close" aria-label="סגור">✕</button></form>
    <p>${removing.size} חלקים יוצאו מהמכונה ויהיו החלקים של השחקן. כל השאר יהיה קבוע.</p>
    <div class="dlg-form">
      <label>שם השלב <input id="cname" maxlength="40" value="${esc(machineName)}"></label>
      <label>המטרה <input id="ctext" maxlength="80" value="הכנס את הכדור לסל."></label>
      <label>רמז (לא חובה) <input id="ctip" maxlength="120" value=""></label>
    </div>
    <fieldset class="goalpick"><legend>איזה כדור צריך להגיע לסל?</legend>
      <canvas id="cgoalpic" width="300" height="180" aria-hidden="true"></canvas>
      <div class="opts">
        ${cands.map((p, i) => `<label><input type="radio" name="cgoal" value="${esc(p.id)}"${p.id === goal ? ' checked' : ''}> <b class="num">${i + 1}</b> ${ballName(p)}</label>`).join('')}
        <label><input type="radio" name="cgoal" value=""${goal === '' ? ' checked' : ''}> כל כדור</label>
      </div>
    </fieldset>
    <ul class="checks" id="cchecks"><li>בודק...</li></ul>
    <div id="cfind" class="find"></div>
    <div class="dlg-row"><button class="btn play" id="csave" disabled>שמור ושחק</button><button class="btn" id="cback">חזור לבחירת חלקים</button></div>`;
  const meta = () => ({ id, name: (d.querySelector('#cname') as HTMLInputElement).value.trim() || 'השלב שלי', text: (d.querySelector('#ctext') as HTMLInputElement).value.trim() || 'הכנס את הכדור לסל.', tip: (d.querySelector('#ctip') as HTMLInputElement).value.trim() });
  const build = () => makeChallenge(sb, placed, chosen, meta(), goal ? [goal] : null);

  // a small picture of the board with a number on each ball that can be the goal; the chosen one gets a flag ring
  const drawGoalPic = () => {
    const c = d.querySelector('#cgoalpic') as HTMLCanvasElement, x = c.getContext('2d')!;
    const img = new Image();
    img.onload = () => {
      x.clearRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      const k = c.width / 1000;
      (cands as Part[]).forEach((p, i) => {
        const px = p.x * k, py = p.y * k, sel = p.id === goal;
        x.beginPath(); x.arc(px, py, sel ? 13 : 10, 0, 7); x.lineWidth = sel ? 4 : 2; x.strokeStyle = sel ? '#187A70' : '#3A2A1E'; x.stroke();
        x.fillStyle = '#FFC83D'; x.strokeStyle = '#3A2A1E'; x.lineWidth = 1.5;
        x.beginPath(); x.arc(px + 12, py - 12, 8, 0, 7); x.fill(); x.stroke();
        x.fillStyle = '#3A2A1E'; x.font = 'bold 11px Rubik, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(i + 1), px + 12, py - 11.5);
      });
    };
    img.src = thumbnail(sb, placed, 300);
  };

  const labels: Record<string, [string, string]> = {
    removed: ['הוצאת לפחות חלק אחד', 'צריך לבחור לפחות חלק אחד להוציא'],
    empty: ['בלי החלקים שהוצאו, המכונה לא מגיעה לסל', 'גם בלי החלקים שהוצאו הכדור מגיע לסל, אז אין כאן אתגר. הוצא חלק שהמכונה באמת צריכה'],
    solution: ['המכונה המלאה מגיעה לסל', 'המכונה המלאה לא מביאה את הכדור שבחרת לסל. בחר כדור אחר, או בדוק את המכונה בארגז החול'],
    overlap: ['אין חלקים שחופפים', 'יש חלקים שחופפים'],
    ownball: ['השחקן לא יכול פשוט לזרוק כדור משלו לסל', 'השחקן מקבל כדור, וכל כדור נחשב, אז הוא יוכל פשוט להפיל כדור משלו לסל. בחר כדור מטרה מסוים'],
  };
  let checksOk = false, share: number | null = null, worker: Worker | null = null, run = 0;
  const save = d.querySelector('#csave') as HTMLButtonElement, f = d.querySelector('#cfind') as HTMLElement;

  const runChecks = () => {
    const my = ++run; checksOk = false; share = null; save.disabled = true; f.innerHTML = '';
    if (worker) { worker.terminate(); worker = null; }
    (d.querySelector('#cchecks') as HTMLElement).innerHTML = '<li>בודק...</li>';
    // the checks take a moment (three full runs); let the dialog paint first
    setTimeout(() => {
      if (my !== run) return;
      const L = build(), r = checkChallenge(L); checksOk = r.ok;
      (d.querySelector('#cchecks') as HTMLElement).innerHTML = r.checks.map(c => `<li class="${c.ok ? 'ok' : 'bad'}"><span aria-hidden="true">${c.ok ? '✓' : '✗'}</span> ${labels[c.key][c.ok ? 0 : 1]}</li>`).join('');
      host.say(r.ok ? 'כל הבדיקות עברו. מודד כמה קל למצוא את הפתרון.' : 'יש בדיקה שלא עברה.');
      if (!r.ok) return;
      f.innerHTML = '<label>מודד כמה קל למצוא את הפתרון <progress id="cprog" max="1" value="0"></progress></label>';
      const w = worker = new Worker(new URL('../levels/findWorker.ts', import.meta.url), { type: 'module' });
      w.onmessage = e => {
        if (my !== run) return;
        if (e.data.progress != null) { (d.querySelector('#cprog') as HTMLProgressElement).value = e.data.progress; return; }
        share = e.data.share; w.terminate(); worker = null;
        const pct = (share! * 100).toFixed(1);
        const verdict = share! >= 0.02 ? 'טוב: מספיק הצבות מנצחות.' : share! >= 0.01 ? 'קשה: מעט הצבות מנצחות. אפשר לשמור, אבל כדאי לשקול להשאיר עוד חלק קבוע.' : 'קשה מאוד: כמעט שום הצבה לא מנצחת. שחקנים כנראה לא ימצאו את זה. כדאי להוציא פחות חלקים או חלק אחר.';
        f.innerHTML = `<p><b>קל למצוא: ${pct}%</b> מההצבות של החלק הראשון שהוצא מנצחות. ${verdict}</p>`;
        host.say('קל למצוא: ' + pct + ' אחוז. ' + verdict);
        save.disabled = false;
      };
      w.onerror = () => { if (my !== run) return; f.innerHTML = '<p>לא הצלחתי למדוד כמה קל למצוא את הפתרון. אפשר לשמור בכל זאת.</p>'; save.disabled = false; };
      w.postMessage({ level: JSON.parse(JSON.stringify(L)) });
    }, 30);
  };

  d.querySelectorAll<HTMLInputElement>('input[name=cgoal]').forEach(r => r.addEventListener('change', () => { goal = r.value; drawGoalPic(); runChecks(); }));
  d.onclose = () => { run++; if (worker) worker.terminate(); };
  (d.querySelector('#cback') as HTMLElement).onclick = () => { d.close(); };
  save.onclick = () => {
    if (!checksOk) return;
    const final = build();
    if (share != null) final.findability = Math.round(share * 10000) / 10000;
    const ls = loadMyLevels(); ls.push(final);
    if (!saveMyLevels(ls)) { saveFailed(d, host); return; }
    d.close(); onDone(); host.levelsChanged(final.id); host.say('השלב נשמר: ' + final.name);
  };
  d.showModal(); drawGoalPic(); runChecks();
}

/* ---------- sharing and files ---------- */
/** Add a level to "my levels" (a new id if one with that id already exists). Null if it could not be saved. */
export function addMyLevel(L: Level): Level | null {
  const ls = loadMyLevels();
  const lv = { ...L, custom: true, id: ls.some(q => q.id === L.id) ? newId('my') : L.id };
  ls.push(lv); return saveMyLevels(ls) ? lv : null;
}

const head = (title: string) => `<form method="dialog" class="dlg-head"><h2>${esc(title)}</h2><button class="btn" value="close" aria-label="סגור">✕</button></form>`;

function shareDialog(l: Level) {
  const d = dialog('share');
  d.innerHTML = head('שיתוף: ' + l.name) + '<p>מכין קישור...</p>';
  d.showModal();
  encodeLevel(l).then(hash => {
    const url = location.origin + location.pathname + hash;
    d.innerHTML = head('שיתוף: ' + l.name) +
      '<p>מי שיפתח את הקישור יוכל לשחק בשלב. השלב נמצא בתוך הקישור עצמו, ולא נשמר בשום שרת.</p>' +
      `<input id="surl" readonly dir="ltr" value="${esc(url)}" aria-label="הקישור">` +
      '<div class="dlg-row"><button class="btn play" id="scopy">העתק קישור</button>' + (typeof navigator.share === 'function' ? '<button class="btn" id="snative">שתף…</button>' : '') + '<span id="sdone" role="status"></span></div>';
    const inp = d.querySelector('#surl') as HTMLInputElement; inp.select();
    const done = d.querySelector('#sdone') as HTMLElement;
    (d.querySelector('#scopy') as HTMLElement).onclick = async () => {
      try { await navigator.clipboard.writeText(url); done.textContent = 'הקישור הועתק'; }
      catch (e) { inp.select(); done.textContent = 'סמן את הקישור והעתק אותו (Ctrl+C)'; }
    };
    const n = d.querySelector('#snative') as HTMLElement | null;
    if (n) n.onclick = () => { navigator.share({ title: 'תקן את המכונה: ' + l.name, url }).catch(() => { /* cancelled */ }); };
  });
}

function download(name: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = name.replace(/[\\/:*?"<>|]+/g, '_') + '.machine.json';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function importFile(host: LibraryHost, after: () => void) {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = async () => {
    const file = inp.files && inp.files[0]; if (!file) return;
    try {
      if (file.size > 500000) throw new Error('הקובץ גדול מדי');
      const r = readKontraptziaFile(JSON.parse(await file.text()), host.sandbox());
      if (r.kind === 'level') { const lv = addMyLevel(r.level); if (!lv) { saveFailed(dialog('lib'), host); return; } host.levelsChanged(); host.say('השלב יובא: ' + lv.name); }
      else {
        const ms = loadMachines();
        ms.unshift({ id: newId('m'), name: r.name, updated: Date.now(), formatVersion: CURRENT_FORMAT, placed: r.placed, thumb: thumbnail(host.sandbox(), r.placed) });
        if (!saveMachines(ms)) { saveFailed(dialog('lib'), host); return; }
        host.say('המכונה יובאה: ' + r.name);
      }
      after();
    } catch (e) { alert('לא הצלחתי לייבא את הקובץ. ודא שזה קובץ שנשמר מהמשחק (קובץ .json מכפתור "ייצא לקובץ").'); console.warn(e); }
  };
  inp.click();
}

/** Someone opened a shared link (#l=...): offer to play the level. */
export async function openSharedLink(host: LibraryHost, hash: string) {
  const d = dialog('shared');
  let L: Level;
  try { L = await decodeLevel(hash); }
  catch (e) {
    d.innerHTML = head('הקישור לא עובד') + '<p>לא הצלחתי לפתוח את השלב מהקישור. אולי הוא נחתך כשהעתיקו אותו. בקש מהשולח לשלוח אותו שוב.</p>';
    d.showModal(); return;
  }
  const same = (a: Level) => JSON.stringify({ ...a, findability: undefined, id: '' }) === JSON.stringify({ ...L, findability: undefined, id: '' });
  const existing = loadMyLevels().find(same);
  const n = Object.values(L.inv).reduce((a, b) => a + (b || 0), 0);
  d.innerHTML = head('קיבלת שלב: ' + L.name) +
    `<p>${esc(L.text)}</p><p>${n === 1 ? 'חלק אחד' : n + ' חלקים'} להניח.${existing ? ' השלב הזה כבר נמצא אצלך.' : ' השלב יישמר ב"השלבים שלי".'}</p>` +
    '<div class="dlg-row"><button class="btn play" id="splay">שחק</button><button class="btn" id="sno">לא עכשיו</button></div>';
  (d.querySelector('#splay') as HTMLElement).onclick = () => { const lv = existing || addMyLevel(L); if (!lv) { saveFailed(d, host); return; } d.close(); host.levelsChanged(lv.id); };
  (d.querySelector('#sno') as HTMLElement).onclick = () => d.close();
  d.showModal();
}
