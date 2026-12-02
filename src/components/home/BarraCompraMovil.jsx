import { useEffect, useState } from "react";

// Barra de compra fija, solo en celular. Aparece al pasar la portada y se esconde
// mientras se ven los precios o el formulario, para no taparlos.
const BarraCompraMovil = ({ precio }) => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const enVista = new Set();
    const obs = new IntersectionObserver((entradas) => {
      entradas.forEach((e) => (e.isIntersecting ? enVista.add(e.target) : enVista.delete(e.target)));
      setVisible(enVista.size === 0);
    });
    ["portada", "planes", "contacto"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) obs.observe(el);
    });
    return () => obs.disconnect();
  }, []);

  return (
    <div
      inert={!visible}
      className={`md:hidden fixed inset-x-0 bottom-0 z-40 bg-white border-t border-marino/10 px-4 pt-3 flex items-center justify-between gap-4 transition-transform duration-300 ${visible ? "translate-y-0" : "translate-y-full"}`}
      style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}
    >
      <p className="leading-tight">
        <span className="block font-display cifra text-xl font-bold text-marino">{precio} USD</span>
        <span className="block text-xs text-marino/60">un solo pago</span>
      </p>
      <a href="#planes" className="px-6 py-3 rounded-full bg-vino text-white font-semibold active:scale-[0.98] transition-transform">
        Quiero unirme
      </a>
    </div>
  );
};

export default BarraCompraMovil;
