import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import axios from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { toast } from "react-hot-toast";
import {
  Check, Loader2, Instagram, Video, Mail, Send, PlayCircle, CalendarPlus,
  HeartHandshake, Rocket, X, Plus
} from "lucide-react";

import logo from "../assets/landing/logo.webp";
import oficina from "../assets/landing/oficina-1200.webp";
import oficinaChica from "../assets/landing/oficina-720.webp";
import abrazo from "../assets/landing/abrazo-1300.webp";
import abrazoChica from "../assets/landing/abrazo-760.webp";
import darlis from "../assets/landing/darlis-1300.webp";
import darlisChica from "../assets/landing/darlis-760.webp";
import sofa from "../assets/landing/sofa-1280.webp";
import sofaChica from "../assets/landing/sofa-760.webp";
import alexander from "../assets/landing/alexander-520.webp";

import Seo, { faqSchema } from "../components/Seo";
import { seoConfigs } from "../seo";
import FloatingCTA from "../components/FloatingCTA";
import ProgramaTorre from "../components/home/ProgramaTorre";
import Testimonios from "../components/home/Testimonios";
import BarraCompraMovil from "../components/home/BarraCompraMovil";
import { getReferral, captureReferralFromUrl } from "../utils/referral";

// El plan mensual ($50, cobrado por Stripe) está OCULTO por ahora: la página solo ofrece
// el pago único. Poner en true para volver a mostrar su tarjeta y su comisión.
const MOSTRAR_PLAN_MENSUAL = false;

// Pago único: el botón lleva a la página del producto en Beacons, que es quien cobra.
const BEACONS_LIFETIME_URL = "https://shop.beacons.ai/darlisfrancofv/c19fded1-f8ee-4684-891a-4b889a942b19";

const PRECIO = "$457";

// Video de presentación (enlace para incrustar, p. ej. https://www.youtube.com/embed/ID).
// Mientras esté vacío, la sección del video no aparece.
const VIDEO_PRESENTACION = "";

const CURRICULUM = [
  {
    phase: "Los cimientos",
    title: "Mentalidad y organización",
    desc: "Prepara el terreno y demuele viejas estructuras de empleada.",
    topics: ["Ingeniería mental y reprogramación", "La oficina de proyectos (Notion y Time Blocking)"]
  },
  {
    phase: "Diseño de interiores",
    title: "Creatividad y fachada",
    desc: "Diseña una identidad visual en redes sociales y crea contenido que conecte.",
    topics: ["Estudio de diseño (Canva Expert)", "Producción visual (CapCut Pro)"]
  },
  {
    phase: "Tecnología",
    title: "Inteligencia artificial",
    desc: "Usa maquinaria pesada para trabajar menos, producir más y automatizar tu negocio.",
    topics: ["Ingeniería de prompts", "Dobles digitales y avatares", "Redacción con ChatGPT"]
  },
  {
    phase: "Vías de acceso",
    title: "Redes sociales y tráfico",
    desc: "Cómo atraer clientes a tu negocio digital utilizando las diferentes plataformas.",
    topics: ["Instagram: la gran avenida", "TikTok, Live y Shop: la autopista viral"]
  },
  {
    phase: "Arquitectura web",
    title: "Desarrollo y embudos",
    desc: "Aprende desde cero a crear tu oficina virtual y sitios web.",
    topics: ["Tu oficina express (Beacons)", "Ingeniería de landing pages"]
  },
  {
    phase: "Subcontratos",
    title: "Monetización diversificada",
    desc: "Trabaja con marcas y franquicias.",
    topics: ["Contratista UGC", "Franquicias digitales (Amazon Influencer)"]
  },
  {
    phase: "Inmobiliaria",
    title: "Tus productos digitales",
    desc: "Dale propósito a tu conocimiento: crea y vende tus propios productos digitales.",
    topics: ["Validación de ideas", "Creación de infoproductos", "Meta Ads (publicidad)"]
  },
  {
    phase: "Administración",
    title: "Finanzas inteligentes",
    desc: "Asegura que el edificio no colapse por falta de presupuesto.",
    topics: ["Mentalidad de dueña", "Profit First y tablas de costos"]
  }
];

const DUDAS = [
  "Quieres generar ingresos digitales, pero no sabes cuál camino tomar.",
  "Te sientes saturada de tanta información y necesitas dirección real.",
  "Estás intentando aprender sola y te cuesta avanzar.",
  "Quieres monetizar desde casa sin desconectarte de lo que más amas.",
  "Necesitas una mentora que te ayude a encontrar tu punto de partida."
];

