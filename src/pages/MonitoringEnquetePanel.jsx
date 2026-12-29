import { useEffect, useMemo, useState } from "react";
import {
    BarChart3,
    ClipboardCheck,
    Eye,
    MessageSquareText,
    Search,
    ShieldAlert,
    UserCheck,
    Users,
    X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { TablePagination, usePagination } from "@/components/ui/table-pagination";
import { supabase } from "@/lib/supabase";
import { ALL_QUESTIONS, ENQUETE_SECTIONS } from "@/lib/enqueteQuestions";

const fmtNum = (n) => new Intl.NumberFormat("fr-FR").format(Number(n) || 0);
const pct = (part, total) => (total > 0 ? Math.round((Number(part) / Number(total)) * 100) : 0);
const fmtPct = (part, total) => (total > 0 ? `${((Number(part) / Number(total)) * 100).toFixed(1).replace(".", ",")} %` : "—");

function formatDateTime(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    return `${d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" })} à ${d.toLocaleTimeString("fr-FR", {
        hour: "2-digit",
        minute: "2-digit",
    })}`;
}

function formatAnswerValue(question, answers) {
    const val = answers?.[question.key];
    const otherVal = answers?.[`${question.key}_autre`];
    if (Array.isArray(val)) {
        if (val.length === 0) return "—";
        const base = val.join(", ");
        return otherVal ? `${base} (${otherVal})` : base;
    }
    if (!val || !String(val).trim()) return "—";
    return otherVal ? `${val} (${otherVal})` : String(val);
}

function EnqueteDetailModal({ item, onClose }) {
    useEffect(() => {
        if (!item) return;
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        const onKey = (e) => {
            if (e.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => {
            document.body.style.overflow = prevOverflow;
            window.removeEventListener("keydown", onKey);
        };
    }, [item, onClose]);

    if (!item) return null;

    const answers = item.reponses || {};

    return (
        <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 overscroll-none"
            onClick={onClose}
        >
            <div
                className="w-full sm:max-w-2xl max-h-[85dvh] sm:max-h-[88dvh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark shadow-2xl overflow-hidden"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="shrink-0 px-5 py-4 border-b border-border-light dark:border-border-dark flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <h2 className="text-lg font-bold text-text-main dark:text-white truncate">
                            {item.nom || ""} {item.prenom || ""}
                        </h2>
                        <p className="text-xs text-text-secondary mt-0.5">
                            {item.reference_id || "—"}
                            {item.age ? ` · ${item.age} ans` : ""}
                            {item.tranche_age ? ` · ${item.tranche_age}` : ""}
                            {" · "}Saisi par <strong>{item.saisi_par}</strong> le {formatDateTime(item.created_at)}
                        </p>
                    </div>
                    <Button variant="ghost" size="icon" onClick={onClose} aria-label="Fermer">
                        <X className="h-5 w-5" />
                    </Button>
                </div>

                <div className="flex-1 min-h-0 p-5 overflow-y-auto overscroll-contain space-y-5">
                    {ENQUETE_SECTIONS.map((sec) => (
                        <div key={sec.id} className="space-y-2.5">
                            <h3 className="text-sm font-bold text-emerald-700 dark:text-emerald-400 border-b border-border-light dark:border-border-dark pb-1">
                                {sec.title}
                            </h3>
                            <dl className="space-y-2 text-sm">
                                {sec.questions.map((q) => (
                                    <div key={q.key} className="rounded-lg bg-gray-50 dark:bg-white/5 px-3 py-2">
                                        <dt className="text-xs text-text-secondary">
                                            <strong>{q.number}.</strong> {q.label}
                                        </dt>
                                        <dd className="font-medium text-text-main dark:text-white mt-0.5 whitespace-pre-wrap">
                                            {formatAnswerValue(q, answers)}
                                        </dd>
                                    </div>
                                ))}
                            </dl>
                        </div>
                    ))}
                </div>

                <div className="shrink-0 p-4 border-t border-border-light dark:border-border-dark flex justify-end pb-[calc(1rem+env(safe-area-inset-bottom))]">
                    <Button variant="outline" className="w-full sm:w-auto" onClick={onClose}>
                        Fermer
                    </Button>
                </div>
            </div>
        </div>
    );
}

const CHOICE_QUESTIONS = ALL_QUESTIONS.filter((q) => q.type !== "text");
const RECENT_Q15_VALUES = new Set([
    "Une fois",
    "2 à 3 fois",
    "Environ une fois par semaine",
    "Plusieurs fois par semaine",
    "Tous les jours ou presque",
]);
const VALID_Q15_VALUES = new Set(["Aucune fois", ...RECENT_Q15_VALUES]);

export function MonitoringEnquetePanel({ refreshKey }) {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [subTab, setSubTab] = useState("avis"); // avis | stats
    const [search, setSearch] = useState("");
    const [agentFilter, setAgentFilter] = useState("all");
    const [quickFilter, setQuickFilter] = useState("all"); // all | with_q24 | alert
    const [selectedQuestionKey, setSelectedQuestionKey] = useState("q6");
    const [detailItem, setDetailItem] = useState(null);

    useEffect(() => {
        let active = true;
        (async () => {
            try {
                const { data: res, error: rpcError } = await supabase.rpc("monitoring_enquete_details");
                if (!active) return;
                if (rpcError) {
                    setError(rpcError.message || "Impossible de charger les données de l'enquête.");
                } else {
                    setError("");
                    setData(res);
                }
            } catch (err) {
                if (active) setError(err?.message || "Erreur réseau.");
            } finally {
                if (active) setLoading(false);
            }
        })();
        return () => {
            active = false;
        };
    }, [refreshKey]);

    const items = useMemo(() => (Array.isArray(data?.items) ? data.items : []), [data]);
    const agents = useMemo(() => (Array.isArray(data?.par_enqueteur) ? data.par_enqueteur : []), [data]);

    const analytics = useMemo(() => {
        let q12Pos = 0, q12Val = 0;
        let q15Rec = 0, q15Val = 0;
        let q89Pos = 0, q89Val = 0;
        let q10Pos = 0, q10Val = 0;
        let q16Pos = 0, q16Val = 0;
        let q23Oui = 0, q23Val = 0;
        let q24Count = 0;
        const bySexe = new Map();
        const byAge = new Map();

        for (const it of items) {
            const r = it.reponses || {};
            if (r.q12 === "Oui") q12Pos++;
            if (r.q12 === "Oui" || r.q12 === "Non") q12Val++;
            if (RECENT_Q15_VALUES.has(r.q15)) q15Rec++;
            if (VALID_Q15_VALUES.has(r.q15)) q15Val++;
            if (r.q8 === "Oui" || r.q9 === "Oui") q89Pos++;
            if (["Oui", "Non"].includes(r.q8) || ["Oui", "Non"].includes(r.q9)) q89Val++;
            if (r.q10 === "Oui") q10Pos++;
            if (r.q10 === "Oui" || r.q10 === "Non") q10Val++;
            if (r.q16 === "Oui") q16Pos++;
            if (r.q16 === "Oui" || r.q16 === "Non") q16Val++;
            if (r.q23 === "Oui") q23Oui++;
            if (r.q23) q23Val++;
            if (String(r.q24 || "").trim()) q24Count++;

            const sx = it.sexe_declare || r.q1 || "Non précisé";
            bySexe.set(sx, (bySexe.get(sx) || 0) + 1);
            const ag = it.tranche_age || r.q2 || "Non précisé";
            byAge.set(ag, (byAge.get(ag) || 0) + 1);
        }

        return {
            q12Pos, q12Val,
            q15Rec, q15Val,
            q89Pos, q89Val,
            q10Pos, q10Val,
            q16Pos, q16Val,
            q23Oui, q23Val,
            q24Count,
            bySexe: Array.from(bySexe.entries()).sort((a, b) => b[1] - a[1]),
            byAge: Array.from(byAge.entries()).sort((a, b) => b[1] - a[1]),
        };
    }, [items]);

    const questionBreakdown = useMemo(() => {
        const q = CHOICE_QUESTIONS.find((item) => item.key === selectedQuestionKey) || CHOICE_QUESTIONS[0];
        if (!q) return { question: null, rows: [], total: 0 };
        const counts = new Map(q.options.map((opt) => [opt, 0]));
        let total = 0;
        for (const it of items) {
            const val = it.reponses?.[q.key];
            if (q.type === "multi") {
                if (Array.isArray(val) && val.length > 0) {
                    total++;
                    for (const opt of val) {
                        counts.set(opt, (counts.get(opt) || 0) + 1);
                    }
                }
            } else if (val) {
                total++;
                counts.set(val, (counts.get(val) || 0) + 1);
            }
        }
        const rows = Array.from(counts.entries())
            .map(([label, count]) => ({ label, count }))
            .sort((a, b) => b.count - a.count);
        return { question: q, rows, total };
    }, [items, selectedQuestionKey]);

    const filteredItems = useMemo(() => {
        const q = search.trim().toLowerCase();
        return items.filter((it) => {
            if (agentFilter !== "all" && it.saisi_par !== agentFilter) return false;
            const r = it.reponses || {};
            if (quickFilter === "with_q24" && !String(r.q24 || "").trim()) return false;
            if (quickFilter === "alert" && r.q12 !== "Oui" && r.q16 !== "Oui" && !RECENT_Q15_VALUES.has(r.q15)) return false;
            if (q) {
                const hay = `${it.nom || ""} ${it.prenom || ""} ${it.reference_id || ""} ${it.saisi_par || ""} ${r.q24 || ""}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [items, agentFilter, quickFilter, search]);

    const pagination = usePagination(filteredItems, 15);

    if (loading && !data) {
        return (
            <Card className="p-6 text-center">
                <p className="report-muted">Chargement des statistiques et avis de l&apos;enquête…</p>
            </Card>
        );
    }

    if (error && !data) {
        return (
            <Card className="p-5">
                <p role="alert">{error}</p>
            </Card>
        );
    }

    const eligibles = data?.eligibles || 0;
    const totalRepondants = data?.total_repondants || 0;

    return (
        <div className="space-y-4">
            {/* 4 KPI principaux */}
            <div className="reunion-kpis">
                <Card className="reunion-kpi">
                    <div className="reunion-kpi-top">
                        <small>Questionnaires saisis</small>
                        <ClipboardCheck size={16} className="reunion-icon" />
                    </div>
                    <strong>{fmtNum(totalRepondants)} <span className="reunion-unit">/ {fmtNum(eligibles)}</span></strong>
                    <div className="reunion-kpi-sub">
                        <span className="reunion-pill">{pct(totalRepondants, eligibles)}% couverture</span>
                        <span className="report-muted">10 ans et +</span>
                    </div>
                </Card>

                <Card className="reunion-kpi">
                    <div className="reunion-kpi-top">
                        <small>Expérimentation (Q12)</small>
                        <ShieldAlert size={16} className="reunion-icon" />
                    </div>
                    <strong>{fmtPct(analytics.q12Pos, analytics.q12Val)}</strong>
                    <div className="reunion-kpi-sub">
                        <span className="reunion-pill">{fmtNum(analytics.q12Pos)} / {fmtNum(analytics.q12Val)}</span>
                        <span className="report-muted">usage 30j : {fmtPct(analytics.q15Rec, analytics.q15Val)}</span>
                    </div>
                </Card>

                <Card className="reunion-kpi">
                    <div className="reunion-kpi-top">
                        <small>Avis libres (Q24)</small>
                        <MessageSquareText size={16} className="reunion-icon" />
                    </div>
                    <strong>{fmtNum(analytics.q24Count)}</strong>
                    <div className="reunion-kpi-sub">
                        <span className="reunion-pill">{pct(analytics.q24Count, totalRepondants)}% avec avis</span>
                        <span className="report-muted">propositions</span>
                    </div>
                </Card>

                <Card className="reunion-kpi">
                    <div className="reunion-kpi-top">
                        <small>Enquêteurs actifs</small>
                        <UserCheck size={16} className="reunion-icon" />
                    </div>
                    <strong>{fmtNum(agents.length)}</strong>
                    <div className="reunion-kpi-sub">
                        <span className="reunion-pill">Sensibilisation : {fmtPct(analytics.q23Oui, analytics.q23Val)}</span>
                    </div>
                </Card>
            </div>

            {/* Sous-navigation simple Avis / Statistiques */}
            <div className="report-filters flex-wrap" role="tablist" aria-label="Sous-vues de l'enquête">
                <button
                    type="button"
                    aria-pressed={subTab === "avis"}
                    onClick={() => setSubTab("avis")}
                >
                    <MessageSquareText size={15} />
                    Avis &amp; Réponses ({fmtNum(totalRepondants)})
                </button>
                <button
                    type="button"
                    aria-pressed={subTab === "stats"}
                    onClick={() => setSubTab("stats")}
                >
                    <BarChart3 size={15} />
                    Statistiques &amp; Analyse
                </button>
            </div>

            {subTab === "stats" ? (
                <div className="space-y-4">
                    <div className="reunion-grid">
                        {/* Indicateurs clés */}
                        <Card className="p-4 sm:p-5 space-y-3">
                            <h2><ShieldAlert size={18} />Indicateurs clés de prévention</h2>
                            {[
                                ["Exposition milieu scolaire (Q8 / Q9)", analytics.q89Pos, analytics.q89Val],
                                ["Propositions de substances reçues (Q10)", analytics.q10Pos, analytics.q10Val],
                                ["Expérimentation déclarée (Q12)", analytics.q12Pos, analytics.q12Val],
                                ["Usage récent 30 jours (Q15)", analytics.q15Rec, analytics.q15Val],
                                ["Consommation d'alcool (Q16)", analytics.q16Pos, analytics.q16Val],
                                ["Intérêt pour sensibilisation (Q23 = Oui)", analytics.q23Oui, analytics.q23Val],
                            ].map(([label, pos, val]) => (
                                <div key={label}>
                                    <span className="report-between text-sm">
                                        <span>{label}</span>
                                        <strong>{fmtPct(pos, val)} <span className="report-muted">({pos}/{val})</span></strong>
                                    </span>
                                    <progress value={pos} max={Math.max(1, val)} aria-label={label} />
                                </div>
                            ))}
                        </Card>

                        {/* Démographie & Enquêteurs */}
                        <Card className="p-4 sm:p-5 space-y-4">
                            <h2><Users size={18} />Profil des répondants &amp; Enquêteurs</h2>
                            <div className="reunion-kv-list">
                                {analytics.bySexe.map(([label, count]) => (
                                    <div key={`sx-${label}`}>
                                        <span>Sexe : {label}</span>
                                        <strong>{fmtNum(count)} ({pct(count, totalRepondants)}%)</strong>
                                    </div>
                                ))}
                                {analytics.byAge.map(([label, count]) => (
                                    <div key={`ag-${label}`}>
                                        <span>Âge : {label}</span>
                                        <strong>{fmtNum(count)} ({pct(count, totalRepondants)}%)</strong>
                                    </div>
                                ))}
                            </div>
                            {agents.length > 0 && (
                                <div className="space-y-1.5 pt-1">
                                    <small className="font-semibold uppercase tracking-wide">Saisies par enquêteur</small>
                                    <div className="reunion-chips">
                                        {agents.map((ag) => (
                                            <span key={ag.nom} className="reunion-chip">
                                                {ag.nom} <strong>{fmtNum(ag.total)}</strong>
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </Card>
                    </div>

                    {/* Analyse interactive question par question */}
                    <Card className="p-4 sm:p-5 space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <h2><BarChart3 size={18} />Analyse par question</h2>
                            <Select
                                aria-label="Choisir une question à analyser"
                                value={selectedQuestionKey}
                                onChange={(e) => setSelectedQuestionKey(e.target.value)}
                                className="sm:max-w-md"
                            >
                                {CHOICE_QUESTIONS.map((q) => (
                                    <option key={q.key} value={q.key}>
                                        Q{q.number}. {q.label}
                                    </option>
                                ))}
                            </Select>
                        </div>
                        {questionBreakdown.question && (
                            <div className="space-y-2.5">
                                <p className="report-muted text-sm">
                                    {questionBreakdown.total} répondant{questionBreakdown.total > 1 ? "s" : ""} sur cette question
                                    {questionBreakdown.question.type === "multi" ? " (choix multiples possibles)" : ""}
                                </p>
                                {questionBreakdown.rows.map((row) => (
                                    <div key={row.label}>
                                        <span className="report-between text-sm">
                                            <span>{row.label}</span>
                                            <strong>{fmtNum(row.count)} ({pct(row.count, questionBreakdown.total)}%)</strong>
                                        </span>
                                        <progress value={row.count} max={Math.max(1, questionBreakdown.total)} aria-label={row.label} />
                                    </div>
                                ))}
                            </div>
                        )}
                    </Card>
                </div>
            ) : (
                <div className="space-y-4">
                    {/* Filtres des avis & réponses */}
                    <Card className="p-4 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            <div className="relative">
                                <Search className="h-4 w-4 text-text-secondary absolute left-3 top-1/2 -translate-y-1/2" />
                                <Input
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Nom, code SEFI, enquêteur ou mot-clé…"
                                    className="pl-9"
                                />
                            </div>
                            <Select value={agentFilter} onChange={(e) => setAgentFilter(e.target.value)}>
                                <option value="all">Tous les enquêteurs ({agents.length})</option>
                                {agents.map((ag) => (
                                    <option key={ag.nom} value={ag.nom}>
                                        {ag.nom} ({ag.total})
                                    </option>
                                ))}
                            </Select>
                            <Select value={quickFilter} onChange={(e) => setQuickFilter(e.target.value)}>
                                <option value="all">Toutes les réponses ({totalRepondants})</option>
                                <option value="with_q24">Avec avis libre Q24 ({analytics.q24Count})</option>
                                <option value="alert">Signal positif Q12 / Q15 / Q16</option>
                            </Select>
                        </div>
                        <p className="report-muted text-xs">
                            {fmtNum(filteredItems.length)} questionnaire{filteredItems.length > 1 ? "s" : ""} affiché{filteredItems.length > 1 ? "s" : ""}
                        </p>
                    </Card>

                    {/* Liste des participants & leurs avis */}
                    {filteredItems.length === 0 ? (
                        <Card className="p-6 text-center">
                            <p className="report-muted">Aucun questionnaire ne correspond à ces critères.</p>
                        </Card>
                    ) : (
                        <div className="space-y-3">
                            {pagination.pageItems.map((it) => {
                                const r = it.reponses || {};
                                const avisLibre = String(r.q24 || "").trim();
                                return (
                                    <Card key={it.id} className="p-4 sm:p-5 space-y-3">
                                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                                            <div className="min-w-0 space-y-1">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <strong className="text-base text-text-main dark:text-white">
                                                        {it.nom || ""} {it.prenom || ""}
                                                    </strong>
                                                    {it.reference_id && (
                                                        <span className="reunion-pill font-mono">{it.reference_id}</span>
                                                    )}
                                                </div>
                                                <p className="report-muted text-xs">
                                                    {it.age ? `${it.age} ans` : it.tranche_age || "Âge N/R"}
                                                    {it.sexe_declare ? ` · ${it.sexe_declare}` : ""}
                                                    {it.classe ? ` · ${it.classe === "Autre" && it.classe_autre ? it.classe_autre : it.classe}` : ""}
                                                    {" · "}Saisi par <strong>{it.saisi_par}</strong> le {formatDateTime(it.created_at)}
                                                </p>
                                            </div>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                className="gap-1.5 shrink-0 w-full sm:w-auto"
                                                onClick={() => setDetailItem(it)}
                                            >
                                                <Eye size={15} />
                                                Voir les 24 réponses
                                            </Button>
                                        </div>

                                        {/* Badges synthétiques */}
                                        <div className="reunion-chips">
                                            <span className="reunion-chip">
                                                Expérimentation (Q12) : <strong>{r.q12 || "—"}</strong>
                                            </span>
                                            <span className="reunion-chip">
                                                Alcool (Q16) : <strong>{r.q16 || "—"}</strong>
                                            </span>
                                            <span className="reunion-chip">
                                                Exposition (Q8/Q9) : <strong>{r.q8 === "Oui" || r.q9 === "Oui" ? "Oui" : (r.q8 || r.q9 || "—")}</strong>
                                            </span>
                                            <span className="reunion-chip">
                                                Sensibilisation (Q23) : <strong>{r.q23 || "—"}</strong>
                                            </span>
                                        </div>

                                        {/* Avis libre Q24 mis en avant */}
                                        {avisLibre ? (
                                            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">
                                                <small className="font-semibold text-emerald-700 dark:text-emerald-400 mb-1">
                                                    Avis / Proposition d&apos;action (Q24)
                                                </small>
                                                <p className="whitespace-pre-wrap text-text-main dark:text-white leading-relaxed">
                                                    {avisLibre}
                                                </p>
                                            </div>
                                        ) : (
                                            <p className="report-muted text-xs italic">
                                                Pas de commentaire libre (Q24) saisi — cliquez sur « Voir les 24 réponses » pour tout consulter.
                                            </p>
                                        )}
                                    </Card>
                                );
                            })}

                            {pagination.totalPages > 1 && (
                                <Card className="overflow-hidden">
                                    <TablePagination
                                        page={pagination.page}
                                        totalPages={pagination.totalPages}
                                        totalItems={pagination.totalItems}
                                        startIndex={pagination.startIndex}
                                        endIndex={pagination.endIndex}
                                        onPageChange={pagination.setPage}
                                    />
                                </Card>
                            )}
                        </div>
                    )}
                </div>
            )}

            <EnqueteDetailModal item={detailItem} onClose={() => setDetailItem(null)} />
        </div>
    );
}
