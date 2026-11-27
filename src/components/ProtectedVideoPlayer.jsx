import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Captions,
  Loader2,
  Maximize,
  Minimize,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { describeVideoUrl, formatTime, getYouTubeStart, getYouTubeThumbnail } from "../utils/youtube";
import { loadYouTubeIframeApi } from "../utils/youtubeIframeApi";
import "./ProtectedVideoPlayer.css";

// Reproductor de las clases. El video sigue saliendo de YouTube, pero la
// alumna nunca toca el reproductor de YouTube: el iframe no recibe clics ni
// foco, sus barras quedan recortadas fuera de la vista y en pausa, al final
// o con error se tapa con pantallas propias. Así no aparecen "Copiar enlace",
// "Compartir", "Ver en YouTube" ni el menú del clic derecho.
//
// Límite conocido: quien sepa abrir las herramientas del navegador puede ver
// el ID del video en el código de la página. Esto frena a la alumna normal,
// no a alguien técnico.

const YT = { SIN_EMPEZAR: -1, TERMINADO: 0, REPRODUCIENDO: 1, PAUSA: 2, CARGANDO: 3, LISTO: 5 };
const VELOCIDADES = [0.75, 1, 1.25, 1.5, 2];
const OCULTAR_CONTROLES_MS = 2500;
const MOVER_MARCA_MS = 25000;
const PLAN_B_MS = 1500;        // iPhone: si el play no arrancó, se reintenta sin sonido
const RENDIRSE_MS = 4000;      // si ni así arranca, se devuelve el botón de play
const ESPERA_LISTO_MS = 15000; // si YouTube no responde, se ofrece reintentar
// Con subtítulos, el recorte se abre (para que se vean) solo después de este
// tiempo reproduciendo sin tocar nada: al arrancar, al seguir después de una
// pausa y también al saltar, cambiar el volumen, la velocidad o los
// subtítulos, YouTube muestra unos segundos su título, "Copiar enlace", "Más
// videos" y su logo (comprobado con capturas), y esos segundos tienen que
// quedar recortados.
const ESPERA_SUBTITULOS_MS = 6000;
const HOST_YT = "https://www.youtube-nocookie.com";

const fmtVelocidad = (v) => `${String(v).replace(".", ",")}×`;

function construirSrc({ videoId, listaId, inicio }) {
  const p = new URLSearchParams({
    enablejsapi: "1",
    controls: "0",
    disablekb: "1",
    fs: "0",
    rel: "0",
    iv_load_policy: "3",
    playsinline: "1",
    modestbranding: "1",
    origin: window.location.origin,
  });
  if (inicio > 0) p.set("start", String(Math.floor(inicio)));
  if (listaId) {
    p.set("listType", "playlist");
    p.set("list", listaId);
    return `${HOST_YT}/embed/videoseries?${p.toString()}`;
  }
  return `${HOST_YT}/embed/${encodeURIComponent(videoId)}?${p.toString()}`;
}

// Deja cargado (sin reproducir) el video o la lista de la clase.
function cargarSinReproducir(p, { videoId, listaId, inicio }) {
  if (listaId) p.cuePlaylist({ listType: "playlist", list: listaId, index: 0, startSeconds: inicio || 0 });
  else p.cueVideoById({ videoId, startSeconds: inicio });
}

// En una lista, el ID del video que está sonando (para la miniatura).
function videoActualDeLista(p) {
  try {
    const lista = p.getPlaylist?.();
    if (!Array.isArray(lista) || !lista.length) return null;
    return lista[Math.max(0, p.getPlaylistIndex?.() || 0)] || lista[0];
  } catch {
    return null;
  }
}

// Pista de subtítulos preferida: español escrito a mano, después español
// automático, después la que YouTube marque por defecto, después la primera.
function elegirPista(pistas) {
  const es = (t) => /^es\b|^es-/i.test(t.languageCode || "");
  return (
    pistas.find((t) => es(t) && t.kind !== "asr") ||
    pistas.find(es) ||
    pistas.find((t) => t.is_default) ||
    pistas[0] ||
    null
  );
}

const elementoEnPantallaCompleta = () =>
  document.fullscreenElement || document.webkitFullscreenElement || null;

const admitePantallaCompleta = (el) =>
  !!el &&
  !!(document.fullscreenEnabled || document.webkitFullscreenEnabled) &&
  (typeof el.requestFullscreen === "function" || typeof el.webkitRequestFullscreen === "function");

function mensajeDeError(codigo) {
  if (codigo === 100) return "Este video ya no está disponible.";
  if (codigo === 101 || codigo === 150) return "Este video no se puede mostrar aquí.";
  if (codigo === 2) return "El enlace del video no es válido.";
  if (codigo === 5) return "Tu navegador no pudo reproducir este video.";
  return "Hubo un problema al reproducir este video.";
}

// ---------------------------------------------------------------------------
// Marca de agua: el correo de la alumna, tenue, cambiando de lugar.
// ---------------------------------------------------------------------------
const POSICIONES = [
  [6, 8], [94, 10], [50, 46], [8, 86], [92, 84], [28, 30], [72, 64], [70, 22], [30, 70],
];