const INCLUYE = [
  { icono: Video, titulo: "Mentorías en vivo", texto: "Acompañamiento directo para resolver tus dudas, ajustar tus estrategias y trazar tu plan de acción." },
  { icono: PlayCircle, titulo: "Módulos pregrabados", texto: "Lecciones paso a paso sobre distintas formas de monetización y habilidades digitales, a tu propio ritmo." },
  { icono: CalendarPlus, titulo: "Contenido nuevo cada mes", texto: "Actualizaciones constantes para que estés al día con las estrategias del mercado." },
  { icono: HeartHandshake, titulo: "Comunidad privada de Arquitectas", texto: "Mujeres con tu misma visión: apoyo, motivación y networking en nuestro grupo privado." },
  { icono: Rocket, titulo: "Recursos para monetizar", texto: "Plantillas, guías y herramientas prácticas para aplicar lo que vas aprendiendo." }
];

const ES_PARA_TI = [
  "Quieres construir algo propio y necesitas una guía paso a paso.",
  "Empiezas desde cero, sin experiencia en tecnología.",
  "Tienes ratos sueltos: aprendes de madrugada o durante la siesta.",
  "Prefieres aprender en comunidad y no sola."
];

const NO_ES_PARA_TI = [
  "Buscas dinero rápido sin poner trabajo.",
  "Quieres resultados garantizados.",
  "No piensas aplicar lo que aprendes."
];

const OFERTA = [
  "Acceso permanente a todos los cursos, presentes y futuros",
  "Comunidad privada y mentorías incluidas de por vida",
  "Activación inmediata como Partner (afiliada)",
  "Tu link de afiliada personal desde el primer día",
  "Ganas $365.60 USD por cada persona que traigas con este plan"
];

const PREGUNTAS = [
  {
    q: "¿Necesito experiencia o saber de tecnología?",
    a: "No. Empiezas por los cimientos, con mentalidad y organización, y avanzas fase por fase. La parte de páginas web se enseña desde cero."
  },
  {
    q: "¿Cuánto tiempo necesito?",
    a: "El que tengas. Los módulos grabados los ves cuando quieras y a tu ritmo. Las sesiones en vivo se anuncian dentro de la plataforma."
  },
  {
    q: "¿Es un solo pago?",
    a: `Sí. Son ${PRECIO} USD una sola vez, sin mensualidades ni renovaciones, y el acceso es tuyo para siempre.`
  },
  {
    q: "¿Cómo pago y cómo recibo mi acceso?",
    a: "El botón de compra te lleva a nuestra tienda en Beacons, donde haces el pago. Después recibes un correo con tu enlace para crear tu usuario, en 24 horas o menos. Revisa también la carpeta de spam."
  },
  {
    q: "¿Tengo que ser afiliada?",
    a: "No. El pago único te activa como Partner, pero recomendar el programa es decisión tuya."
  },
  {
    q: "¿Me garantizan ingresos?",
    a: "No. Lo que ganes depende de tu trabajo, tu constancia y tu mercado. Nosotras te damos la formación, el acompañamiento y las herramientas."
  },
  {
    q: "¿Puedo pedir un reembolso?",
    a: "La compra no es reembolsable. Antes de pagar, escríbenos y resolvemos todas tus dudas."
  }
];

// Las preguntas también van en los datos para Google, junto a los de la organización.
const seoHome = {
  ...seoConfigs.home,
  jsonLd: {
    ...seoConfigs.home.jsonLd,
    "@graph": [...seoConfigs.home.jsonLd["@graph"], faqSchema(PREGUNTAS)]
  }
};

const ENLACES = [
  { href: "#programa", texto: "Programa" },
  { href: "#planes", texto: "Precio" },
  { href: "#preguntas", texto: "Preguntas" }
];

const BOTON = "brillo-hover inline-flex items-center justify-center rounded-full bg-vino text-white font-semibold hover:bg-vino-oscuro active:scale-[0.98] transition-all duration-300";

