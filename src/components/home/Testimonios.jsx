import { useEffect, useState } from "react";
import axios from "../../api/axios";
import { Star } from "lucide-react";

// Testimonios reales que el admin marcó como destacados (Admin → Testimonios).
// Si no hay ninguno, o el servidor no responde, la sección no aparece.
const Testimonios = () => {
  const [items, setItems] = useState([]);

  useEffect(() => {
    let vivo = true;
    axios.get("/testimonials/public/featured?limit=9")
      .then(({ data }) => { if (vivo && Array.isArray(data)) setItems(data); })
      .catch(() => {});
    return () => { vivo = false; };
  }, []);

  if (items.length === 0) return null;

  return (
    <section id="testimonios" className="bg-white py-20 md:py-28">
      <div className="max-w-[1240px] mx-auto px-6">
        <h2 className="text-[2.2rem] md:text-[3rem] font-bold text-marino leading-[1.08] max-w-2xl">
          Lo que cuentan las Arquitectas que ya empezaron
        </h2>
        <p className="mt-4 text-marino/65 text-[15px] max-w-xl">
          Son experiencias de alumnas. Cada camino es distinto y no representan una promesa de resultados.
        </p>
      </div>

      {/* En el celular se desliza con el dedo; en computador se acomodan en columnas. */}
      <div className="mt-10 md:max-w-[1240px] md:mx-auto md:px-6">
        <ul className="flex gap-4 overflow-x-auto snap-x snap-mandatory px-6 pb-4 md:block md:overflow-visible md:snap-none md:px-0 md:columns-2 lg:columns-3 md:gap-6">
          {items.map((t) => (
            <li key={t._id} className="snap-center shrink-0 w-[82vw] max-w-[340px] md:w-auto md:max-w-none md:mb-6 md:break-inside-avoid">
              <figure className="bg-ivory rounded-2xl overflow-hidden">
                {t.image && (
                  <img src={t.image} alt="" loading="lazy" className="w-full max-h-[340px] object-cover object-top" />
                )}
                <div className="p-6">
                  <p className="flex gap-0.5" role="img" aria-label={`${t.rating} de 5 estrellas`}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star key={n} size={15} className={n <= t.rating ? "text-[#C9A227] fill-[#C9A227]" : "text-marino/20"} />
                    ))}
                  </p>
                  <blockquote className="mt-3 text-marino/85 leading-relaxed whitespace-pre-line line-clamp-[9]">{t.content}</blockquote>
                  <figcaption className="mt-5 flex items-center gap-3 font-semibold text-marino text-[15px]">
                    {t.author?.avatar && (
                      <img src={t.author.avatar} alt="" loading="lazy" className="w-9 h-9 rounded-full object-cover" />
                    )}
                    {t.author?.username || "Arquitecta"}
                  </figcaption>
                </div>
              </figure>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

export default Testimonios;
