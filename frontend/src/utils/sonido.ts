// Sonidos cortos para la pistola (despacho, liquidacion). Sin archivos: se generan al vuelo.
let ctx: AudioContext | null = null;

function tono(frec: number, ms: number, inicio = 0, tipo: OscillatorType = 'sine') {
  try {
    const C = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!C) return;
    ctx = ctx || new C();
    const a = ctx!;
    if (a.state === 'suspended') a.resume().catch(() => undefined);
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = tipo;
    o.frequency.value = frec;
    const t0 = a.currentTime + inicio / 1000;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + ms / 1000);
    o.connect(g).connect(a.destination);
    o.start(t0);
    o.stop(t0 + ms / 1000 + 0.02);
  } catch { /* sin audio: no pasa nada */ }
}

export function sonar(tipo: 'ok' | 'error' | 'aviso') {
  if (tipo === 'ok') { tono(880, 90); tono(1320, 120, 90); return; }
  if (tipo === 'aviso') { tono(660, 160, 0, 'triangle'); return; }
  tono(220, 220, 0, 'square'); tono(180, 300, 230, 'square');
}
