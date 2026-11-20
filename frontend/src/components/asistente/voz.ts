// Voz del asistente con las capacidades del navegador (sin servicios externos).
// El dictado necesita HTTPS (o localhost); si no hay soporte, los botones no se muestran.

export function soportaDictado(): boolean {
  if (typeof window === 'undefined' || !window.isSecureContext) return false;
  const w = window as any;
  return !!(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function crearDictado(): any | null {
  if (!soportaDictado()) return null;
  const w = window as any;
  const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
  const rec = new SR();
  rec.lang = 'es-MX';
  rec.interimResults = true;
  rec.continuous = false;
  rec.maxAlternatives = 1;
  return rec;
}

export function soportaLectura(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof (window as any).SpeechSynthesisUtterance !== 'undefined';
}

// Quita las marcas de formato para que no se lean en voz alta.
export function textoParaVoz(t: string): string {
  return t
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^\s*\|?[\s|:-]*-{2,}[\s|:-]*$/gm, '')
    .replace(/\s*\|\s*/g, ', ')
    .replace(/[*_`#>]/g, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/\n{2,}/g, '. ')
    .replace(/\n/g, ', ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function trozos(t: string): string[] {
  // Chrome corta frases muy largas: se leen por oraciones de hasta ~220 caracteres.
  const partes = t.match(/[^.!?;:]+[.!?;:]*/g) || [t];
  const salida: string[] = [];
  let actual = '';
  for (const p of partes) {
    if ((actual + p).length > 220 && actual) { salida.push(actual.trim()); actual = ''; }
    actual += p;
  }
  if (actual.trim()) salida.push(actual.trim());
  return salida;
}

export function hablar(texto: string, alTerminar?: () => void) {
  if (!soportaLectura()) return;
  const s = window.speechSynthesis;
  s.cancel();
  const voces = s.getVoices();
  const voz = voces.find((v) => v.lang === 'es-MX') || voces.find((v) => v.lang?.toLowerCase().startsWith('es'));
  const lista = trozos(textoParaVoz(texto));
  lista.forEach((frase, i) => {
    const u = new SpeechSynthesisUtterance(frase);
    u.lang = 'es-MX';
    if (voz) u.voice = voz;
    u.rate = 1.05;
    if (i === lista.length - 1 && alTerminar) { u.onend = alTerminar; u.onerror = alTerminar; }
    s.speak(u);
  });
}

export function callar() {
  if (soportaLectura()) window.speechSynthesis.cancel();
}