const HomePage = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);

  // --- FORMULARIO DE CONTACTO ---
  const [sendingContact, setSendingContact] = useState(false);
  const [contactForm, setContactForm] = useState({ name: "", email: "", message: "" });

  // Captura la atribución de afiliada si llegan con ?ref=<codigo>
  useEffect(() => { captureReferralFromUrl(); }, []);

  // Price IDs vigentes traídos del servidor en runtime (así no dependen del build).
  const [priceConfig, setPriceConfig] = useState({});
  useEffect(() => {
    axios.get("/payment/config").then(({ data }) => setPriceConfig(data || {})).catch(() => {});
  }, []);

  // --- CONFIGURACIÓN DE STRIPE ---
  // Prioridad: config del servidor (runtime) → variable de build → valor fijo.
  const PLAN_IDS = {
    MONTHLY: priceConfig.monthly || "price_1SnZK0DP5qCZDXVtTwJzTKDX",
    // Pago único $457 (acceso de por vida + activación como Partner).
    // POR AHORA no se usa: el pago único se vende en Beacons (ver BEACONS_LIFETIME_URL).
    // Para volver a Stripe, el botón del pago único debe llamar handleSubscribe(PLAN_IDS.LIFETIME).
    LIFETIME: priceConfig.lifetime || import.meta.env.VITE_STRIPE_PRICE_LIFETIME || ""
  };

  const handleSubscribe = async (priceId) => {
    if (!priceId) {
      toast.error("Este plan aún no está disponible. Escríbenos por WhatsApp.");
      return;
    }
    setLoading(true);
    try {
      const payload = { priceId };
      if (user) payload.email = user.email;
      // Atribución de afiliada (si llegó por un link /r/<codigo> o ?ref=)
      const ref = getReferral();
      if (ref) payload.referralCode = ref;

      const { data } = await axios.post("/payment/create-checkout-session", payload);
      window.location.href = data.url;
    } catch (error) {
      console.error(error);
      toast.error("Error al conectar con la pasarela de pago");
      setLoading(false);
    }
  };

  const handleContactChange = (e) => {
    setContactForm({ ...contactForm, [e.target.name]: e.target.value });
  };

  const handleContactSubmit = async (e) => {
    e.preventDefault();
    const formulario = e.target;
    setSendingContact(true);

    try {
      const formData = new FormData(formulario);
      formData.append("access_key", "df696c8e-5159-4f10-9179-230fa2e8f6c9");

      const response = await fetch("https://api.web3forms.com/submit", { method: "POST", body: formData });
      const data = await response.json();

      if (data.success) {
        toast.success("Mensaje enviado. Te responderemos pronto.");
        setContactForm({ name: "", email: "", message: "" });
        formulario.reset();
      } else {
        toast.error("No pudimos enviar tu mensaje. Intenta de nuevo.");
      }
    } catch {
      toast.error("No pudimos enviar tu mensaje. Revisa tu conexión e intenta de nuevo.");
    } finally {
      setSendingContact(false);
    }
  };

  // La barra superior toma fondo al separarse del borde.
  const [scrolleado, setScrolleado] = useState(false);
  useEffect(() => {
    const alScroll = () => setScrolleado(window.scrollY > 24);
    alScroll();
    window.addEventListener("scroll", alScroll, { passive: true });
    return () => window.removeEventListener("scroll", alScroll);
  }, []);

  return (
    <>
      <Seo {...seoHome} />
      {/* App.css vuelve a importar Tailwind y pisa la letra de marca (Outfit) con la del
          sistema en toda la app. Aquí se fija la de marca solo para la landing. */}
      <div
        className="min-h-screen bg-ivory font-sans text-marino overflow-x-clip"
        style={{ "--font-sans": '"Outfit", system-ui, -apple-system, "Segoe UI", sans-serif' }}
      >
        <FloatingCTA className="bottom-24 md:bottom-6" />
        <BarraCompraMovil precio={PRECIO} />

        {/* ── BARRA SUPERIOR ── */}
        <nav
          aria-label="Principal"
          className={`sticky top-0 z-40 transition-colors duration-300 border-b ${scrolleado ? "bg-ivory/95 backdrop-blur-md border-marino/10" : "bg-ivory border-transparent"}`}
        >
          <div className="flex justify-between items-center gap-4 px-6 w-full max-w-[1240px] mx-auto h-[72px]">
            <Link to="/" className="flex items-center gap-2.5 text-marino" aria-label="Arquitecta de tu propio éxito, inicio">
              <img src={logo} alt="" width="158" height="192" className="h-12 w-auto" />
              <span className="font-display font-bold leading-[1.05] text-[1.05rem] sm:text-xl">
                Arquitecta
                <span className="block font-sans font-medium text-[0.68rem] sm:text-xs tracking-normal text-vino">de tu propio éxito</span>
              </span>
            </Link>

            <div className="flex items-center gap-7">
              <div className="hidden lg:flex items-center gap-7 text-[15px] font-medium text-marino/80">
                {ENLACES.map((e) => (
                  <a key={e.href} href={e.href} className="hover:text-vino transition-colors">{e.texto}</a>
                ))}
                <Link to="/agencia" className="hover:text-vino transition-colors">Agencia BluePrint</Link>
              </div>

              {user ? (
                <Link to="/dashboard" className="px-5 py-2.5 rounded-full bg-marino text-white font-semibold text-sm hover:bg-vino transition-colors whitespace-nowrap">
                  Ir al Dashboard
                </Link>
              ) : (
                <Link to="/login" className="px-5 py-2.5 rounded-full border border-marino/30 font-semibold text-sm hover:bg-marino hover:text-white transition-colors whitespace-nowrap">
                  Iniciar sesión
                </Link>
              )}
            </div>
          </div>
        </nav>

        {/* ── PORTADA ── */}
        <header id="portada" className="relative lg:grid lg:grid-cols-[minmax(0,55fr)_minmax(0,45fr)] lg:min-h-[min(820px,calc(100dvh-72px))]">
          <div aria-hidden="true" className="absolute inset-0 reticula-plano reticula-difuminada pointer-events-none" />

          <div className="relative flex flex-col justify-center px-6 pt-8 pb-12 lg:py-14 lg:pr-10 lg:pl-[max(1.5rem,calc((100vw-1240px)/2+1.5rem))]">
            <h1 className="font-bold text-marino leading-[0.98] tracking-[-0.03em] text-[clamp(2rem,calc((100vw-3rem)/7.95),4rem)] lg:text-[clamp(2.7rem,5.1vw,5.2rem)]">
              <span className="mascara-linea"><span style={{ animationDelay: "0.1s" }}>Conviértete en</span></span>
              <span className="mascara-linea"><span style={{ animationDelay: "0.22s" }}>la{" "}
                <em className="relative not-italic text-vino">
                  arquitecta
                  {/* Trazo a lápiz que se dibuja después del texto */}
                  <svg aria-hidden="true" className="absolute left-0 -bottom-1 w-full" height="14" viewBox="0 0 300 16" preserveAspectRatio="none">
                    <path d="M2 11 C 70 3, 150 14, 298 5" fill="none" stroke="#E9C9C5" strokeWidth="7" strokeLinecap="round"
                      className="trazo-dibujado" style={{ "--largo": 320, animationDelay: "0.8s" }} />
                  </svg>
                </em>
              </span></span>
              <span className="mascara-linea"><span style={{ animationDelay: "0.34s" }}>de tu propio éxito.</span></span>
            </h1>

            <p className="mt-6 text-[1.1rem] lg:text-xl text-marino/75 max-w-[31rem] leading-relaxed">
              Aprende en vivo y en comunidad las distintas formas de monetización digital, y encuentra el camino que
              encaja con tu realidad y la vida que quieres construir.
            </p>

            <div className="mt-8 flex flex-col sm:flex-row sm:items-center gap-x-7 gap-y-5">
              <a href="#planes" className={`${BOTON} px-9 py-4 text-lg`}>Quiero unirme hoy</a>
              <p className="leading-tight">
                <span className="font-display cifra text-[2rem] font-bold text-marino">{PRECIO}</span>
                <span className="ml-2 text-marino/65">USD, un solo pago</span>
              </p>
            </div>
          </div>

          <div className="relative h-[118vw] max-h-[640px] lg:h-auto lg:max-h-none">
            <img
              src={oficina}
              srcSet={`${oficinaChica} 720w, ${oficina} 1200w`}
              sizes="(min-width: 1024px) 45vw, 100vw"
              alt="Darlis Franco en su oficina, con el cuadro de Arquitecta de tu Propio Éxito al fondo"
              fetchPriority="high"
              className="absolute inset-0 w-full h-full object-cover object-[50%_38%] lg:object-[50%_45%]"
            />
          </div>
        </header>

        {/* ── LO ESENCIAL ── */}
        <section aria-label="Lo esencial" className="bg-marino text-white">
          <dl className="max-w-[1240px] mx-auto px-6 py-8 grid grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-7">
            {[
              ["8 fases", "paso a paso, desde los cimientos"],
              ["Clases en vivo", "y biblioteca a tu ritmo"],
              ["Comunidad privada", "de Arquitectas"],
              ["De por vida", "un solo pago, sin mensualidades"]
            ].map(([titulo, detalle]) => (
              <div key={titulo}>
                <dt className="font-display text-xl lg:text-2xl font-bold text-rosa">{titulo}</dt>
                <dd className="mt-1 text-[15px] text-white/75">{detalle}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* ── VIDEO (solo si hay enlace) ── */}
        {VIDEO_PRESENTACION && (
          <section aria-label="Video de presentación" className="bg-ivory pt-16 md:pt-24 px-6">
            <div className="max-w-[920px] mx-auto aspect-video rounded-2xl overflow-hidden bg-marino">
              <iframe src={VIDEO_PRESENTACION} title="Darlis te cuenta cómo funciona Arquitecta" className="w-full h-full" loading="lazy" allow="fullscreen; picture-in-picture" allowFullScreen />
            </div>
          </section>
        )}

        {/* ── ¿TE SUENA ESTO? ── */}
        <section className="bg-white lg:grid lg:grid-cols-[minmax(0,45fr)_minmax(0,55fr)]">
          <div className="relative h-[92vw] max-h-[560px] lg:h-auto lg:max-h-none">
            <img
              src={abrazo}
              srcSet={`${abrazoChica} 760w, ${abrazo} 1300w`}
              sizes="(min-width: 1024px) 45vw, 100vw"
              alt="Darlis con su computador en brazos mientras una niña la abraza"
              loading="lazy"
              className="absolute inset-0 w-full h-full object-cover object-[38%_30%]"
            />
          </div>
          <div className="px-6 py-16 lg:py-24 lg:pl-20 lg:pr-[max(1.5rem,calc((100vw-1240px)/2+1.5rem))]">
            <h2 className="text-[2.2rem] md:text-[3rem] font-bold leading-[1.08]">¿Te suena esto?</h2>
            <ul className="mt-8">
              {DUDAS.map((d) => (
                <li key={d} className="py-5 border-t border-marino/12 text-lg lg:text-xl leading-snug text-marino/85">{d}</li>
              ))}
            </ul>
            <p className="pt-6 border-t border-marino/12 text-lg lg:text-xl font-semibold text-vino leading-snug">
              Si dijiste que sí a una sola, este programa es para ti.
            </p>
          </div>
        </section>

        {/* ── QUIÉN TE ENSEÑA ── */}
        <section className="relative bg-[#DDB4A7] lg:grid lg:grid-cols-[minmax(0,50fr)_minmax(0,50fr)]">
          <div className="order-2 relative h-[100vw] max-h-[620px] lg:h-auto lg:max-h-none lg:min-h-[680px]">
            <img
              src={darlis}
              srcSet={`${darlisChica} 760w, ${darlis} 1300w`}
              sizes="(min-width: 1024px) 50vw, 100vw"
              alt="Darlis Franco sonriendo, con los brazos cruzados"
              loading="lazy"
              className="foto-fundida absolute inset-0 w-full h-full object-cover object-[50%_20%]"
            />
          </div>

          <div className="relative z-10 flex flex-col justify-center px-6 pt-16 pb-10 lg:py-24 lg:pr-12 lg:pl-[max(1.5rem,calc((100vw-1240px)/2+1.5rem))]">
            <h2 className="text-[2.6rem] md:text-[3.6rem] font-bold leading-[1.02] text-marino-profundo">Hola, soy Darlis</h2>
            <p className="mt-6 font-display text-2xl md:text-[1.75rem] leading-snug text-vino-oscuro max-w-[26rem]">
              “Aquí no creemos que todas deban empezar igual.”
            </p>
            <div className="mt-6 space-y-4 text-[1.06rem] leading-relaxed text-marino-profundo max-w-[33rem]">
              <p>
                Te ayudo a descubrir qué forma de monetización se adapta mejor a ti, a tus recursos, a tu personalidad,
                a tu tiempo y a las metas que quieres alcanzar.
              </p>
              <p>
                Soy experta en transformar ideas en infoproductos rentables. Conmigo aprenderás a editar en CapCut como
                una pro y a estructurar tu negocio digital, con clases en vivo, guía práctica y comunidad.
              </p>
            </div>
            <p className="mt-8 font-nota text-[2.6rem] leading-none text-vino-oscuro">Darlis Franco</p>

            {/* El otro mentor */}
            <div className="mt-12 pt-8 border-t border-vino-oscuro/25 flex items-center gap-5 max-w-[33rem]">
              <img src={alexander} alt="Alexander Pastrana frente a sus pantallas de trabajo" loading="lazy" className="w-24 h-24 rounded-full object-cover object-[60%_25%] shrink-0" />
              <div>
                <p className="font-display text-xl font-bold text-marino-profundo">Y Alexander Pastrana</p>
                <p className="mt-1 text-[15px] leading-relaxed text-marino-profundo">
                  El cerebro técnico. Aprenderás a usar IA, diseñar en Canva, crear webs y automatizar tus ventas con n8n para ganar tiempo.
                </p>
              </div>
            </div>
          </div>
        </section>

        <Testimonios />

        {/* ── EL PROGRAMA ── */}
        <ProgramaTorre fases={CURRICULUM} />

        {/* ── QUÉ INCLUYE ── */}
        <section className="bg-ivory py-20 md:py-28">
          <div className="max-w-[1240px] mx-auto px-6 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
            <div className="lg:sticky lg:top-28 lg:self-start">
              <h2 className="text-[2.2rem] md:text-[3rem] font-bold leading-[1.08]">Todo lo que necesitas, en un solo lugar</h2>
              <p className="mt-5 text-lg text-marino/70 leading-relaxed max-w-md">
                Arquitecta no es solo contenido. Es un espacio de acompañamiento para dejar de sentirte confundida y avanzar con intención.
              </p>
            </div>
            <ul className="mt-10 lg:mt-0">
              {INCLUYE.map((item) => {
                const Icono = item.icono;
                return (
                  <li key={item.titulo} className="flex gap-5 py-7 border-b border-marino/12 first:pt-0 last:border-b-0">
                    <Icono size={28} strokeWidth={1.6} className="shrink-0 mt-1 text-vino" aria-hidden="true" />
                    <div>
                      <h3 className="text-xl md:text-2xl font-bold">{item.titulo}</h3>
                      <p className="mt-1.5 text-marino/70 leading-relaxed max-w-lg">{item.texto}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        {/* ── PARA QUIÉN ES ── */}
        <section className="bg-white py-20 md:py-28">
          <div className="max-w-[1240px] mx-auto px-6">
            <h2 className="text-[2.2rem] md:text-[3rem] font-bold leading-[1.08]">¿Es para ti?</h2>
            <div className="mt-10 grid md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] gap-6">
              <div className="bg-rosa rounded-[1.75rem] p-8 md:p-11">
                <h3 className="text-2xl font-bold text-vino-oscuro">Es para ti si…</h3>
                <ul className="mt-6 space-y-4">
                  {ES_PARA_TI.map((t) => (
                    <li key={t} className="flex gap-3.5 text-[1.06rem] leading-relaxed">
                      <Check size={22} className="text-vino shrink-0 mt-0.5" aria-hidden="true" /> {t}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-[1.75rem] border border-marino/15 p-8 md:p-11">
                <h3 className="text-2xl font-bold text-marino/80">No es para ti si…</h3>
                <ul className="mt-6 space-y-4">
                  {NO_ES_PARA_TI.map((t) => (
                    <li key={t} className="flex gap-3.5 text-[1.06rem] leading-relaxed text-marino/75">
                      <X size={22} className="text-marino/45 shrink-0 mt-0.5" aria-hidden="true" /> {t}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* ── PRECIO ── */}
        <section id="planes" className="bg-arena py-20 md:py-28">
          <div className="max-w-[1080px] mx-auto px-6">
            <div className="text-center mb-12">
              <h2 className="text-[2.4rem] md:text-[3.4rem] font-bold leading-[1.05]">Invierte en tu futuro</h2>
              <p className="mt-4 text-lg text-marino/70">
                {MOSTRAR_PLAN_MENSUAL ? "Elige el plan que mejor se adapte a tu ritmo." : "Un solo pago y el acceso es tuyo para siempre."}
              </p>
            </div>

            {MOSTRAR_PLAN_MENSUAL && (
              <div className="max-w-md mx-auto mb-10 p-9 bg-white rounded-[1.75rem]">
                <h3 className="text-2xl font-bold">Mensual</h3>
                <p className="mt-3 flex items-baseline gap-1">
                  <span className="font-display cifra text-[3.4rem] font-bold leading-none">$50</span>
                  <span className="text-marino/60">/mes</span>
                </p>
                <ul className="mt-7 space-y-3.5">
                  {["Acceso completo a todos los cursos", "Comunidad privada de alumnas", "Clases en vivo y recursos descargables", "Cancela cuando quieras"].map((f) => (
                    <li key={f} className="flex gap-3 text-marino/75"><Check size={19} className="text-vino shrink-0 mt-0.5" aria-hidden="true" /> {f}</li>
                  ))}
                </ul>
                <button onClick={() => handleSubscribe(PLAN_IDS.MONTHLY)} disabled={loading} className="mt-8 w-full py-4 rounded-full font-semibold bg-rosa text-vino-oscuro hover:bg-vino hover:text-white transition-colors text-lg disabled:opacity-60">
                  {loading ? <Loader2 className="animate-spin mx-auto" /> : "Elegir mensual"}
                </button>
                <p className="text-xs text-marino/65 text-center mt-3 leading-snug">
                  Se renueva automáticamente cada mes. Cancelas cuando quieras.{" "}
                  <Link to="/terminos" className="underline underline-offset-2 hover:text-vino">Compra no reembolsable</Link>.
                </p>
              </div>
            )}

            {/* Pago único: acceso de por vida + Partner */}
            <div className="rounded-[2rem] overflow-hidden bg-marino text-white shadow-alta lg:grid lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
              <div className="p-8 md:p-12">
                <h3 className="text-[1.9rem] md:text-[2.5rem] font-bold leading-tight">
                  Acceso de por vida <span className="block text-rosa">y conviértete en Partner</span>
                </h3>
                <p className="mt-4 text-white/80 text-lg leading-relaxed max-w-xl">
                  Pagas una sola vez y el acceso es tuyo para siempre. Además quedas activada como afiliada desde el día
                  uno, con tu propio link.
                </p>
                <ul className="mt-8 space-y-3.5">
                  {OFERTA.map((f) => (
                    <li key={f} className="flex gap-3 text-white/90">
                      <Check size={21} className="text-[#F0D98C] shrink-0 mt-0.5" aria-hidden="true" /> {f}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="bg-marino-profundo p-8 md:p-12 flex flex-col justify-center text-center">
                <p className="text-white/75">Inversión única</p>
                <p className="mt-2">
                  <span className="font-display cifra text-[5rem] font-bold leading-none">{PRECIO}</span>
                  <span className="text-white/70 text-lg"> USD</span>
                </p>
                <p className="mt-2 text-white/75">Una sola vez. Sin mensualidades.</p>

                <a
                  href={BEACONS_LIFETIME_URL}
                  className="brillo-hover block mt-8 py-4 px-4 sm:px-6 rounded-full font-bold bg-[#D4AF37] text-marino-profundo hover:bg-[#E3C25A] active:scale-[0.98] transition-all duration-300 text-base sm:text-lg"
                >
                  Quiero mi acceso de por vida
                </a>
                <p className="text-[13px] text-white/70 mt-4 leading-snug">
                  El pago se hace en nuestra tienda de Beacons. La{" "}
                  <Link to="/terminos" className="underline underline-offset-2 hover:text-white">compra no es reembolsable</Link>.
                </p>
                <p className="mt-6 pt-6 border-t border-white/15 text-[15px] text-white/80 leading-relaxed">
                  Con <span className="font-bold text-[#F0D98C]">2 personas</span> que refieras con este plan, ya recuperaste tu inversión.
                </p>
              </div>
            </div>

            <p className="mt-8 text-center text-sm text-marino/70 max-w-2xl mx-auto">
              No garantizamos ingresos ni resultados económicos: dependen de tu trabajo, tu constancia y tu mercado.
            </p>
          </div>
        </section>

        {/* ── PREGUNTAS ── */}
        <section id="preguntas" className="bg-ivory py-20 md:py-28">
          <div className="max-w-[1240px] mx-auto px-6 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
            <h2 className="text-[2.2rem] md:text-[3rem] font-bold leading-[1.08]">Lo que más nos preguntan</h2>
            <div className="mt-8 lg:mt-0">
              {PREGUNTAS.map(({ q, a }) => (
                <details key={q} className="group border-b border-marino/15">
                  <summary className="flex items-center justify-between gap-6 py-5 cursor-pointer list-none [&::-webkit-details-marker]:hidden text-lg font-semibold hover:text-vino transition-colors">
                    {q}
                    <Plus size={22} className="shrink-0 text-vino transition-transform duration-300 group-open:rotate-45" aria-hidden="true" />
                  </summary>
                  <p className="pb-6 pr-10 text-marino/75 leading-relaxed">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ── AFILIADAS ── */}
        <section id="afiliadas" className="bg-white py-20 md:py-28">
          <div className="max-w-[1240px] mx-auto px-6">
            <div className="lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16 lg:items-center">
              <p className="font-display cifra text-[7rem] md:text-[10rem] font-bold leading-[0.85] text-vino">80%</p>
              <div className="mt-8 lg:mt-0">
                <h2 className="text-[2.2rem] md:text-[2.8rem] font-bold leading-[1.08]">Recomienda y gana</h2>
                <p className="mt-4 text-lg text-marino/75 leading-relaxed max-w-xl">
                  Al entrar recibes tu propio link. Por cada persona que se inscriba con él ganas el 80 % de su pago
                  único: <strong className="text-marino">$365.60 USD por venta</strong>.
                  {MOSTRAR_PLAN_MENSUAL && " Si elige el plan mensual, ganas $20 cada mes mientras siga activa."}
                </p>
                <div className="mt-7">
                  {user ? (
                    <Link to="/afiliada/aplicar" className={`${BOTON} px-8 py-3.5`}>Solicitar pasar a Partner</Link>
                  ) : (
                    <a href="#planes" className={`${BOTON} px-8 py-3.5`}>Quiero ser Partner</a>
                  )}
                </div>
              </div>
            </div>

            <h3 className="mt-16 text-xl font-bold">Los niveles de Partner</h3>
            <ol className="mt-5 grid sm:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-6">
              {[
                ["Alumna", "En formación, aún sin vender.", "#94a3b8"],
                ["Partner activada", "Recibe link, kit y comisión.", "#905361"],
                ["Seller autorizada", "Capacitación comercial y CRM.", "#1B3854"],
                ["Closer interna", "High-ticket. Solo por invitación.", "#D4AF37"]
              ].map(([nombre, detalle, color], i) => (
                <li key={nombre}>
                  <span aria-hidden="true" className="block h-1.5 rounded-full" style={{ backgroundColor: color }} />
                  <p className="mt-4 font-semibold">{i + 1}. {nombre}</p>
                  <p className="mt-0.5 text-[15px] text-marino/70">{detalle}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ── CIERRE ── */}
        <section className="bg-rosa lg:grid lg:grid-cols-2">
          <div className="order-2 relative h-[112vw] max-h-[680px] lg:h-auto lg:max-h-none lg:min-h-[720px]">
            <img
              src={sofa}
              srcSet={`${sofaChica} 760w, ${sofa} 1280w`}
              sizes="(min-width: 1024px) 50vw, 100vw"
              alt="Darlis sentada junto al sofá con una niña en brazos, trabajando en su tableta"
              loading="lazy"
              className="absolute inset-0 w-full h-full object-cover object-[45%_55%]"
            />
          </div>
          <div className="flex flex-col justify-center px-6 py-16 lg:py-24 lg:pr-16 lg:pl-[max(1.5rem,calc((100vw-1240px)/2+1.5rem))]">
            <h2 className="text-[2.2rem] md:text-[3.2rem] font-bold leading-[1.08] text-vino-oscuro">
              Ellas ya encontraron su punto de partida.
            </h2>
            <p className="mt-5 font-nota text-[2.3rem] md:text-[2.8rem] leading-[1.15] text-vino">
              Ahora quiero ayudarte a encontrar el tuyo.
            </p>
            <div className="mt-9 flex flex-col sm:flex-row sm:items-center gap-x-7 gap-y-5">
              <a href="#planes" className={`${BOTON} px-9 py-4 text-lg`}>Quiero unirme hoy</a>
              <p className="leading-tight">
                <span className="font-display cifra text-[1.8rem] font-bold">{PRECIO}</span>
                <span className="ml-2 text-marino/75">USD, un solo pago</span>
              </p>
            </div>
          </div>
        </section>

        {/* ── CONTACTO ── */}
        <section id="contacto" className="bg-marino text-white py-20 md:py-28">
          <div className="max-w-[1240px] mx-auto px-6 lg:grid lg:grid-cols-2 lg:gap-16">
            <div>
              <h2 className="text-[2.2rem] md:text-[3rem] font-bold leading-[1.08]">¿Tienes dudas antes de empezar?</h2>
              <p className="mt-5 text-lg text-white/80 leading-relaxed max-w-md">
                Estamos aquí para resolver cualquier pregunta sobre los cursos, el acceso o la comunidad. No seas tímida.
              </p>
              <ul className="mt-9 space-y-5">
                <li className="flex items-start gap-4">
                  <Mail className="text-rosa shrink-0 mt-0.5" size={24} aria-hidden="true" />
                  <div>
                    <p className="font-semibold">Escríbenos directamente</p>
                    <a href="mailto:soporte@arquitectadetupropioexito.com" className="text-white/80 hover:text-white break-all">soporte@arquitectadetupropioexito.com</a>
                  </div>
                </li>
                <li className="flex items-start gap-4">
                  <Instagram className="text-rosa shrink-0 mt-0.5" size={24} aria-hidden="true" />
                  <div>
                    <p className="font-semibold">Síguenos</p>
                    <p className="text-white/80">@momsdigitales</p>
                  </div>
                </li>
              </ul>
            </div>

            <form onSubmit={handleContactSubmit} className="mt-12 lg:mt-0 bg-white text-marino p-7 md:p-9 rounded-[1.75rem] space-y-5">
              <input type="checkbox" name="botcheck" className="hidden" style={{ display: "none" }} tabIndex={-1} />
              <div>
                <label htmlFor="contacto-nombre" className="block font-semibold mb-2">Tu nombre</label>
                <input
                  id="contacto-nombre" type="text" name="name" autoComplete="name" required
                  value={contactForm.name} onChange={handleContactChange} placeholder="María Pérez"
                  className="w-full px-4 py-3 bg-ivory border border-marino/15 rounded-xl focus:ring-2 focus:ring-vino outline-none transition placeholder:text-marino/50"
                />
              </div>
              <div>
                <label htmlFor="contacto-correo" className="block font-semibold mb-2">Correo electrónico</label>
                <input
                  id="contacto-correo" type="email" name="email" autoComplete="email" required
                  value={contactForm.email} onChange={handleContactChange} placeholder="hola@correo.com"
                  className="w-full px-4 py-3 bg-ivory border border-marino/15 rounded-xl focus:ring-2 focus:ring-vino outline-none transition placeholder:text-marino/50"
                />
              </div>
              <div>
                <label htmlFor="contacto-mensaje" className="block font-semibold mb-2">Mensaje</label>
                <textarea
                  id="contacto-mensaje" name="message" rows="4" required
                  value={contactForm.message} onChange={handleContactChange} placeholder="¿Cómo funcionan las mentorías?"
                  className="w-full px-4 py-3 bg-ivory border border-marino/15 rounded-xl focus:ring-2 focus:ring-vino outline-none transition resize-none placeholder:text-marino/50"
                />
              </div>
              <button type="submit" disabled={sendingContact} className={`${BOTON} w-full py-4 gap-2 disabled:opacity-60`}>
                {sendingContact ? <Loader2 className="animate-spin" /> : <>Enviar mensaje <Send size={18} aria-hidden="true" /></>}
              </button>
            </form>
          </div>
        </section>

        {/* ── PIE ── */}
        <footer className="bg-marino-profundo text-white/70 pt-12 pb-28 md:pb-12 text-center">
          <div className="max-w-4xl mx-auto px-6">
            <p className="font-display text-2xl font-bold text-white mb-6">MomsDigitales<span className="text-[#C98A97]">.</span></p>
            <div className="flex flex-wrap justify-center gap-x-8 gap-y-3 mb-8 text-sm font-medium">
              <Link to="/terminos" className="hover:text-white transition-colors">Términos del servicio</Link>
              <Link to="/privacidad" className="hover:text-white transition-colors">Privacidad</Link>
              <Link to="/soporte" className="hover:text-white transition-colors">Soporte</Link>
              <Link to="/agencia" className="hover:text-white transition-colors">Agencia BluePrint</Link>
            </div>
            <p className="text-sm">&copy; 2026 MomsDigitales. Todos los derechos reservados.</p>
          </div>
        </footer>

      </div>
    </>
  );
};

export default HomePage;
