import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import axios from "../../api/axios";
import { toast } from "react-hot-toast";
import { ArrowLeft, Search, Loader2, RefreshCw, Send, X, Mail } from "lucide-react";

// Recordatorio de segunda cuota: la admin elige alumnas y les manda el mismo
// correo. La fecha límite (un mes después del último pago) la calcula el
// servidor; aquí solo se muestra. Diseño: .progreso/recordatorio-cuota/DISENO.md

const MAX_PER_SEND = 50;
const TZ = "America/New_York";

const fmtUSD = (n) => {
    const v = Number(n || 0);
    const decimals = Number.isInteger(v) ? 0 : 2;
    return `$${v.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
};
const fmtDay = (d) => d
    ? new Date(d).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric", timeZone: TZ })
    : "—";
// Cómo pagó la alumna (lo calcula el servidor). 'cuota' no lleva etiqueta.
const KIND_LABELS = {
    completo: { label: "Pagó completo", warn: "pagó completo", cls: "bg-emerald-100 text-emerald-700" },
    suscripcion: { label: "Suscripción", warn: "tiene suscripción", cls: "bg-blue-100 text-blue-700" },
    varios: { label: "Varios pagos", warn: "ya pagó más de una vez", cls: "bg-amber-100 text-amber-700" }
};

const pickData = (item) => ({
    username: item.username,
    email: item.email,
    kind: item.kind,
    sentAt: item.reminder?.sentAt || null
});

const fmtShort = (d) => d
    ? new Date(d).toLocaleDateString("es-ES", { day: "numeric", month: "short", timeZone: TZ })
    : "";

const InstallmentReminderPage = () => {
    const [q, setQ] = useState("");
    const [onlyPending, setOnlyPending] = useState(true);
    const [page, setPage] = useState(1);
    const [data, setData] = useState({ items: [], total: 0, limit: 50 });
    const [loading, setLoading] = useState(true);
    // Map id → { username, email, kind, sentAt }, en el orden en que se eligieron.
    const [selected, setSelected] = useState(() => new Map());
    const [preview, setPreview] = useState(null);
    const [previewLoading, setPreviewLoading] = useState(false);
    const [sending, setSending] = useState(false);

    const fetchData = useCallback(async (searchText) => {
        setLoading(true);
        try {
            const params = new URLSearchParams({ page, onlyPending: onlyPending ? "1" : "0" });
            if (searchText) params.set("q", searchText);
            const { data } = await axios.get(`/admin/installment-reminders?${params.toString()}`);
            setData(data);
        } catch {
            toast.error("No se pudo cargar la lista de alumnas");
        } finally {
            setLoading(false);
        }
    }, [page, onlyPending]);

    useEffect(() => { fetchData(q); }, [fetchData]); // eslint-disable-line react-hooks/exhaustive-deps

    const firstSelectedId = selected.keys().next().value || null;
    const firstSelected = firstSelectedId ? selected.get(firstSelectedId) : null;

    useEffect(() => {
        if (!firstSelectedId) { setPreview(null); return; }
        let cancelled = false;
        setPreviewLoading(true);
        axios.get(`/admin/installment-reminders/${firstSelectedId}/preview`)
            .then(({ data }) => { if (!cancelled) setPreview(data); })
            .catch(() => { if (!cancelled) setPreview(null); })
            .finally(() => { if (!cancelled) setPreviewLoading(false); });
        return () => { cancelled = true; };
    }, [firstSelectedId]);

    const toggle = (item) => {
        setSelected((prev) => {
            const next = new Map(prev);
            if (next.has(item._id)) next.delete(item._id);
            else next.set(item._id, pickData(item));
            return next;
        });
    };

    const pageIds = useMemo(() => data.items.map((i) => i._id), [data.items]);
    const allOnPageSelected = pageIds.length > 0 && pageIds.every((id) => selected.has(id));

    const togglePage = () => {
        setSelected((prev) => {
            const next = new Map(prev);
            if (allOnPageSelected) pageIds.forEach((id) => next.delete(id));
            else data.items.forEach((i) => next.set(i._id, pickData(i)));
            return next;
        });
    };

    const handleSearch = (e) => {
        e.preventDefault();
        if (page === 1) fetchData(q);
        else setPage(1);
    };

    const handleSend = async () => {
        const count = selected.size;
        if (!count || count > MAX_PER_SEND) return;
        const values = [...selected.values()];
        const notesOf = (s) => [
            KIND_LABELS[s.kind]?.warn,
            s.sentAt ? `ya recibió uno el ${fmtShort(s.sentAt)}` : null
        ].filter(Boolean);
        const names = values.map((s) => {
            const notes = notesOf(s);
            return `• ${s.username} (${s.email})${notes.length ? ` — ${notes.join(", ")}` : ""}`;
        });
        const doubtful = values.filter((s) => KIND_LABELS[s.kind]).length;
        const warning = doubtful
            ? `\n\nOjo: ${doubtful} de ellas no parece${doubtful === 1 ? "" : "n"} deber una segunda cuota.`
            : "";
        const shown = names.slice(0, 10).join("\n") + (names.length > 10 ? `\n…y ${names.length - 10} más` : "");
        const ok = window.confirm(
            `¿Enviar el recordatorio de segunda cuota a ${count} ${count === 1 ? "alumna" : "alumnas"}?${warning}\n\n${shown}`
        );
        if (!ok) return;

        setSending(true);
        try {
            const { data: result } = await axios.post("/admin/installment-reminders/send", {
                userIds: [...selected.keys()]
            });
            const { sent = [], failed = [], skipped = [] } = result;
            if (sent.length) toast.success(`Recordatorio enviado a ${sent.length} ${sent.length === 1 ? "alumna" : "alumnas"}`);
            if (failed.length) {
                toast.error(
                    `No se pudo enviar a ${failed.length}: ${failed.map((f) => `${f.email} (${f.reason})`).join(", ")}`,
                    { duration: 9000 }
                );
            }
            if (skipped.length) {
                const reasons = [...new Set(skipped.map((s) => s.reason))].join("; ");
                toast(`${skipped.length} sin enviar: ${reasons}`, { icon: "ℹ️", duration: 9000 });
            }
            // Las enviadas salen de la selección; las fallidas quedan para reintentar.
            setSelected((prev) => {
                const next = new Map(prev);
                [...sent, ...skipped].forEach((s) => next.delete(String(s._id)));
                return next;
            });
            fetchData(q);
        } catch (e) {
            if (e.response) {
                toast.error(e.response.data?.message || "No se pudieron enviar los recordatorios", { duration: 9000 });
            } else {
                // Se cortó la conexión: el servidor pudo seguir enviando.
                toast.error(
                    "Se perdió la conexión durante el envío. Puede que algunos correos sí hayan salido: revisa la columna Recordatorio antes de volver a enviar.",
                    { duration: 12000 }
                );
            }
            fetchData(q);
        } finally {
            setSending(false);
        }
    };

    const totalPages = Math.max(1, Math.ceil((data.total || 0) / (data.limit || 50)));
    const tooMany = selected.size > MAX_PER_SEND;

    return (
        <div className="max-w-7xl mx-auto p-4 md:p-6">
            <div className="flex items-center gap-3 mb-6">
                <Link to="/admin" aria-label="Volver al panel" className="text-gray-500 hover:text-[#1B3854] p-2 rounded-lg hover:bg-gray-100">
                    <ArrowLeft size={20} />
                </Link>
                <div className="flex-1">
                    <h1 className="text-2xl md:text-3xl font-bold text-[#1B3854]">Recordatorio de segunda cuota</h1>
                    <p className="text-gray-500 text-sm">
                        Elige a quién le llega el correo. La fecha límite es un mes después de su último pago.
                    </p>
                </div>
                <button onClick={() => fetchData(q)} aria-label="Recargar" className="p-2 rounded-lg border border-gray-200 hover:bg-gray-50">
                    <RefreshCw size={18} />
                </button>
            </div>

            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px] items-start">
                {/* Lista */}
                <section>
                    <form onSubmit={handleSearch} className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 mb-4 flex flex-wrap gap-3 items-end">
                        <div className="flex-1 min-w-[220px]">
                            <label htmlFor="cuota-buscar" className="block text-xs font-bold text-gray-600 mb-1">Buscar alumna</label>
                            <div className="relative">
                                <Search size={14} className="absolute left-3 top-3 text-gray-400" />
                                <input id="cuota-buscar" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre o correo"
                                    className="w-full pl-8 pr-3 py-2 border border-gray-200 rounded-lg text-sm" />
                            </div>
                        </div>
                        <button type="submit" className="px-4 py-2 bg-[#905361] text-white rounded-lg text-sm font-bold hover:bg-[#5E2B35]">Buscar</button>
                        <label className="flex items-center gap-2 text-sm text-gray-700 py-2 cursor-pointer select-none">
                            <input type="checkbox" checked={onlyPending}
                                onChange={(e) => { setOnlyPending(e.target.checked); setPage(1); }}
                                className="w-4 h-4 accent-[#905361]" />
                            Solo las que deben la segunda cuota
                        </label>
                    </form>

                    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                        {loading ? (
                            <div className="p-10 flex justify-center text-gray-400"><Loader2 className="animate-spin" /></div>
                        ) : data.items.length === 0 ? (
                            <div className="p-10 text-center text-gray-500 text-sm">
                                {onlyPending
                                    ? "No hay alumnas con una sola cuota pagada que coincidan. Prueba quitando «Solo las que deben la segunda cuota»."
                                    : "No hay alumnas con pagos registrados que coincidan con la búsqueda."}
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead className="bg-gray-50 text-left text-xs text-gray-500">
                                        <tr>
                                            <th className="p-3 w-10">
                                                <input type="checkbox" checked={allOnPageSelected} onChange={togglePage}
                                                    aria-label="Elegir todas las de esta página" className="w-4 h-4 accent-[#905361]" />
                                            </th>
                                            <th className="p-3 font-bold">Alumna</th>
                                            <th className="p-3 font-bold">Último pago</th>
                                            <th className="p-3 font-bold">Tiene hasta</th>
                                            <th className="p-3 font-bold">Recordatorio</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {data.items.map((item) => {
                                            const checked = selected.has(item._id);
                                            return (
                                                <tr key={item._id}
                                                    onClick={() => toggle(item)}
                                                    className={`border-t border-gray-100 cursor-pointer ${checked ? "bg-[#FDF3F4]" : "hover:bg-gray-50"}`}>
                                                    <td className="p-3" onClick={(e) => e.stopPropagation()}>
                                                        <input type="checkbox" checked={checked} onChange={() => toggle(item)}
                                                            aria-label={`Elegir a ${item.username}`} className="w-4 h-4 accent-[#905361]" />
                                                    </td>
                                                    <td className="p-3">
                                                        <p className="font-bold text-[#1B3854]">
                                                            {item.username}
                                                            {KIND_LABELS[item.kind] && (
                                                                <span className={`ml-2 px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${KIND_LABELS[item.kind].cls}`}>
                                                                    {KIND_LABELS[item.kind].label}
                                                                </span>
                                                            )}
                                                        </p>
                                                        <p className="text-xs text-gray-500">{item.email}</p>
                                                    </td>
                                                    <td className="p-3 whitespace-nowrap">
                                                        <p className="whitespace-nowrap">{fmtDay(item.lastPayment?.paidAt)}</p>
                                                        <p className="text-xs text-gray-500">
                                                            {fmtUSD(item.lastPayment?.amountUSD)}
                                                            {item.paymentsCount > 1 ? ` · ${item.paymentsCount} pagos` : ""}
                                                        </p>
                                                    </td>
                                                    <td className="p-3 whitespace-nowrap">
                                                        <span className="font-bold text-[#1B3854]">{item.dueLabel}</span>
                                                        {item.isOverdue && (
                                                            <span className="ml-2 px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-100 text-red-700">Vencida</span>
                                                        )}
                                                    </td>
                                                    <td className="p-3 text-xs text-gray-600 whitespace-nowrap">
                                                        {item.reminder?.sentAt
                                                            ? <>Enviado el {fmtShort(item.reminder.sentAt)}{item.reminder.count > 1 ? ` (${item.reminder.count} veces)` : ""}</>
                                                            : <span className="text-gray-400">Sin enviar</span>}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>

                    {totalPages > 1 && (
                        <div className="flex items-center justify-between mt-3 text-sm text-gray-600">
                            <span>{data.total} alumnas</span>
                            <div className="flex gap-2">
                                <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)}
                                    className="px-3 py-1.5 border border-gray-200 rounded-lg disabled:opacity-40">Anterior</button>
                                <span className="px-2 py-1.5">Página {page} de {totalPages}</span>
                                <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}
                                    className="px-3 py-1.5 border border-gray-200 rounded-lg disabled:opacity-40">Siguiente</button>
                            </div>
                        </div>
                    )}
                </section>

                {/* Envío y vista previa */}
                <aside className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 xl:sticky xl:top-4">
                    <h2 className="font-bold text-[#1B3854] flex items-center gap-2 mb-3">
                        <Mail size={18} className="text-[#905361]" />
                        {selected.size === 0
                            ? "Ninguna alumna elegida"
                            : `${selected.size} ${selected.size === 1 ? "alumna elegida" : "alumnas elegidas"}`}
                    </h2>

                    {selected.size > 0 && (
                        <ul className="flex flex-wrap gap-1.5 mb-3 max-h-28 overflow-y-auto">
                            {[...selected.entries()].map(([id, s]) => (
                                <li key={id} className="flex items-center gap-1 bg-[#FDF3F4] text-[#5E2B35] text-xs rounded-full pl-2.5 pr-1 py-1">
                                    {s.username}
                                    <button type="button" aria-label={`Quitar a ${s.username}`}
                                        onClick={() => setSelected((prev) => { const n = new Map(prev); n.delete(id); return n; })}
                                        className="p-0.5 rounded-full hover:bg-[#905361]/15">
                                        <X size={12} />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}

                    <button type="button" onClick={handleSend}
                        disabled={selected.size === 0 || tooMany || sending}
                        className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-[#905361] text-white rounded-xl font-bold hover:bg-[#5E2B35] disabled:opacity-40 disabled:cursor-not-allowed">
                        {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                        {sending
                            ? "Enviando…"
                            : selected.size === 0
                                ? "Enviar recordatorio"
                                : `Enviar recordatorio a ${selected.size} ${selected.size === 1 ? "alumna" : "alumnas"}`}
                    </button>
                    {tooMany && (
                        <p className="text-xs text-red-600 mt-2">Puedes enviar a {MAX_PER_SEND} alumnas como máximo por vez.</p>
                    )}

                    <div className="mt-4">
                        <p className="text-xs font-bold text-gray-600 mb-1">
                            Vista previa{firstSelected ? ` · así le llega a ${firstSelected.username}` : ""}
                        </p>
                        {preview?.subject && (
                            <p className="text-xs text-gray-500 mb-2">Asunto: {preview.subject}</p>
                        )}
                        <div className="rounded-xl border border-gray-100 overflow-hidden bg-[#F7F2EF]">
                            {previewLoading ? (
                                <div className="h-[520px] flex items-center justify-center text-gray-400"><Loader2 className="animate-spin" /></div>
                            ) : preview?.html ? (
                                <iframe title="Vista previa del correo" srcDoc={preview.html} sandbox="" className="w-full h-[520px] bg-white" />
                            ) : (
                                <div className="h-40 flex items-center justify-center text-center text-sm text-gray-500 px-6">
                                    Elige una alumna de la lista para ver el correo que le llegará.
                                </div>
                            )}
                        </div>
                    </div>
                </aside>
            </div>
        </div>
    );
};

export default InstallmentReminderPage;
