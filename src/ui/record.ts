// Record a run as a video (for sharing on social media): the board canvas plus the game's own
// sound, through MediaRecorder. MP4 where the browser can (Chrome, Edge, Safari), else WebM (Firefox).
// Recording only reads the canvas and taps the audio output; it never touches the simulation.
import { Howler } from 'howler';

// MP4 first: it plays everywhere and social apps (WhatsApp, Instagram) accept it; WebM is the fallback.
const TYPES = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];

export function canRecord(): boolean {
  return typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype
    && TYPES.some(t => MediaRecorder.isTypeSupported(t));
}

export interface Recording { stop(): Promise<{ blob: Blob; ext: string }>; readonly active: boolean }

export function startRecording(cv: HTMLCanvasElement): Recording {
  const mimeType = TYPES.find(t => MediaRecorder.isTypeSupported(t))!;
  const stream = cv.captureStream(30);
  // add the game's sound (Howler's Web Audio output), if audio is running
  let tap: MediaStreamAudioDestinationNode | null = null;
  try {
    const ctx = Howler.ctx as AudioContext | undefined, master = (Howler as unknown as { masterGain?: GainNode }).masterGain;
    if (ctx && master) { tap = ctx.createMediaStreamDestination(); master.connect(tap); tap.stream.getAudioTracks().forEach(t => stream.addTrack(t)); }
  } catch (e) { tap = null; }
  const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  rec.start(250);
  let active = true;
  return {
    get active() { return active; },
    stop() {
      return new Promise(resolve => {
        if (!active) { resolve({ blob: new Blob(chunks, { type: mimeType }), ext: mimeType.startsWith('video/mp4') ? 'mp4' : 'webm' }); return; }
        active = false;
        rec.onstop = () => {
          stream.getTracks().forEach(t => t.stop());
          try { if (tap) (Howler as unknown as { masterGain: GainNode }).masterGain.disconnect(tap); } catch (e) { /* already gone */ }
          resolve({ blob: new Blob(chunks, { type: mimeType.split(';')[0] }), ext: mimeType.startsWith('video/mp4') ? 'mp4' : 'webm' });
        };
        rec.stop();
      });
    },
  };
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** Show the finished video with download and share buttons. */
export function showVideoDialog(blob: Blob, ext: string, title: string) {
  let d = document.getElementById('vid') as HTMLDialogElement | null;
  if (!d) { d = document.createElement('dialog'); d.id = 'vid'; d.className = 'dlg'; document.body.appendChild(d); }
  const url = URL.createObjectURL(blob), name = 'תקן את המכונה - ' + title.replace(/[\/:*?"<>|]+/g, '_') + '.' + ext;
  const file = typeof File !== 'undefined' ? new File([blob], name, { type: blob.type }) : null;
  const canShare = !!(file && navigator.canShare && navigator.canShare({ files: [file] }));
  d.innerHTML = `<form method="dialog" class="dlg-head"><h2>הסרטון מוכן</h2><button class="btn" value="close" aria-label="סגור">✕</button></form>
    <video src="${url}" controls playsinline style="width:100%;border-radius:12px;background:#FBF5EA"></video>
    <p>${(blob.size / 1048576).toFixed(1)} MB · ${ext.toUpperCase()}</p>
    <div class="dlg-row"><a class="btn play" href="${url}" download="${esc(name)}">הורד את הסרטון</a>${canShare ? '<button class="btn" id="vshare">שתף…</button>' : ''}</div>`;
  const s = d.querySelector('#vshare') as HTMLElement | null;
  if (s && file) s.onclick = () => { navigator.share({ files: [file], title: 'תקן את המכונה: ' + title }).catch(() => { /* cancelled */ }); };
  d.onclose = () => setTimeout(() => URL.revokeObjectURL(url), 1000);
  d.showModal();
}
