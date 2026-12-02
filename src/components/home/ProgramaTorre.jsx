import { useEffect, useRef, useState } from "react";

// El temario como obra en construcción: la torre del logo se levanta piso a piso
// a medida que se recorren las fases. Los pisos van de abajo (Fase 1) hacia arriba.
const PISOS = [
  { y: 404, w: 132, h: 40 },
  { y: 362, w: 132, h: 40 },
  { y: 320, w: 132, h: 40 },
  { y: 278, w: 108, h: 40 },
  { y: 236, w: 108, h: 40 },
  { y: 194, w: 108, h: 40 },
  { y: 152, w: 78, h: 40 },
  { y: 110, w: 78, h: 40 }
];
const CENTRO = 130;

const Torre = ({ levantados }) => (
  <svg viewBox="0 0 260 520" className="block w-full h-auto" aria-hidden="true">
    {/* Línea de tierra */}
    <line x1="6" y1="446" x2="254" y2="446" stroke="#FDE5E5" strokeOpacity="0.45" strokeWidth="1.2" />

    {PISOS.map((p, i) => {
      const x = CENTRO - p.w / 2;
      const listo = i < levantados;
      const corte = x + p.w * 0.42; // arista: cara en sombra a la izquierda, como en el logo
      return (
        <g key={i}>
          {/* Lo proyectado: línea de puntos */}
          <rect
            x={x} y={p.y} width={p.w} height={p.h}
            fill="none" stroke="#FDE5E5" strokeOpacity="0.35" strokeWidth="1" strokeDasharray="3 4"
          />
          {/* Lo construido: el piso baja a su sitio */}
          <g
            style={{
              opacity: listo ? 1 : 0,
              transform: listo ? "translateY(0)" : "translateY(-26px)",
              transition: "transform .7s cubic-bezier(.16,1,.3,1), opacity .35s"
            }}
          >
            <rect x={x} y={p.y} width={p.w} height={p.h} fill="#FDE5E5" />
            <rect x={x} y={p.y} width={corte - x} height={p.h} fill="#E9BFC0" />
            {[8, 16, 24, 32].map((dy) => (
              <line key={dy} x1={x + 6} x2={corte - 6} y1={p.y + dy} y2={p.y + dy} stroke="#905361" strokeWidth="1.4" />
            ))}
            {[0.56, 0.7, 0.84].map((f) => (
              <rect key={f} x={x + p.w * f - 4} y={p.y + 10} width="8" height="20" fill="#905361" fillOpacity="0.55" />
            ))}
            <rect x={x} y={p.y} width={p.w} height={p.h} fill="none" stroke="#905361" strokeWidth="1.4" />
          </g>
        </g>
      );
    })}

    {/* Remate y antena: aparecen al terminar la obra */}
    <g style={{ opacity: levantados >= PISOS.length ? 1 : 0.28, transition: "opacity .8s .3s" }}>
      <rect x={CENTRO - 22} y="86" width="44" height="23" fill="#FDE5E5" stroke="#905361" strokeWidth="1.4" />
      <line x1={CENTRO} y1="86" x2={CENTRO} y2="30" stroke="#F0D98C" strokeWidth="2.5" strokeLinecap="round" />
    </g>

    {/* Pétalos del loto, los cimientos */}
    <g fill="#B8707F" fillOpacity="0.92" stroke="#FDE5E5" strokeWidth="1.4">
      <path d="M130 500 C 70 496, 26 462, 12 404 C 70 412, 116 446, 130 500 Z" />
      <path d="M130 500 C 190 496, 234 462, 248 404 C 190 412, 144 446, 130 500 Z" />
    </g>
  </svg>
);

const ProgramaTorre = ({ fases }) => {
  const [levantados, setLevantados] = useState(0);
  const items = useRef([]);

  // Un piso se levanta cuando su fase cruza el 62 % de la altura de la ventana.
  useEffect(() => {
    const contar = () => {
      const linea = window.innerHeight * 0.62;
      setLevantados(items.current.filter((el) => el && el.getBoundingClientRect().top < linea).length);
    };
    const obs = new IntersectionObserver(contar, { rootMargin: "0px 0px -38% 0px", threshold: [0, 0.01] });
    items.current.forEach((el) => el && obs.observe(el));
    return () => obs.disconnect();
  }, []);

  return (
    <section id="programa" className="relative bg-marino-profundo text-white">
      <div aria-hidden="true" className="absolute inset-0 reticula-cianotipo pointer-events-none" />

      <div className="relative max-w-[1240px] mx-auto px-6 py-20 md:py-28">
        <div className="max-w-2xl mb-14 md:mb-20">
          <h2 className="text-[2.4rem] md:text-[3.4rem] font-bold leading-[1.04]">De los cimientos al rascacielos</h2>
          <p className="mt-5 text-lg text-white/75 leading-relaxed max-w-xl">
            Ocho fases, en orden. Cada una levanta un piso de tu negocio digital, así siempre sabes cuál es el siguiente paso.
          </p>
        </div>

        <div className="grid grid-cols-[76px_minmax(0,1fr)] sm:grid-cols-[120px_minmax(0,1fr)] lg:grid-cols-[300px_minmax(0,1fr)] gap-x-6 sm:gap-x-10 lg:gap-x-20">
          <div>
            <div className="sticky top-28 lg:top-24">
              <Torre levantados={levantados} />
              <p className="hidden lg:block mt-3 text-center text-sm text-white/60">
                {levantados === 0 ? "Terreno listo para empezar" : levantados === fases.length ? "Obra terminada" : `Piso ${levantados} de ${fases.length}`}
              </p>
            </div>
          </div>

          <ol>
            {fases.map((f, i) => (
              <li
                key={f.title}
                ref={(el) => { items.current[i] = el; }}
                className="py-8 lg:py-10 first:pt-0 border-b border-white/12 last:border-b-0"
              >
                <p className={`text-[15px] font-medium transition-colors duration-500 ${i < levantados ? "text-[#F0D98C]" : "text-white/55"}`}>
                  Fase {i + 1}, {f.phase}
                </p>
                <h3 className="mt-1 text-2xl lg:text-[1.9rem] font-bold leading-tight">{f.title}</h3>
                <p className="mt-2.5 text-white/75 leading-relaxed max-w-[34rem]">{f.desc}</p>
                <ul className="mt-4 space-y-1.5">
                  {f.topics.map((t) => (
                    <li key={t} className="flex gap-3 text-[15px] text-rosa">
                      <span aria-hidden="true" className="mt-[0.62em] h-px w-4 shrink-0 bg-rosa/60" />
                      {t}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
};

export default ProgramaTorre;