function MarcaDeAgua({ texto }) {
  const [indice, setIndice] = useState(0);

  useEffect(() => {
    if (!texto) return undefined;
    const t = setInterval(() => {
      setIndice((prev) => (prev + 1 + Math.floor(Math.random() * (POSICIONES.length - 1))) % POSICIONES.length);
    }, MOVER_MARCA_MS);
    return () => clearInterval(t);
  }, [texto]);

  if (!texto) return null;
  const [x, y] = POSICIONES[indice];
  return (
    <div className="pvp-marca" aria-hidden="true" data-pvp="marca" style={{ "--x": x, "--y": y }}>
      {texto}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Videos que no son de YouTube: se ven como antes (iframe simple), con la
// marca de agua encima. Límite conocido: en la pantalla completa propia de
// esa plataforma (Vimeo, etc.) el navegador muestra solo su iframe, así que
// ahí la marca de agua no se ve, y sus botones de compartir siguen ahí.
// ---------------------------------------------------------------------------
function ReproductorSimple({ url, title, marca }) {
  return (
    <div className="pvp-raiz absolute inset-0 isolate bg-black" onContextMenu={(e) => e.preventDefault()}>
      {url ? (
        <iframe
          src={url}
          title={title || "Video de la clase"}
          className="absolute inset-0 w-full h-full"
          frameBorder="0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center text-white/60 text-sm">
          Esta clase todavía no tiene video.
        </div>
      )}
      <div className="pvp-escenario pvp-capa-marca z-30">
        <MarcaDeAgua texto={marca} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Enlace de YouTube que no es ni un video ni una lista (un canal, un enlace
// cortado...). Antes caía en el iframe simple, con los botones de YouTube:
// ahora se muestra un aviso propio y nada de YouTube.
// ---------------------------------------------------------------------------
function AvisoEnlaceNoValido() {
  return (
    <div
      className="pvp-raiz absolute inset-0 isolate flex items-center justify-center bg-[#1B3854] px-6"
      onContextMenu={(e) => e.preventDefault()}
      data-pvp-vista="enlace-no-valido"
    >
      <div className="flex flex-col items-center text-center gap-3 max-w-sm" role="alert">
        <AlertTriangle className="text-[#FDE5E5]" size={32} />
        <p className="text-white font-bold text-sm sm:text-base">Este enlace de YouTube no es de un video.</p>
        <p className="text-white/70 text-xs sm:text-sm">Escríbele a soporte para que lo revise.</p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Reproductor protegido para YouTube (un video o una lista)
// ---------------------------------------------------------------------------
function ReproductorYouTube({ videoId, listaId, inicio, fuente, title, marca, onNext, nextTitle }) {
  const raizRef = useRef(null);
  const hostRef = useRef(null);
  const barraRef = useRef(null);
  const botonVelocidadRef = useRef(null);
  const menuRef = useRef(null);
  const playerRef = useRef(null);
  const listoRef = useRef(false);
  const actualRef = useRef({ videoId, listaId, inicio, fuente }); // lo que debería verse
  const cargadoRef = useRef(null);                                  // lo que tiene cargado YouTube
  const prefsRef = useRef({ volumen: 100, silenciado: false, velocidad: 1 });
  const ocultarRef = useRef(null);
  const clicRef = useRef(null);
  const planBRef = useRef(null);
  const listoTimerRef = useRef(null);
  const soloMostrarRef = useRef(false);
  const punteroEnBarraRef = useRef(false);
  const menuAlPresionarRef = useRef(false);
  const abrirMenuConTecladoRef = useRef(false);
  const ultimoFocoRef = useRef(null);
  const subtitulosRef = useRef(false);   // la alumna los quiere encendidos
  const pistasRef = useRef([]);
  const pistaAplicadaRef = useRef(false);
  const vieneDeParadaRef = useRef(true); // el próximo "reproduciendo" viene de una parada

  const [intento, setIntento] = useState(0);
  const [api, setApi] = useState("cargando"); // cargando | lista | error
  const [errorVideo, setErrorVideo] = useState(null);
  const [estado, setEstado] = useState(YT.SIN_EMPEZAR);
  const [empezado, setEmpezado] = useState(false);
  const [pidiendo, setPidiendo] = useState(false);
  const [tiempo, setTiempo] = useState(0);
  const [duracion, setDuracion] = useState(0);
  const [cargado, setCargado] = useState(0);
  const [arrastre, setArrastre] = useState(null);
  const [volumen, setVolumen] = useState(100);
  const [silenciado, setSilenciado] = useState(false);
  const [sinSonidoForzado, setSinSonidoForzado] = useState(false);
  const [velocidad, setVelocidad] = useState(1);
  const [menuVelocidad, setMenuVelocidad] = useState(false);
  const [controles, setControles] = useState(true);
  const [pantalla, setPantalla] = useState("normal"); // normal | nativa | simulada
  const [videoDeLista, setVideoDeLista] = useState(null);
  const [pistas, setPistas] = useState([]);
  const [subtitulos, setSubtitulos] = useState(false);
  const [ultimaActividad, setUltimaActividad] = useState(0);
  const [recorteAbiertoDesde, setRecorteAbiertoDesde] = useState(-1);

  // Cambio de clase: vuelve a la portada (el video nuevo se carga sin
  // reproducirse; ver el efecto de cargarSinReproducir más abajo).
  const [fuentePrevia, setFuentePrevia] = useState(fuente);
  if (fuentePrevia !== fuente) {
    setFuentePrevia(fuente);
    setEstado(YT.SIN_EMPEZAR);
    setEmpezado(false);
    setPidiendo(false);
    setTiempo(0);
    setDuracion(0);
    setCargado(0);
    setArrastre(null);
    setErrorVideo(null);
    setMenuVelocidad(false);
    setVideoDeLista(null);
    setPistas([]);
  }

  useEffect(() => {
    prefsRef.current = { volumen, silenciado, velocidad };
  }, [volumen, silenciado, velocidad]);

  // Cualquier acción sobre el video hace que YouTube muestre su interfaz unos
  // segundos: con subtítulos, el recorte se vuelve a cerrar (ver arriba).
  const marcarActividad = useCallback(() => setUltimaActividad(Date.now()), []);

  // Enciende o apaga los subtítulos dentro del reproductor de YouTube.
  const aplicarSubtitulos = useCallback((encender) => {
    const p = playerRef.current;
    if (!p || !listoRef.current) return;
    try {
      if (encender) {
        p.loadModule("captions");
        const pista = elegirPista(pistasRef.current);
        if (pista) {
          p.setOption("captions", "track", pista.kind ? { languageCode: pista.languageCode, kind: pista.kind } : { languageCode: pista.languageCode });
        }
      } else {
        p.unloadModule("captions");
      }
    } catch { /* el reproductor puede no tener el módulo todavía */ }
  }, []);

  // Crear el reproductor (y volver a crearlo con "Reintentar").
  useEffect(() => {
    let cancelado = false;
    const host = hostRef.current;

    loadYouTubeIframeApi()
      .then((YTApi) => {
        if (cancelado || !host) return;
        const actual = actualRef.current;

        // El iframe lo creamos nosotras para decidir sus permisos: sin
        // clipboard-write, sin web-share y sin pantalla completa propia.
        const iframe = document.createElement("iframe");
        iframe.src = construirSrc(actual);
        iframe.title = "Video de la clase";
        iframe.setAttribute("allow", "autoplay; encrypted-media; picture-in-picture");
        iframe.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
        iframe.setAttribute("tabindex", "-1");
        iframe.setAttribute("aria-hidden", "true");
        host.appendChild(iframe);
        cargadoRef.current = actual.fuente;

        listoTimerRef.current = setTimeout(() => {
          if (!cancelado && !listoRef.current) setApi("error");
        }, ESPERA_LISTO_MS);

        playerRef.current = new YTApi.Player(iframe, {
          host: HOST_YT,
          events: {
            onReady: (e) => {
              if (cancelado) return;
              listoRef.current = true;
              clearTimeout(listoTimerRef.current);
              const p = e.target;
              const prefs = prefsRef.current;
              try {
                p.setVolume(prefs.volumen);
                if (prefs.silenciado) p.mute(); else p.unMute();
                if (prefs.velocidad !== 1) p.setPlaybackRate(prefs.velocidad);
                const a = actualRef.current;
                if (cargadoRef.current !== a.fuente) {
                  cargarSinReproducir(p, a);
                  cargadoRef.current = a.fuente;
                }
                if (a.listaId) {
                  const v = videoActualDeLista(p);
                  if (v) setVideoDeLista(v);
                }
              } catch { /* el reproductor puede no estar del todo listo */ }
              setApi("lista");
            },
            onStateChange: (e) => {
              if (cancelado) return;
              const p = e.target;
              let s = e.data;
              const enLista = !!actualRef.current.listaId;
              // En una lista, el final de un video que no es el último es solo
              // el paso al siguiente: no es "Terminaste esta clase".
              if (s === YT.TERMINADO && enLista) {
                try {
                  const lista = p.getPlaylist() || [];
                  if (p.getPlaylistIndex() < lista.length - 1) s = YT.CARGANDO;
                } catch { /* sin datos de la lista */ }
              }
              setEstado(s);
              if (s === YT.REPRODUCIENDO) {
                setEmpezado(true);
                setPidiendo(false);
                clearTimeout(planBRef.current);
                if (vieneDeParadaRef.current) {
                  vieneDeParadaRef.current = false;
                  marcarActividad();
                }
              } else if (s === YT.TERMINADO || s === YT.PAUSA) {
                setPidiendo(false);
              }
              if (s !== YT.REPRODUCIENDO && s !== YT.CARGANDO) vieneDeParadaRef.current = true;
              // Video nuevo (también el siguiente de una lista): sus subtítulos
              // llegan con onApiChange.
              if (s === YT.SIN_EMPEZAR) {
                pistasRef.current = [];
                pistaAplicadaRef.current = false;
                setPistas([]);
              }
              if (enLista) {
                const v = videoActualDeLista(p);
                if (v) setVideoDeLista(v);
              }
              try {
                const d = p.getDuration();
                if (d) setDuracion(d);
              } catch { /* sin duración todavía */ }
            },
            onApiChange: (e) => {
              if (cancelado) return;
              let lista = [];
              try { lista = e.target.getOption("captions", "tracklist") || []; } catch { lista = []; }
              lista = Array.isArray(lista) ? lista.filter((t) => t && t.languageCode) : [];
              pistasRef.current = lista;
              setPistas(lista);
              if (subtitulosRef.current && lista.length && !pistaAplicadaRef.current) {
                pistaAplicadaRef.current = true;
                aplicarSubtitulos(true);
              }
            },
            onError: (e) => {
              if (cancelado) return;
              clearTimeout(planBRef.current);
              setPidiendo(false);
              setErrorVideo(typeof e.data === "number" ? e.data : -1);
            },
            onPlaybackRateChange: (e) => {
              if (!cancelado && typeof e.data === "number") setVelocidad(e.data);
            },
          },
        });
      })
      .catch(() => {
        if (!cancelado) setApi("error");
      });

    return () => {
      cancelado = true;
      clearTimeout(listoTimerRef.current);
      clearTimeout(planBRef.current);
      listoRef.current = false;
      try { playerRef.current?.destroy(); } catch { /* ya no existe */ }
      playerRef.current = null;
      cargadoRef.current = null;
      host?.replaceChildren();
    };
  }, [intento, aplicarSubtitulos, marcarActividad]);

  // Al cambiar de clase se carga el video (o la lista) nuevo sin reproducirlo.
  useEffect(() => {
    actualRef.current = { videoId, listaId, inicio, fuente };
    const p = playerRef.current;
    if (!p || !listoRef.current || cargadoRef.current === fuente) return;
    clearTimeout(planBRef.current);
    pistasRef.current = [];
    pistaAplicadaRef.current = false;
    vieneDeParadaRef.current = true;
    try {
      cargarSinReproducir(p, { videoId, listaId, inicio });
      cargadoRef.current = fuente;
    } catch { /* se reintenta al estar listo */ }
  }, [videoId, listaId, inicio, fuente]);

  // Tiempo, duración y cuánto se ha descargado.
  useEffect(() => {
    if (api !== "lista") return undefined;
    const t = setInterval(() => {
      const p = playerRef.current;
      if (!p || !listoRef.current) return;
      try {
        setTiempo(p.getCurrentTime() || 0);
        const d = p.getDuration();
        if (d) setDuracion(d);
        setCargado(p.getVideoLoadedFraction() || 0);
      } catch { /* el iframe se está yendo */ }
    }, 250);
    return () => clearInterval(t);
  }, [api]);

  // Pantalla completa nativa: seguir lo que hace el navegador (Esc, gesto).
  useEffect(() => {
    const alCambiar = () => {
      const dentro = elementoEnPantallaCompleta() === raizRef.current;
      setPantalla((prev) => (dentro ? "nativa" : prev === "nativa" ? "normal" : prev));
      if (!dentro) {
        try { window.screen?.orientation?.unlock?.(); } catch { /* no soportado */ }
      }
    };
    document.addEventListener("fullscreenchange", alCambiar);
    document.addEventListener("webkitfullscreenchange", alCambiar);
    return () => {
      document.removeEventListener("fullscreenchange", alCambiar);
      document.removeEventListener("webkitfullscreenchange", alCambiar);
    };
  }, []);

  // Pantalla completa simulada: sin scroll de la página y con Esc para salir.
  useEffect(() => {
    if (pantalla !== "simulada") return undefined;
    const html = document.documentElement;
    const previo = html.style.overflow;
    html.style.overflow = "hidden";
    const alTeclear = (e) => {
      if (e.key === "Escape") setPantalla("normal");
    };
    document.addEventListener("keydown", alTeclear);
    return () => {
      html.style.overflow = previo;
      document.removeEventListener("keydown", alTeclear);
    };
  }, [pantalla]);

  useEffect(() => () => {
    clearTimeout(ocultarRef.current);
    clearTimeout(clicRef.current);
  }, []);

  const reproduciendo = estado === YT.REPRODUCIENDO;

  // Subtítulos: el recorte se abre cuando lleva ESPERA_SUBTITULOS_MS
  // reproduciendo desde la última parada o acción sobre el video (ver la
  // constante). Cada acción vuelve a cerrarlo y a contar desde cero.
  const conSubtitulos = subtitulos && pistas.length > 0;
  useEffect(() => {
    if (!conSubtitulos || !reproduciendo || !ultimaActividad) return undefined;
    const espera = Math.max(0, ESPERA_SUBTITULOS_MS - (Date.now() - ultimaActividad));
    const t = setTimeout(() => setRecorteAbiertoDesde(ultimaActividad), espera);
    return () => clearTimeout(t);
  }, [conSubtitulos, reproduciendo, ultimaActividad]);

  // ------------------------------------------------------------- acciones
  // Los controles no se esconden con el ratón encima de la barra ni con el
  // foco del teclado en uno de sus botones (si no, el foco quedaría invisible).
  const puedeOcultar = useCallback(() => {
    if (punteroEnBarraRef.current) return false;
    const barra = barraRef.current;
    const activo = document.activeElement;
    if (barra && activo && barra.contains(activo)) {
      try { return !activo.matches(":focus-visible"); } catch { return false; }
    }
    return true;
  }, []);

  const revelar = useCallback(() => {
    setControles(true);
    clearTimeout(ocultarRef.current);
    ocultarRef.current = setTimeout(() => {
      if (puedeOcultar()) setControles(false);
    }, OCULTAR_CONTROLES_MS);
  }, [puedeOcultar]);

  const reproducir = useCallback(() => {
    const p = playerRef.current;
    if (!p || !listoRef.current) return;
    try {
      const terminado = p.getPlayerState() === YT.TERMINADO;
      if (terminado && actualRef.current.listaId) {
        p.playVideoAt(0); // "Volver a ver" una lista: desde el primer video
      } else {
        if (terminado) p.seekTo(0, true);
        p.playVideo();
      }
    } catch { return; }
    setPidiendo(true);
    setMenuVelocidad(false);
    revelar();

    // Plan B para iPhone/Safari: un play pedido desde fuera del iframe puede
    // quedarse quieto. Si no arrancó, se intenta sin sonido (eso sí se
    // permite) y se ofrece "Activar sonido".
    clearTimeout(planBRef.current);
    planBRef.current = setTimeout(() => {
      const q = playerRef.current;
      if (!q) return;
      let s;
      try { s = q.getPlayerState(); } catch { return; }
      if (s === YT.REPRODUCIENDO || s === YT.CARGANDO) return;
      try { q.mute(); q.playVideo(); } catch { /* nada más que hacer */ }
      setSilenciado(true);
      setSinSonidoForzado(true);
      planBRef.current = setTimeout(() => {
        let s2;
        try { s2 = playerRef.current?.getPlayerState(); } catch { s2 = null; }
        if (s2 !== YT.REPRODUCIENDO && s2 !== YT.CARGANDO) setPidiendo(false);
      }, RENDIRSE_MS);
    }, PLAN_B_MS);
  }, [revelar]);

  const pausar = useCallback(() => {
    const p = playerRef.current;
    if (!p || !listoRef.current) return;
    clearTimeout(planBRef.current);
    try { p.pauseVideo(); } catch { return; }
    // La portada de pausa aparece al instante, antes de que YouTube muestre
    // su propia pantalla de pausa.
    setEstado(YT.PAUSA);
    setPidiendo(false);
    vieneDeParadaRef.current = true;
  }, []);

  const alternar = useCallback(() => {
    const p = playerRef.current;
    if (!p || !listoRef.current) return;
    let s;
    try { s = p.getPlayerState(); } catch { return; }
    if (s === YT.REPRODUCIENDO || s === YT.CARGANDO) pausar();
    else reproducir();
  }, [pausar, reproducir]);

  const saltarA = useCallback((segundos, definitivo = true) => {
    const p = playerRef.current;
    if (!p || !listoRef.current) return;
    try {
      const d = p.getDuration() || 0;
      const destino = Math.max(0, d ? Math.min(segundos, d - 0.5) : segundos);
      p.seekTo(destino, definitivo);
      setTiempo(destino);
      marcarActividad();
    } catch { /* sin reproductor */ }
  }, [marcarActividad]);

  const tiempoActual = () => {
    try { return playerRef.current?.getCurrentTime() || 0; } catch { return 0; }
  };

  const cambiarVolumen = useCallback((valor) => {
    const p = playerRef.current;
    const v = Math.max(0, Math.min(100, Math.round(valor)));
    setVolumen(v);
    if (!p || !listoRef.current) return;
    marcarActividad();
    try {
      p.setVolume(v);
      if (v === 0) { p.mute(); setSilenciado(true); }
      else { p.unMute(); setSilenciado(false); setSinSonidoForzado(false); }
    } catch { /* sin reproductor */ }
  }, [marcarActividad]);

  const alternarSonido = useCallback(() => {
    const p = playerRef.current;
    if (!p || !listoRef.current) return;
    marcarActividad();
    try {
      if (silenciado) {
        const v = volumen > 0 ? volumen : 60;
        p.unMute();
        p.setVolume(v);
        setVolumen(v);
        setSilenciado(false);
        setSinSonidoForzado(false);
      } else {
        p.mute();
        setSilenciado(true);
      }
    } catch { /* sin reproductor */ }
  }, [silenciado, volumen, marcarActividad]);

  const alternarSubtitulos = useCallback(() => {
    const nuevo = !subtitulosRef.current;
    subtitulosRef.current = nuevo;
    pistaAplicadaRef.current = nuevo;
    setSubtitulos(nuevo);
    marcarActividad();
    aplicarSubtitulos(nuevo);
  }, [aplicarSubtitulos, marcarActividad]);

  // Menú de velocidad. Al cerrarlo, el foco vuelve a su botón (antes se
  // perdía en la página y el teclado dejaba de controlar el video).
  const cerrarMenuVelocidad = useCallback((devolverFoco) => {
    setMenuVelocidad(false);
    if (devolverFoco) botonVelocidadRef.current?.focus({ preventScroll: true });
  }, []);

  const elegirVelocidad = (v) => {
    setVelocidad(v);
    cerrarMenuVelocidad(true);
    marcarActividad();
    try { playerRef.current?.setPlaybackRate(v); } catch { /* sin reproductor */ }
  };

  // Abierto con el teclado: el foco va a la velocidad marcada.
  useEffect(() => {
    if (!menuVelocidad || !abrirMenuConTecladoRef.current) return;
    abrirMenuConTecladoRef.current = false;
    const menu = menuRef.current;
    const marcada = menu?.querySelector('[aria-checked="true"]') || menu?.querySelector("button");
    marcada?.focus({ preventScroll: true });
  }, [menuVelocidad]);

  const alTeclearMenu = (e) => {
    const opciones = [...(menuRef.current?.querySelectorAll('[role="menuitemradio"]') || [])];
    const i = opciones.indexOf(document.activeElement);
    let destino = null;
    if (e.key === "ArrowDown") destino = opciones[(i + 1) % opciones.length];
    else if (e.key === "ArrowUp") destino = opciones[(i - 1 + opciones.length) % opciones.length];
    else if (e.key === "Home") destino = opciones[0];
    else if (e.key === "End") destino = opciones[opciones.length - 1];
    else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      cerrarMenuVelocidad(true);
      return;
    } else return;
    e.preventDefault();
    e.stopPropagation();
    destino?.focus({ preventScroll: true });
  };

  // Con Tab fuera del menú, se cierra.
  const alSalirDelMenu = (e) => {
    const hacia = e.relatedTarget;
    if (hacia && (menuRef.current?.contains(hacia) || hacia === botonVelocidadRef.current)) return;
    if (hacia) setMenuVelocidad(false);
  };

  const entrarPantallaCompleta = useCallback(() => {
    const el = raizRef.current;
    if (!el) return;
    if (!admitePantallaCompleta(el)) {
      setPantalla("simulada");
      return;
    }
    let pedido;
    try {
      pedido = el.requestFullscreen ? el.requestFullscreen({ navigationUI: "hide" }) : el.webkitRequestFullscreen();
    } catch {
      setPantalla("simulada");
      return;
    }
    // Algunos navegadores dentro de apps aceptan el pedido y nunca responden:
    // si a los 2 s no hay pantalla completa, se usa la simulada.
    const reserva = setTimeout(() => {
      if (elementoEnPantallaCompleta() !== el) setPantalla("simulada");
    }, 2000);
    Promise.resolve(pedido)
      .then(() => {
        clearTimeout(reserva);
        // En Android gira a horizontal si puede; si no, no pasa nada.
        try { window.screen?.orientation?.lock?.("landscape")?.catch?.(() => {}); } catch { /* no soportado */ }
      })
      .catch(() => {
        clearTimeout(reserva);
        setPantalla("simulada");
      });
  }, []);

  const salirPantallaCompleta = useCallback(() => {
    if (elementoEnPantallaCompleta()) {
      const salir = document.exitFullscreen || document.webkitExitFullscreen;
      try { salir?.call(document)?.catch?.(() => {}); } catch { /* ya salió */ }
    }
    setPantalla("normal");
  }, []);

  const alternarPantalla = useCallback(() => {
    if (pantalla === "normal") entrarPantallaCompleta();
    else salirPantallaCompleta();
  }, [pantalla, entrarPantallaCompleta, salirPantallaCompleta]);

  const reintentar = () => {
    setApi("cargando");
    setErrorVideo(null);
    setEstado(YT.SIN_EMPEZAR);
    setEmpezado(false);
    setPidiendo(false);
    setPistas([]);
    setIntento((n) => n + 1);
  };

  const mostrarControles = controles || !reproduciendo || menuVelocidad;

  // ------------------------------------------------------------- foco
  // Si el botón que tenía el foco desaparece (el play grande de la portada,
  // la barra al terminar, el menú de velocidad...), el foco vuelve al
  // reproductor en lugar de perderse en la página: así el teclado sigue
  // funcionando sin tener que recorrer todo con Tab otra vez.
  const rescatarFoco = useCallback(() => {
    const raiz = raizRef.current;
    const activo = document.activeElement;
    if (!raiz || !raiz.isConnected || (activo && activo !== document.body)) return;
    ultimoFocoRef.current = raiz;
    raiz.focus({ preventScroll: true });
  }, []);
  const alEnfocarDentro = (e) => {
    ultimoFocoRef.current = e.target;
  };
  const alDesenfocarDentro = (e) => {
    const hacia = e.relatedTarget;
    if (hacia && raizRef.current?.contains(hacia)) return;
    if (hacia) { ultimoFocoRef.current = null; return; } // se fue a otro lado
    // Sin destino: o la alumna hizo clic fuera / cambió de ventana (el
    // elemento sigue en la página) o el elemento desapareció o se desactivó
    // (el play grande se desactiva mientras arranca). Chrome avisa del blur
    // antes de quitarlo, así que se mira un instante después.
    const objetivo = e.target;
    setTimeout(() => {
      if (ultimoFocoRef.current !== objetivo) return;
      if (objetivo.isConnected && !objetivo.disabled) ultimoFocoRef.current = null;
      else rescatarFoco();
    }, 0);
  };
  // Por si el navegador no avisa del blur al quitar o desactivar el elemento.
  useLayoutEffect(() => {
    const ultimo = ultimoFocoRef.current;
    if (!ultimo || ultimo === raizRef.current || (ultimo.isConnected && !ultimo.disabled)) return;
    rescatarFoco();
  });

  // ----------------------------------------------------- ratón y teclado
  const alPresionarSuperficie = (e) => {
    menuAlPresionarRef.current = menuVelocidad;
    soloMostrarRef.current = e.pointerType === "touch" && !mostrarControles;
    if (e.pointerType === "touch") revelar();
  };

  const alClicSuperficie = (e) => {
    if (menuVelocidad || menuAlPresionarRef.current) {
      menuAlPresionarRef.current = false;
      setMenuVelocidad(false);
      return;
    }
    if (soloMostrarRef.current) { soloMostrarRef.current = false; return; }
    clearTimeout(clicRef.current);
    if (e.detail > 1) return; // lo maneja el doble clic
    // Se espera un instante por si es doble clic (pantalla completa), para
    // no pausar y reanudar de golpe.
    clicRef.current = setTimeout(() => alternar(), 220);
  };

  const alDobleClicSuperficie = () => {
    clearTimeout(clicRef.current);
    alternarPantalla();
  };

  const alTeclear = (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const etiqueta = e.target?.tagName;
    const enBoton = etiqueta === "BUTTON";
    const enRango = etiqueta === "INPUT";
    const k = e.key;
    if ((k === " " || k === "Enter") && (enBoton || enRango)) return;
    if (enRango && /^(Arrow|Home|End|Page)/.test(k)) return;

    let usado = true;
    switch (k) {
      case " ":
      case "k":
      case "K":
        alternar();
        break;
      case "ArrowLeft":
        if (empezado) saltarA(tiempoActual() - 10); else usado = false;
        break;
      case "ArrowRight":
        if (empezado) saltarA(tiempoActual() + 10); else usado = false;
        break;
      case "ArrowUp":
        cambiarVolumen((silenciado ? 0 : volumen) + 10);
        break;
      case "ArrowDown":
        cambiarVolumen((silenciado ? 0 : volumen) - 10);
        break;
      case "f":
      case "F":
        alternarPantalla();
        break;
      case "m":
      case "M":
        alternarSonido();
        break;
      case "c":
      case "C":
        if (pistas.length) alternarSubtitulos(); else usado = false;
        break;
      case "Escape":
        if (menuVelocidad) cerrarMenuVelocidad(menuRef.current?.contains(document.activeElement));
        else if (pantalla === "simulada") salirPantallaCompleta();
        else usado = false;
        break;
      default:
        usado = false;
    }
    if (usado) {
      e.preventDefault();
      e.stopPropagation();
      revelar();
    }
  };

  const alMoverRaton = (e) => {
    if (e.pointerType === "touch") return;
    revelar();
  };

  const alSalirRaton = () => {
    punteroEnBarraRef.current = false;
    if (estado === YT.REPRODUCIENDO && !menuVelocidad) {
      clearTimeout(ocultarRef.current);
      if (puedeOcultar()) setControles(false);
    }
  };

  // ------------------------------------------------------------- vista
  let vista = "video";
  if (api === "error") vista = "error-api";
  else if (errorVideo !== null) vista = "error-video";
  else if (!empezado || estado === YT.SIN_EMPEZAR || estado === YT.LISTO) vista = "portada";
  else if (estado === YT.TERMINADO) vista = "fin";
  else if (estado === YT.PAUSA) vista = "pausa";

  const conBarra = empezado && (vista === "video" || vista === "pausa");
  // Si la barra desaparece con el ratón encima, no llega el pointerleave.
  useEffect(() => {
    if (!conBarra) punteroEnBarraRef.current = false;
  }, [conBarra]);

  const recorteAbierto =
    conSubtitulos && vista === "video" && reproduciendo && recorteAbiertoDesde === ultimaActividad;

  const tiempoVisible = arrastre ?? tiempo;
  const pct = duracion > 0 ? Math.min(100, (tiempoVisible / duracion) * 100) : 0;
  const pctCargado = Math.max(pct, Math.min(100, cargado * 100));
  const pista = `linear-gradient(to right, #905361 0 ${pct}%, rgba(255,255,255,.55) ${pct}% ${pctCargado}%, rgba(255,255,255,.22) ${pctCargado}% 100%)`;
  const volumenVisible = silenciado ? 0 : volumen;
  const pistaVolumen = `linear-gradient(to right, #FDE5E5 0 ${volumenVisible}%, rgba(255,255,255,.25) ${volumenVisible}% 100%)`;
  const miniatura = getYouTubeThumbnail(videoId || videoDeLista);
  const enPantallaCompleta = pantalla !== "normal";

  const botonCtl =
    "inline-flex items-center justify-center rounded-full text-white hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FDE5E5] transition-colors";

  return (
    <div
      ref={raizRef}
      className={`pvp-raiz absolute inset-0 isolate bg-black overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-[#FDE5E5] focus-visible:ring-inset ${
        pantalla === "simulada" ? "pvp-simulada" : ""
      } ${mostrarControles ? "" : "cursor-none"}`}
      role="region"
      aria-roledescription="reproductor de video"
      aria-label={title ? `Clase: ${title}` : "Video de la clase"}
      tabIndex={0}
      onKeyDown={alTeclear}
      onFocus={alEnfocarDentro}
      onBlur={alDesenfocarDentro}
      onPointerMove={alMoverRaton}
      onMouseLeave={alSalirRaton}
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      data-pvp-vista={vista}
      data-pvp-recorte={recorteAbierto ? "abierto" : "cerrado"}
    >
      {/* 1. Video de YouTube, sin clics ni foco y con sus barras recortadas */}
      <div className="pvp-escenario z-0">
        <div ref={hostRef} className={`pvp-recorte ${recorteAbierto ? "pvp-recorte--abierto" : ""}`} inert aria-hidden="true" />
      </div>

      {/* 2. Superficie que recibe los clics en lugar de YouTube */}
      <div
        className="absolute inset-0 z-10"
        aria-hidden="true"
        onPointerDown={alPresionarSuperficie}
        onClick={alClicSuperficie}
        onDoubleClick={alDobleClicSuperficie}
      />

      {/* 3. Pantallas propias que tapan a YouTube */}
      {(vista === "portada" || vista === "pausa") && (
        <div
          className={`absolute inset-0 z-20 flex items-center justify-center bg-[#1B3854] cursor-pointer ${
            vista === "pausa" ? "pb-14 sm:pb-16" : ""
          }`}
          onClick={() => (api === "lista" ? reproducir() : null)}
        >
          {miniatura && (
            <img
              src={miniatura}
              alt=""
              draggable="false"
              className="absolute inset-0 w-full h-full object-cover"
              onError={(e) => { e.currentTarget.style.display = "none"; }}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#1B3854]/95 via-[#1B3854]/70 to-[#5E2B35]/60" />
          <div className="relative flex flex-col items-center gap-3 px-6 text-center">
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); reproducir(); }}
              disabled={api !== "lista" || pidiendo}
              aria-label={vista === "pausa" ? "Seguir viendo la clase" : "Reproducir la clase"}
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#905361] text-white flex items-center justify-center shadow-xl ring-4 ring-white/15 hover:bg-[#5E2B35] hover:scale-105 transition disabled:cursor-wait focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FDE5E5]"
            >
              {api !== "lista" || pidiendo ? (
                <Loader2 className="w-7 h-7 sm:w-9 sm:h-9 animate-spin" />
              ) : (
                <Play className="w-7 h-7 sm:w-9 sm:h-9 translate-x-0.5" fill="currentColor" />
              )}
            </button>
            {vista === "pausa" ? (
              <p className="pvp-etiqueta-pausa text-white/85 text-xs sm:text-sm font-semibold uppercase tracking-widest">En pausa</p>
            ) : (
              title && (
                <p className="text-white font-bold text-sm sm:text-lg max-w-md leading-snug line-clamp-2 drop-shadow">
                  {title}
                </p>
              )
            )}
          </div>
        </div>
      )}

      {vista === "fin" && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-gradient-to-br from-[#1B3854] to-[#5E2B35] px-4">
          <div className="flex flex-col items-center text-center gap-3 sm:gap-4">
            <p className="text-[#FDE5E5] text-[11px] sm:text-xs font-bold uppercase tracking-widest">Terminaste esta clase</p>
            <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={reproducir}
                className="inline-flex items-center gap-2 px-4 py-2 sm:px-5 sm:py-2.5 rounded-xl border border-white/40 text-white text-sm font-bold hover:bg-white/10 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FDE5E5]"
              >
                <RotateCcw size={16} /> Volver a ver
              </button>
              {onNext && (
                <button
                  type="button"
                  onClick={onNext}
                  className="inline-flex items-center gap-2 px-4 py-2 sm:px-5 sm:py-2.5 rounded-xl bg-[#905361] text-white text-sm font-bold hover:bg-[#7a4552] transition shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FDE5E5]"
                >
                  Siguiente clase <SkipForward size={16} />
                </button>
              )}
            </div>
            {onNext && nextTitle && (
              <p className="text-white/70 text-xs sm:text-sm max-w-sm line-clamp-1">{nextTitle}</p>
            )}
          </div>
        </div>
      )}

      {(vista === "error-api" || vista === "error-video") && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#1B3854] px-6">
          <div className="flex flex-col items-center text-center gap-3 max-w-sm" role="alert">
            <AlertTriangle className="text-[#FDE5E5]" size={32} />
            <p className="text-white font-bold text-sm sm:text-base">
              {vista === "error-api" ? "No se pudo cargar el video" : mensajeDeError(errorVideo)}
            </p>
            <p className="text-white/70 text-xs sm:text-sm">
              {vista === "error-api"
                ? "Revisa tu conexión a internet e inténtalo de nuevo."
                : "Inténtalo de nuevo. Si sigue igual, escríbele a soporte."}
            </p>
            <button
              type="button"
              onClick={reintentar}
              className="mt-1 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#905361] text-white text-sm font-bold hover:bg-[#7a4552] transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FDE5E5]"
            >
              <RefreshCw size={16} /> Reintentar
            </button>
          </div>
        </div>
      )}

      {/* 4. Marca de agua: encima de todo menos de los controles */}
      <div className="pvp-escenario pvp-capa-marca z-30">
        <MarcaDeAgua texto={marca} />
      </div>

      {/* iPhone: el video arrancó sin sonido (plan B) */}
      {sinSonidoForzado && silenciado && vista === "video" && (
        <button
          type="button"
          onClick={alternarSonido}
          className="absolute top-3 left-3 z-40 inline-flex items-center gap-2 px-3 py-2 rounded-full bg-white text-[#1B3854] text-xs sm:text-sm font-bold shadow-lg hover:bg-[#FDE5E5] transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FDE5E5]"
        >
          <VolumeX size={16} /> Activar sonido
        </button>
      )}

      {/* 5. Controles propios */}
      {conBarra && (
        <div
          ref={barraRef}
          className={`pvp-degradado absolute inset-x-0 bottom-0 z-40 px-2 sm:px-4 pt-10 pb-1.5 sm:pb-2.5 transition-opacity duration-300 ${
            mostrarControles ? "opacity-100" : "opacity-0 pointer-events-none"
          }`}
          onFocusCapture={revelar}
          onBlurCapture={(e) => {
            if (!barraRef.current?.contains(e.relatedTarget)) revelar();
          }}
          onPointerEnter={(e) => {
            if (e.pointerType !== "touch") punteroEnBarraRef.current = true;
          }}
          onPointerLeave={() => {
            if (!punteroEnBarraRef.current) return;
            punteroEnBarraRef.current = false;
            revelar();
          }}
        >
          <input
            type="range"
            className="pvp-rango"
            min={0}
            max={duracion || 0}
            step="0.1"
            value={Math.min(tiempoVisible, duracion || 0)}
            style={{ "--pvp-pista": pista }}
            aria-label="Avance de la clase"
            aria-valuetext={`${formatTime(tiempoVisible)} de ${formatTime(duracion)}`}
            onChange={(e) => {
              const v = Number(e.target.value);
              setArrastre(v);
              saltarA(v, false);
            }}
            onPointerUp={(e) => {
              saltarA(Number(e.currentTarget.value), true);
              setArrastre(null);
            }}
            onKeyUp={(e) => {
              saltarA(Number(e.currentTarget.value), true);
              setArrastre(null);
            }}
            onBlur={() => setArrastre(null)}
          />

          <div className="flex items-center gap-1 sm:gap-2 mt-0.5">
            <button
              type="button"
              onClick={alternar}
              aria-label={reproduciendo || pidiendo ? "Pausar" : "Reproducir"}
              className={`${botonCtl} w-9 h-9 sm:w-10 sm:h-10`}
            >
              {reproduciendo || pidiendo ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
            </button>

            <button
              type="button"
              onClick={alternarSonido}
              aria-label={silenciado ? "Activar sonido" : "Silenciar"}
              className={`${botonCtl} w-9 h-9 sm:w-10 sm:h-10`}
            >
              {silenciado || volumen === 0 ? <VolumeX size={20} /> : <Volume2 size={20} />}
            </button>
            <div className="hidden sm:block w-24">
              <input
                type="range"
                className="pvp-rango"
                min={0}
                max={100}
                step="1"
                value={volumenVisible}
                style={{ "--pvp-pista": pistaVolumen }}
                aria-label="Volumen"
                aria-valuetext={`${volumenVisible} %`}
                onChange={(e) => cambiarVolumen(Number(e.target.value))}
              />
            </div>

            <span className="ml-1 text-white/90 text-xs sm:text-sm tabular-nums whitespace-nowrap">
              {formatTime(tiempoVisible)} <span className="text-white/50">/ {formatTime(duracion)}</span>
            </span>

            <div className="flex-1" />

            {pistas.length > 0 && (
              <button
                type="button"
                onClick={alternarSubtitulos}
                aria-label="Subtítulos"
                aria-pressed={subtitulos}
                className={`${botonCtl} w-9 h-9 sm:w-10 sm:h-10 ${subtitulos ? "bg-white/20 text-[#FDE5E5]" : ""}`}
              >
                <Captions size={20} />
              </button>
            )}

            <div className="relative">
              <button
                ref={botonVelocidadRef}
                type="button"
                onClick={(e) => {
                  abrirMenuConTecladoRef.current = e.detail === 0; // Enter o espacio
                  setMenuVelocidad((v) => !v);
                }}
                aria-label={`Velocidad: ${fmtVelocidad(velocidad)}`}
                aria-haspopup="menu"
                aria-expanded={menuVelocidad}
                className={`${botonCtl} h-9 sm:h-10 px-2.5 text-xs sm:text-sm font-bold tabular-nums`}
              >
                {fmtVelocidad(velocidad)}
              </button>
              {menuVelocidad && (
                <div
                  ref={menuRef}
                  role="menu"
                  aria-label="Velocidad de reproducción"
                  onKeyDown={alTeclearMenu}
                  onBlur={alSalirDelMenu}
                  className="absolute bottom-full right-0 mb-2 w-28 py-1.5 rounded-xl bg-[#1B3854] border border-white/10 shadow-2xl"
                >
                  {VELOCIDADES.map((v) => (
                    <button
                      key={v}
                      type="button"
                      role="menuitemradio"
                      aria-checked={velocidad === v}
                      onClick={() => elegirVelocidad(v)}
                      className={`w-full text-left px-3 py-1.5 text-sm tabular-nums transition-colors focus-visible:outline-none focus-visible:bg-white/15 ${
                        velocidad === v ? "text-[#FDE5E5] font-bold" : "text-white/85 hover:bg-white/10"
                      }`}
                    >
                      {v === 1 ? "Normal" : fmtVelocidad(v)}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={alternarPantalla}
              aria-label={enPantallaCompleta ? "Salir de pantalla completa" : "Pantalla completa"}
              className={`${botonCtl} w-9 h-9 sm:w-10 sm:h-10`}
            >
              {enPantallaCompleta ? <Minimize size={20} /> : <Maximize size={20} />}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Punto de entrada
// ---------------------------------------------------------------------------
// url: enlace del video tal como lo guarda la admin (cualquier forma de YouTube,
//   también una lista).
// lessonKey: id de la clase; al cambiar, el reproductor vuelve a la portada.
// onNext / nextTitle: botón "Siguiente clase" en la pantalla final.
// watermark: texto de la marca de agua (por defecto, el correo de la usuaria).
function ProtectedVideoPlayer({ url, title, lessonKey, onNext, nextTitle, watermark }) {
  const { user } = useAuth();
  const marca = watermark ?? (user?.email || user?.username || "");
  const enlace = describeVideoUrl(url);

  // Un enlace de YouTube nunca cae en el iframe simple (que trae los botones
  // de YouTube para copiar y compartir).
  if (enlace.tipo === "youtube-desconocido") return <AvisoEnlaceNoValido />;

  if (enlace.tipo === "youtube" || enlace.tipo === "lista") {
    return (
      <ReproductorYouTube
        videoId={enlace.videoId || null}
        listaId={enlace.listaId || null}
        inicio={getYouTubeStart(url)}
        fuente={lessonKey ?? url}
        title={title}
        marca={marca}
        onNext={onNext}
        nextTitle={nextTitle}
      />
    );
  }

  return <ReproductorSimple url={url} title={title} marca={marca} />;
}

export default ProtectedVideoPlayer;
