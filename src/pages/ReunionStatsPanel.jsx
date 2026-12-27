import { useEffect, useState } from "react";
import {
    Activity,
    AlertCircle,
    ArrowDownRight,
    ArrowUpRight,
    BookOpen,
    Building2,
    Check,
    ClipboardCheck,
    Copy,
    DoorOpen,
    HeartPulse,
    Minus,
    Sparkles,
    Users,
    Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { supabase } from "@/lib/supabase";

const REF_VEILLE_DATE = "2026-12-24";
const REF_VEILLE_VISITES = 52;
const REF_VEILLE_MALADES = 5;

const fmtNum = (n) => new Intl.NumberFormat("fr-FR").format(Number(n) || 0);
const fmtFcfa = (n) => `${fmtNum(n)} F`;
const pct = (part, total) => (total > 0 ? Math.round((Number(part) / Number(total)) * 100) : 0);

function fmtDateShort(iso) {
    if (!iso) return "—";
    const [y, m, d] = String(iso).split("-");
    if (!y || !m || !d) return iso;
    return `${d}/${m}/${y}`;
}

function DeltaBadge({ today, yesterday, isMoney = false, neutral = false }) {
    if (today === null || today === undefined || yesterday === null || yesterday === undefined) {
        return <span className="reunion-delta neutral"><Minus size={13} />—</span>;
    }
    const diff = Number(today) - Number(yesterday);
    if (diff === 0) {
        return <span className="reunion-delta neutral"><Minus size={13} />Stable</span>;
    }
    const positive = diff > 0;
    const tone = neutral ? "neutral" : positive ? "up" : "down";
    const formatted = isMoney ? fmtFcfa(Math.abs(diff)) : fmtNum(Math.abs(diff));
    return (
        <span className={`reunion-delta ${tone}`}>
            {positive ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
            {positive ? "+" : "-"}{formatted}
        </span>
    );
}

function buildMeetingSummaryText(stats, santeRecu) {
    const ins = stats.inscriptions || {};
    const fin = stats.finance || {};
    const vis = stats.visiteurs || {};
    const mem = stats.membres || {};
    const sci = stats.scientifique || {};
    const enq = stats.enquete || {};
    const rap = stats.rapports || {};

    const isRefVeille = stats.veille === REF_VEILLE_DATE;
    const visVeille = vis.v_total > 0 ? vis.v_total : (isRefVeille ? REF_VEILLE_VISITES : 0);
    const tauxRecouvrement = pct(fin.total_recu, ins.total_attendu);

    const lines = [
        `SYNTHÈSE RÉUNION SEFIMAP — ${fmtDateShort(stats.jour)} (vs ${fmtDateShort(stats.veille)})`,
        ``,
        `1. INSCRIPTIONS`,
        `- Total confirmé : ${fmtNum(ins.total)} séminaristes (${fmtNum(ins.valides)} validés, ${fmtNum(ins.en_attente)} en attente Secrétariat${ins.en_attente_finance > 0 ? ` · +${fmtNum(ins.en_attente_finance)} en attente Finance` : ""})`,
        `- Aujourd'hui : +${fmtNum(ins.j_total)} (hier : ${fmtNum(ins.v_total)})`,
        `- Pépinières : ${fmtNum(ins.pepinieres)} (+${fmtNum(ins.j_pep)} aujourd'hui / ${fmtNum(ins.v_pep)} hier)`,
        `- Répartition : ${fmtNum(ins.hommes)} H / ${fmtNum(ins.femmes)} F | Présidents : ${fmtNum(ins.presidents)} / Présentiel : ${fmtNum(ins.presentiel)}`,
        ``,
        `2. FINANCES`,
        `- Caisse validée : ${fmtFcfa(fin.total_recu)} (${tauxRecouvrement}% de recouvrement)`,
        `- Encaissements du jour : ${fmtFcfa(fin.j_total)} (${fmtNum(fin.j_nb)} paiements) vs hier ${fmtFcfa(fin.v_total)}`,
        `- En attente validation : ${fmtFcfa(fin.total_attente)} (${fmtNum(fin.nb_attente)}) | Refusés : ${fmtFcfa(fin.total_refuse)} (${fmtNum(fin.nb_refuse)})`,
        `- Reste dû global : ${fmtFcfa(ins.reste_du)} | Dossiers soldés : ${fmtNum(ins.nb_soldes)}`,
        ``,
        `3. VISITES`,
        `- Aujourd'hui : ${fmtNum(vis.j_total)} visites (hier : ${fmtNum(visVeille)}${isRefVeille && vis.v_total === 0 ? " réf." : ""})`,
        `- Statut : ${fmtNum(vis.j_sur_site)} sur site · ${fmtNum(vis.j_sortis)} sortis (${fmtNum(vis.j_h)} H / ${fmtNum(vis.j_f)} F)`,
        ``,
        `4. SANTÉ & CELLULES`,
        `- Cas malades : Aujourd'hui ${santeRecu ? "rapport Santé reçu" : "en attente de remontée"}${isRefVeille ? ` (hier : ${REF_VEILLE_MALADES} cas)` : ""}`,
        `- Rapports de cellules reçus : ${fmtNum(rap.j_recus)} / ${fmtNum(rap.total_cellules)}`,
        ``,
        `5. MEMBRES & COMMISSIONS`,
        `- Membres enregistrés : ${fmtNum(mem.total_membres)} répartis dans ${fmtNum(mem.nb_commissions)} commissions`,
        ``,
        `6. CELLULE SCIENTIFIQUE & ENQUÊTE`,
        `- Tests d'entrée saisis : ${fmtNum(sci.total_notes)} / ${fmtNum(sci.eligibles)} (${pct(sci.total_notes, sci.eligibles)}%) — Aujourd'hui : +${fmtNum(sci.j_notes)} (hier : ${fmtNum(sci.v_notes)})`,
        `- Enquête Prévention (10+ ans) : ${fmtNum(enq.total_repondants)} / ${fmtNum(enq.eligibles)} répondants`,
    ];
    return lines.join("\n");
}

export function ReunionStatsPanel({ jour, refreshKey, santeCell }) {
    const [stats, setStats] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        let active = true;
        (async () => {
            try {
                const { data, error: rpcError } = await supabase.rpc("stats_reunion_monitoring", {
                    p_jour: jour,
                });
                if (!active) return;
                if (rpcError) {
                    setError(rpcError.message || "Impossible de charger les statistiques de réunion.");
                } else {
                    setError("");
                    setStats(data);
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
    }, [jour, refreshKey]);

    async function copySummary() {
        if (!stats) return;
        const santeRecu = Boolean(santeCell?.arrivee || stats?.rapports?.sante_j_recu);
        const text = buildMeetingSummaryText(stats, santeRecu);
        try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
        } catch {
            setCopied(false);
        }
    }

    if (loading && !stats) {
        return (
            <Card className="p-6 text-center">
                <p className="report-muted">Chargement des statistiques de réunion…</p>
            </Card>
        );
    }

    if (error && !stats) {
        return (
            <Card className="p-5">
                <p role="alert">{error}</p>
            </Card>
        );
    }

    if (!stats) return null;

    const ins = stats.inscriptions || {};
    const fin = stats.finance || {};
    const vis = stats.visiteurs || {};
    const mem = stats.membres || {};
    const sci = stats.scientifique || {};
    const enq = stats.enquete || {};
    const rap = stats.rapports || {};

    const isRefVeille = stats.veille === REF_VEILLE_DATE;
    const visVeille = vis.v_total > 0 ? vis.v_total : (isRefVeille ? REF_VEILLE_VISITES : 0);
    const visVeilleIsRef = isRefVeille && vis.v_total === 0;

    const santeRecu = Boolean(santeCell?.arrivee || rap.sante_j_recu);
    const tauxRecouvrement = pct(fin.total_recu, ins.total_attendu);
    const tauxEval = pct(sci.total_notes, sci.eligibles);
    const restantsEval = Math.max(0, (sci.eligibles || 0) - (sci.total_notes || 0));
    const totalGenre = (ins.hommes || 0) + (ins.femmes || 0);
    const pctH = pct(ins.hommes, totalGenre);
    const pctF = pct(ins.femmes, totalGenre);

    const highlights = [
        {
            tone: "info",
            text: `Inscriptions : ${fmtNum(ins.total)} séminaristes confirmés (+${fmtNum(ins.j_total)} aujourd'hui vs ${fmtNum(ins.v_total)} hier), dont ${fmtNum(ins.pepinieres)} pépinières, ${fmtNum(ins.en_attente)} en attente Secrétariat${ins.en_attente_finance > 0 ? ` et ${fmtNum(ins.en_attente_finance)} dossier(s) président encore en attente Finance` : ""}.`,
        },
        {
            tone: "success",
            text: `Finances : ${fmtFcfa(fin.total_recu)} encaissés en caisse (${tauxRecouvrement}% de recouvrement), dont +${fmtFcfa(fin.j_total)} aujourd'hui. Reste dû global : ${fmtFcfa(ins.reste_du)}${fin.nb_attente > 0 ? ` (${fmtNum(fin.nb_attente)} paiements en attente pour ${fmtFcfa(fin.total_attente)})` : ""}.`,
        },
        {
            tone: "info",
            text: `Visites : ${fmtNum(vis.j_total)} visite(s) enregistrée(s) aujourd'hui${visVeille > 0 ? ` (vs ${fmtNum(visVeille)} hier${visVeilleIsRef ? " réf." : ""})` : ""}, avec ${fmtNum(vis.j_sur_site)} visiteur(s) encore présent(s) sur le site.`,
        },
        {
            tone: santeRecu ? "success" : "warn",
            text: santeRecu
                ? `Santé : rapport du jour reçu.${isRefVeille ? ` Rappel veille : ${REF_VEILLE_MALADES} cas malades.` : ""}`
                : `Santé : données du jour en attente de remontée par la cellule Santé.${isRefVeille ? ` Rappel veille : ${REF_VEILLE_MALADES} cas malades.` : ""}`,
        },
        {
            tone: restantsEval > 0 ? "warn" : "success",
            text: `Scientifique : ${fmtNum(sci.total_notes)} / ${fmtNum(sci.eligibles)} tests d'entrée saisis (${tauxEval}%), dont +${fmtNum(sci.j_notes)} aujourd'hui.${restantsEval > 0 ? ` Il reste ${fmtNum(restantsEval)} séminariste(s) à évaluer.` : " Tous les éligibles sont évalués."}`,
        },
        {
            tone: rap.j_recus > 0 ? "info" : "warn",
            text: `Organisation & Cellules : ${fmtNum(mem.total_membres)} membres dans ${fmtNum(mem.nb_commissions)} commissions. Rapports de cellules reçus pour cette journée : ${fmtNum(rap.j_recus)} / ${fmtNum(rap.total_cellules)}.`,
        },
    ];

    return (
        <div className="space-y-4">
            {/* Barre d'en-tête réunion */}
            <Card className="p-4 sm:p-5">
                <div className="reunion-head">
                    <div>
                        <h2><Sparkles size={18} />Synthèse Réunion — {fmtDateShort(stats.jour)}</h2>
                        <p className="report-muted">
                            Comparaison temps réel avec la veille ({fmtDateShort(stats.veille)}) · Données consolidées de la base SEFIMAP
                        </p>
                    </div>
                    <Button variant="outline" onClick={copySummary} className="shrink-0">
                        {copied ? <><Check size={16} />Résumé copié</> : <><Copy size={16} />Copier le résumé</>}
                    </Button>
                </div>
                {error && <p role="alert" className="mt-2">{error}</p>}
            </Card>

            {/* 4 KPI principaux */}
            <div className="reunion-kpis">
                <Card className="reunion-kpi">
                    <div className="reunion-kpi-top">
                        <small>Séminaristes inscrits</small>
                        <Users size={16} className="reunion-icon" />
                    </div>
                    <strong>{fmtNum(ins.total)}</strong>
                    <div className="reunion-kpi-sub">
                        <span className="reunion-pill">+{fmtNum(ins.j_total)} auj.</span>
                        <span className="report-muted">hier : {fmtNum(ins.v_total)}</span>
                    </div>
                </Card>

                <Card className="reunion-kpi">
                    <div className="reunion-kpi-top">
                        <small>Caisse validée</small>
                        <Wallet size={16} className="reunion-icon" />
                    </div>
                    <strong>{fmtFcfa(fin.total_recu)}</strong>
                    <div className="reunion-kpi-sub">
                        <span className="reunion-pill">+{fmtFcfa(fin.j_total)}</span>
                        <span className="report-muted">{tauxRecouvrement}% recouvré</span>
                    </div>
                </Card>

                <Card className="reunion-kpi">
                    <div className="reunion-kpi-top">
                        <small>Visites du jour</small>
                        <DoorOpen size={16} className="reunion-icon" />
                    </div>
                    <strong>{fmtNum(vis.j_total)}</strong>
                    <div className="reunion-kpi-sub">
                        <span className="reunion-pill">{fmtNum(vis.j_sur_site)} sur site</span>
                        <span className="report-muted">hier : {fmtNum(visVeille)}{visVeilleIsRef ? " réf." : ""}</span>
                    </div>
                </Card>

                <Card className="reunion-kpi">
                    <div className="reunion-kpi-top">
                        <small>Membres & Santé</small>
                        <HeartPulse size={16} className="reunion-icon" />
                    </div>
                    <strong>{fmtNum(mem.total_membres)} <span className="reunion-unit">membres</span></strong>
                    <div className="reunion-kpi-sub">
                        <span className="reunion-pill">{fmtNum(mem.nb_commissions)} comm.</span>
                        <span className="report-muted">
                            Santé : {santeRecu ? "reçu" : "en attente"}
                        </span>
                    </div>
                </Card>
            </div>

            {/* Points clés à dire en réunion */}
            <Card className="p-4 sm:p-5 space-y-3">
                <h2><Activity size={18} />Points clés à présenter en réunion</h2>
                <ul className="reunion-highlights">
                    {highlights.map((item, idx) => (
                        <li key={idx} className={`reunion-hl ${item.tone}`}>
                            <AlertCircle size={15} />
                            <span>{item.text}</span>
                        </li>
                    ))}
                </ul>
            </Card>

            {/* Tableau comparatif Aujourd'hui vs Hier */}
            <Card className="overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-[var(--line)]">
                    <h2>Comparatif {fmtDateShort(stats.jour)} vs {fmtDateShort(stats.veille)}</h2>
                    <p className="report-muted">Indicateurs journaliers comparés à la veille et cumul global.</p>
                </div>
                <table className="report-table">
                    <thead>
                        <tr>
                            <th>Indicateur</th>
                            <th>Aujourd&apos;hui</th>
                            <th>Hier</th>
                            <th>Évolution</th>
                            <th>Cumul / État</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr>
                            <td><strong>Nouvelles inscriptions</strong><small>Séminaristes enregistrés</small></td>
                            <td data-label="Aujourd'hui"><strong>{fmtNum(ins.j_total)}</strong></td>
                            <td data-label="Hier">{fmtNum(ins.v_total)}</td>
                            <td data-label="Évolution"><DeltaBadge today={ins.j_total} yesterday={ins.v_total} /></td>
                            <td data-label="Cumul / État">{fmtNum(ins.total)} au total ({fmtNum(ins.valides)} validés)</td>
                        </tr>
                        <tr>
                            <td><strong>dont Pépinières</strong><small>Jeunes participants</small></td>
                            <td data-label="Aujourd'hui"><strong>{fmtNum(ins.j_pep)}</strong></td>
                            <td data-label="Hier">{fmtNum(ins.v_pep)}</td>
                            <td data-label="Évolution"><DeltaBadge today={ins.j_pep} yesterday={ins.v_pep} /></td>
                            <td data-label="Cumul / État">{fmtNum(ins.pepinieres)} pépinières</td>
                        </tr>
                        <tr>
                            <td><strong>Encaissements validés</strong><small>Paiements entrés en caisse</small></td>
                            <td data-label="Aujourd'hui"><strong>{fmtFcfa(fin.j_total)}</strong></td>
                            <td data-label="Hier">{fmtFcfa(fin.v_total)}</td>
                            <td data-label="Évolution"><DeltaBadge today={fin.j_total} yesterday={fin.v_total} isMoney /></td>
                            <td data-label="Cumul / État">{fmtFcfa(fin.total_recu)} ({tauxRecouvrement}%)</td>
                        </tr>
                        <tr>
                            <td><strong>Visites enregistrées</strong><small>Portail Visiteurs</small></td>
                            <td data-label="Aujourd'hui"><strong>{fmtNum(vis.j_total)}</strong></td>
                            <td data-label="Hier">
                                {fmtNum(visVeille)}
                                {visVeilleIsRef && <small>réf. veille</small>}
                            </td>
                            <td data-label="Évolution"><DeltaBadge today={vis.j_total} yesterday={visVeille} neutral /></td>
                            <td data-label="Cumul / État">{fmtNum(vis.j_sur_site)} sur site · {fmtNum(vis.j_sortis)} sortis</td>
                        </tr>
                        <tr>
                            <td><strong>Cas malades (Santé)</strong><small>Suivi médical journalier</small></td>
                            <td data-label="Aujourd'hui">
                                <span className={santeRecu ? "report-state received" : "report-state"}>
                                    {santeRecu ? "Rapport reçu" : "En attente"}
                                </span>
                            </td>
                            <td data-label="Hier">
                                {isRefVeille ? <><strong>{REF_VEILLE_MALADES}</strong><small>réf. veille</small></> : "—"}
                            </td>
                            <td data-label="Évolution"><DeltaBadge today={null} yesterday={null} /></td>
                            <td data-label="Cumul / État">
                                {santeRecu ? "Voir onglet Rapports → Santé" : "Remontée Santé non saisie"}
                            </td>
                        </tr>
                        <tr>
                            <td><strong>Tests d&apos;entrée saisis</strong><small>Cellule Scientifique</small></td>
                            <td data-label="Aujourd'hui"><strong>{fmtNum(sci.j_notes)}</strong></td>
                            <td data-label="Hier">{fmtNum(sci.v_notes)}</td>
                            <td data-label="Évolution"><DeltaBadge today={sci.j_notes} yesterday={sci.v_notes} /></td>
                            <td data-label="Cumul / État">{fmtNum(sci.total_notes)} / {fmtNum(sci.eligibles)} ({tauxEval}%)</td>
                        </tr>
                        <tr>
                            <td><strong>Enquête Prévention (10+ ans)</strong><small>Questionnaires remplis</small></td>
                            <td data-label="Aujourd'hui"><strong>{fmtNum(enq.j_repondants)}</strong></td>
                            <td data-label="Hier">{fmtNum(enq.v_repondants)}</td>
                            <td data-label="Évolution"><DeltaBadge today={enq.j_repondants} yesterday={enq.v_repondants} /></td>
                            <td data-label="Cumul / État">{fmtNum(enq.total_repondants)} / {fmtNum(enq.eligibles)} ({pct(enq.total_repondants, enq.eligibles)}%)</td>
                        </tr>
                        <tr>
                            <td><strong>Rapports de cellules</strong><small>Suivi quotidien des 12 cellules</small></td>
                            <td data-label="Aujourd'hui"><strong>{fmtNum(rap.j_recus)}</strong></td>
                            <td data-label="Hier">{fmtNum(rap.v_recus)}</td>
                            <td data-label="Évolution"><DeltaBadge today={rap.j_recus} yesterday={rap.v_recus} /></td>
                            <td data-label="Cumul / État">{fmtNum(rap.j_recus)} / {fmtNum(rap.total_cellules)} cellules</td>
                        </tr>
                    </tbody>
                </table>
            </Card>

            {/* Grille d'analyses détaillées par pôle */}
            <div className="reunion-grid">
                {/* 1. Inscriptions & Démographie */}
                <Card className="p-4 sm:p-5 space-y-4">
                    <h2><Users size={18} />Inscriptions & Démographie</h2>
                    <div className="reunion-kv-list">
                        <div><span>Séminaristes confirmés</span><strong>{fmtNum(ins.total)}</strong></div>
                        <div><span>Validés / En attente Secrétariat</span><strong>{fmtNum(ins.valides)} / {fmtNum(ins.en_attente)}</strong></div>
                        {ins.en_attente_finance > 0 && (
                            <div><span>En attente validation Finance (hors total)</span><strong>+{fmtNum(ins.en_attente_finance)}</strong></div>
                        )}
                        <div><span>Pépinières</span><strong>{fmtNum(ins.pepinieres)} ({pct(ins.pepinieres, ins.total)}%)</strong></div>
                        <div><span>Présidents de section</span><strong>{fmtNum(ins.presidents)} ({pct(ins.presidents, ins.total)}%)</strong></div>
                        <div><span>Inscriptions présentiel</span><strong>{fmtNum(ins.presentiel)} ({pct(ins.presentiel, ins.total)}%)</strong></div>
                        <div><span>Nouveaux du jour (H / F)</span><strong>{fmtNum(ins.j_h)} H · {fmtNum(ins.j_f)} F</strong></div>
                    </div>
                    <div className="space-y-2 pt-1">
                        <div>
                            <span className="report-between text-sm">
                                <span>Hommes ({fmtNum(ins.hommes)})</span>
                                <strong>{pctH}%</strong>
                            </span>
                            <progress value={ins.hommes || 0} max={Math.max(1, totalGenre)} aria-label="Hommes" />
                        </div>
                        <div>
                            <span className="report-between text-sm">
                                <span>Femmes ({fmtNum(ins.femmes)})</span>
                                <strong>{pctF}%</strong>
                            </span>
                            <progress value={ins.femmes || 0} max={Math.max(1, totalGenre)} aria-label="Femmes" />
                        </div>
                    </div>
                </Card>

                {/* 2. Finances & Recouvrement */}
                <Card className="p-4 sm:p-5 space-y-4">
                    <h2><Wallet size={18} />Finances & Recouvrement</h2>
                    <div className="reunion-kv-list">
                        <div><span>Montant attendu global</span><strong>{fmtFcfa(ins.total_attendu)}</strong></div>
                        <div><span>Encaissé en caisse ({fmtNum(fin.nb_recu)} paiements)</span><strong className="text-[var(--accent)]">{fmtFcfa(fin.total_recu)}</strong></div>
                        <div><span>En attente validation ({fmtNum(fin.nb_attente)})</span><strong>{fmtFcfa(fin.total_attente)}</strong></div>
                        <div><span>Paiements refusés ({fmtNum(fin.nb_refuse)})</span><strong>{fmtFcfa(fin.total_refuse)}</strong></div>
                        <div><span>Reste dû global</span><strong>{fmtFcfa(ins.reste_du)}</strong></div>
                        <div><span>Dossiers entièrement soldés</span><strong>{fmtNum(ins.nb_soldes)} / {fmtNum(ins.total)}</strong></div>
                    </div>
                    <div className="pt-1">
                        <span className="report-between text-sm">
                            <span>Taux de recouvrement caisse</span>
                            <strong>{tauxRecouvrement}%</strong>
                        </span>
                        <progress value={fin.total_recu || 0} max={Math.max(1, ins.total_attendu || 1)} aria-label="Taux de recouvrement" />
                    </div>
                </Card>

                {/* 3. Cellule Scientifique & Salles */}
                <Card className="p-4 sm:p-5 space-y-4">
                    <h2><BookOpen size={18} />Scientifique & Occupation des salles</h2>
                    <div className="reunion-kv-list">
                        <div><span>Éligibles aux tests (hors pépinières)</span><strong>{fmtNum(sci.eligibles)}</strong></div>
                        <div><span>Tests d&apos;entrée saisis</span><strong>{fmtNum(sci.total_notes)} ({tauxEval}%)</strong></div>
                        <div><span>Restants à évaluer</span><strong>{fmtNum(restantsEval)}</strong></div>
                    </div>
                    <div className="space-y-2.5 pt-1">
                        {(sci.classes || []).map((cls) => (
                            <div key={cls.nom}>
                                <span className="report-between text-sm">
                                    <strong>{cls.nom}</strong>
                                    <span className="report-muted">{fmtNum(cls.effectif)} / {fmtNum(cls.capacite)} ({pct(cls.effectif, cls.capacite)}%)</span>
                                </span>
                                <progress value={cls.effectif || 0} max={Math.max(1, cls.capacite || 1)} aria-label={cls.nom} />
                            </div>
                        ))}
                    </div>
                </Card>

                {/* 4. Membres, Commissions & Visites */}
                <Card className="p-4 sm:p-5 space-y-4">
                    <h2><Building2 size={18} />Membres, Commissions & Visites</h2>
                    <div className="reunion-kv-list">
                        <div><span>Membres d&apos;organisation</span><strong>{fmtNum(mem.total_membres)}</strong></div>
                        <div><span>Commissions enregistrées</span><strong>{fmtNum(mem.nb_commissions)}</strong></div>
                        <div><span>Invités enregistrés</span><strong>{fmtNum(mem.total_invites)}</strong></div>
                        <div><span>Visiteurs aujourd&apos;hui (H / F)</span><strong>{fmtNum(vis.j_h)} H · {fmtNum(vis.j_f)} F</strong></div>
                        <div><span>Visiteurs présents / sortis</span><strong>{fmtNum(vis.j_sur_site)} / {fmtNum(vis.j_sortis)}</strong></div>
                    </div>
                    {(mem.top_commissions || []).length > 0 && (
                        <div className="pt-1 space-y-1.5">
                            <small className="font-semibold uppercase tracking-wide">Principales commissions</small>
                            <div className="reunion-chips">
                                {mem.top_commissions.map((c) => (
                                    <span key={c.commission || c.nom} className="reunion-chip">
                                        {c.commission || c.nom} <strong>{fmtNum(c.nb ?? c.total)}</strong>
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}
                </Card>
            </div>

            {/* Analyse Enquête Prévention (10+ ans) & Santé */}
            <div className="reunion-grid">
                <Card className="p-4 sm:p-5 space-y-4">
                    <h2><ClipboardCheck size={18} />Enquête Prévention (10+ ans) — Analyse</h2>
                    <div className="reunion-kv-list">
                        <div>
                            <span>Questionnaires saisis</span>
                            <strong>{fmtNum(enq.total_repondants)} / {fmtNum(enq.eligibles)} ({pct(enq.total_repondants, enq.eligibles)}%)</strong>
                        </div>
                        <div>
                            <span>Expérimentation déclarée (Q12)</span>
                            <strong>{enq.q12_valides > 0 ? `${pct(enq.q12_positifs, enq.q12_valides)}% (${fmtNum(enq.q12_positifs)}/${fmtNum(enq.q12_valides)})` : "—"}</strong>
                        </div>
                        <div>
                            <span>Usage récent 30 jours (Q15)</span>
                            <strong>{enq.q15_valides > 0 ? `${pct(enq.q15_recent_positifs, enq.q15_valides)}% (${fmtNum(enq.q15_recent_positifs)}/${fmtNum(enq.q15_valides)})` : "—"}</strong>
                        </div>
                        <div>
                            <span>Exposition milieu scolaire (Q8/Q9)</span>
                            <strong>{enq.q8_q9_valides > 0 ? `${pct(enq.q8_q9_positifs, enq.q8_q9_valides)}% (${fmtNum(enq.q8_q9_positifs)}/${fmtNum(enq.q8_q9_valides)})` : "—"}</strong>
                        </div>
                        <div>
                            <span>Propositions reçues (Q10)</span>
                            <strong>{enq.q10_valides > 0 ? `${pct(enq.q10_positifs, enq.q10_valides)}% (${fmtNum(enq.q10_positifs)}/${fmtNum(enq.q10_valides)})` : "—"}</strong>
                        </div>
                        <div>
                            <span>Consommation d&apos;alcool (Q16)</span>
                            <strong>{enq.q16_valides > 0 ? `${pct(enq.q16_positifs, enq.q16_valides)}% (${fmtNum(enq.q16_positifs)}/${fmtNum(enq.q16_valides)})` : "—"}</strong>
                        </div>
                    </div>
                    <div>
                        <span className="report-between text-sm">
                            <span>Taux de couverture de l&apos;enquête</span>
                            <strong>{pct(enq.total_repondants, enq.eligibles)}%</strong>
                        </span>
                        <progress value={enq.total_repondants || 0} max={Math.max(1, enq.eligibles || 1)} aria-label="Couverture enquête" />
                    </div>
                </Card>

                <Card className="p-4 sm:p-5 space-y-4">
                    <h2><HeartPulse size={18} />Saisies Enquête (qui a fait quoi) & Santé</h2>
                    {(enq.par_enqueteur || []).length > 0 ? (
                        <div className="space-y-2">
                            <small className="font-semibold uppercase tracking-wide">Questionnaires saisis par enquêteur</small>
                            <div className="reunion-chips">
                                {enq.par_enqueteur.map((ag) => (
                                    <span key={ag.nom} className="reunion-chip">
                                        {ag.nom} <strong>{fmtNum(ag.total)}</strong>
                                        {ag.j_total > 0 && <span className="report-muted">(+{fmtNum(ag.j_total)} auj.)</span>}
                                    </span>
                                ))}
                            </div>
                        </div>
                    ) : (
                        <p className="report-muted text-sm">Aucun questionnaire enregistré pour le moment.</p>
                    )}
                    <div className="reunion-kv-list pt-1">
                        <div>
                            <span>Cellule Santé ({fmtDateShort(stats.jour)})</span>
                            <strong>{santeRecu ? "Rapport reçu" : "En attente de remontée"}{isRefVeille ? ` · Veille : ${REF_VEILLE_MALADES} cas` : ""}</strong>
                        </div>
                    </div>
                </Card>
            </div>
        </div>
    );
}
