// Carga la API IFrame de YouTube una sola vez para toda la app.
// Si falla (sin conexión, bloqueador, YouTube caído) la promesa se rechaza y
// se puede volver a intentar: el siguiente llamado inserta el script de nuevo.

const SRC = 'https://www.youtube.com/iframe_api';
let pendiente = null;

export function loadYouTubeIframeApi({ timeoutMs = 15000 } = {}) {
  if (typeof window === 'undefined') return Promise.reject(new Error('Sin navegador'));
  if (window.YT && typeof window.YT.Player === 'function') return Promise.resolve(window.YT);
  if (pendiente) return pendiente;

  pendiente = new Promise((resolve, reject) => {
    let script = null;
    let terminado = false;

    const fallar = (motivo) => {
      if (terminado) return;
      terminado = true;
      clearTimeout(timer);
      pendiente = null;
      if (script) script.remove();
      // iframe_api deja `YT.loading = 1` aunque su segundo script falle; si no
      // se limpia, el reintento nunca vuelve a pedir ese script.
      document.getElementById('www-widgetapi-script')?.remove();
      if (window.YT && typeof window.YT.Player !== 'function') {
        try { delete window.YT; } catch { window.YT = undefined; }
      }
      reject(new Error(motivo));
    };

    const timer = setTimeout(() => fallar('La API de YouTube tardó demasiado'), timeoutMs);

    const previo = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof previo === 'function') {
        try { previo(); } catch { /* otro reproductor; no es asunto nuestro */ }
      }
      if (terminado) return;
      terminado = true;
      clearTimeout(timer);
      resolve(window.YT);
    };

    script = document.createElement('script');
    script.src = SRC;
    script.async = true;
    script.onerror = () => fallar('No se pudo descargar la API de YouTube');
    document.head.appendChild(script);
  });

  return pendiente;
}
