// Utilidades puras para enlaces de YouTube (sin React ni DOM): se pueden
// probar con node directamente.

const ID_RE = /^[A-Za-z0-9_-]{11}$/;
const LISTA_RE = /^[A-Za-z0-9_-]{2,64}$/;

// Palabras de ruta de YouTube que tienen 11 caracteres y NO son un video:
// /embed/videoseries?list=… (una lista) y /embed/live_stream?channel=… (el
// directo de un canal).
const NO_SON_ID = new Set(['videoseries', 'live_stream']);
const esId = (s) => typeof s === 'string' && ID_RE.test(s) && !NO_SON_ID.has(s);

const YT_HOSTS = ['youtube.com', 'youtube-nocookie.com', 'youtu.be'];

const esHostDeYouTube = (host) =>
  YT_HOSTS.some(h => host === h || host.endsWith(`.${h}`));

// Rutas del tipo /embed/ID, /shorts/ID, /live/ID, /v/ID, /e/ID.
const RUTAS_CON_ID = new Set(['embed', 'shorts', 'live', 'v', 'e']);

function parsear(url) {
  if (typeof url !== 'string') return null;
  const limpio = url.trim();
  if (!limpio) return null;
  try {
    const conProtocolo = /^[a-z][a-z0-9+.-]*:\/\//i.test(limpio) ? limpio : `https://${limpio}`;
    return new URL(conProtocolo);
  } catch {
    return null;
  }
}

// ¿El enlace es de YouTube (aunque no se entienda de qué video)?
export function isYouTubeUrl(url) {
  if (typeof url === 'string' && esId(url.trim())) return true;
  const parsed = parsear(url);
  return !!parsed && esHostDeYouTube(parsed.hostname.toLowerCase());
}

// Saca el ID de 11 caracteres de cualquier forma habitual de enlace:
//   youtube.com/watch?v=ID&t=30s · m.youtube.com/watch?v=ID · youtu.be/ID?si=…
//   youtube.com/embed/ID · youtube-nocookie.com/embed/ID · /shorts/ID · /live/ID
// También acepta el ID solo, o el enlace sin https://. Si no es de YouTube
// (o es una lista sin video, como /embed/videoseries?list=…) devuelve null.
export function getYouTubeId(url) {
  if (typeof url !== 'string') return null;
  const limpio = url.trim();
  if (!limpio) return null;
  if (esId(limpio)) return limpio;

  const parsed = parsear(limpio);
  if (!parsed) return null;

  const host = parsed.hostname.toLowerCase();
  if (!esHostDeYouTube(host)) return null;

  const partes = parsed.pathname.split('/').filter(Boolean);

  if (host === 'youtu.be' || host.endsWith('.youtu.be')) {
    const id = partes[0] || '';
    return esId(id) ? id : null;
  }

  const v = parsed.searchParams.get('v');
  if (esId(v)) return v;

  if (partes.length >= 2 && RUTAS_CON_ID.has(partes[0].toLowerCase())) {
    const id = partes[1];
    return esId(id) ? id : null;
  }

  return null;
}

// ID de una lista de reproducción de YouTube (el parámetro list=), para los
// enlaces que son SOLO una lista:
//   youtube.com/playlist?list=PL… · youtube.com/embed/videoseries?list=PL…
//   youtube.com/embed?listType=playlist&list=PL…
// Si el enlace también trae un video (watch?v=ID&list=PL…), se ve ese video,
// como antes, y esta función no hace falta. Si no es una lista, devuelve null.
export function getYouTubePlaylistId(url) {
  const parsed = parsear(url);
  if (!parsed || !esHostDeYouTube(parsed.hostname.toLowerCase())) return null;
  const tipo = parsed.searchParams.get('listType');
  if (tipo && tipo !== 'playlist') return null; // user_uploads y search ya no existen en YouTube
  const lista = parsed.searchParams.get('list');
  return lista && LISTA_RE.test(lista) ? lista : null;
}

// Qué es el enlace de una clase, para decidir cómo mostrarlo:
//   { tipo: 'vacio' }                         sin enlace
//   { tipo: 'youtube', videoId }              un video de YouTube
//   { tipo: 'lista', listaId }                una lista de YouTube sin video
//   { tipo: 'youtube-desconocido' }           es de YouTube pero no es un video ni una lista
//   { tipo: 'otro' }                          otra plataforma (Vimeo, etc.)
export function describeVideoUrl(url) {
  if (typeof url !== 'string' || !url.trim()) return { tipo: 'vacio' };
  const videoId = getYouTubeId(url);
  if (videoId) return { tipo: 'youtube', videoId };
  const listaId = getYouTubePlaylistId(url);
  if (listaId) return { tipo: 'lista', listaId };
  if (isYouTubeUrl(url)) return { tipo: 'youtube-desconocido' };
  return { tipo: 'otro' };
}

// Segundo de inicio si el enlace lo trae (?t=90, ?t=1m30s, ?start=90, #t=90).
// Devuelve 0 si no hay o no se entiende.
export function getYouTubeStart(url) {
  const parsed = parsear(url);
  if (!parsed) return 0;
  const hash = new URLSearchParams(parsed.hash.replace(/^#/, ''));
  const crudo = parsed.searchParams.get('t') || parsed.searchParams.get('start') || hash.get('t') || '';
  if (!crudo) return 0;
  if (/^\d+$/.test(crudo)) return Number(crudo);
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i.exec(crudo);
  if (!m || (!m[1] && !m[2] && !m[3])) return 0;
  return (Number(m[1] || 0) * 3600) + (Number(m[2] || 0) * 60) + Number(m[3] || 0);
}

// Miniatura pública del video (la misma que usa YouTube en sus listas).
export const getYouTubeThumbnail = (id) => (id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : '');

// 75 → "1:15" · 3725 → "1:02:05"
export function formatTime(segundos) {
  const s = Math.max(0, Math.floor(Number(segundos) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
