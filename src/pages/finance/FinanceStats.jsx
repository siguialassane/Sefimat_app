import { useMemo, useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { TablePagination, usePagination } from "@/components/ui/table-pagination";
import {
    RefreshCw,
    BarChart3,
    Users,
    CheckCircle2,
    Clock3,
    XCircle,
    Eye,
    X,
    Search,
    FileSpreadsheet,
    FileText,
    Wallet,
} from "lucide-react";
import { useData } from "@/contexts";
import { notify } from "@/components/ui/toast";
import { getFinanceBadgeClasses, getFinanceStatusMeta } from "@/lib/finance";
import {
    computeFinanceStats,
    exportFinanceStatsExcel,
    exportFinanceStatsPdf,
} from "@/lib/financeStatsReport";

const formatMontant = (montant) =>
    `${new Intl.NumberFormat("fr-FR").format(montant || 0)} FCFA`;

const formatPct = (part, total) =>
    total ? `${((Number(part) / Number(total)) * 100).toFixed(1).replace(".", ",")} %` : "0,0 %";

function DetailModal({ modal, onClose }) {
    const [search, setSearch] = useState("");

    useEffect(() => {
        if (!modal) return;
        const onKey = (e) => {
            if (e.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [modal, onClose]);

    const filtered = useMemo(() => {
        const items = modal?.items || [];
        const q = search.trim().toLowerCase();
        if (!q) return items;
        return items.filter((item) =>
            `${item.reference_id || ""} ${item.nom || ""} ${item.prenom || ""} ${item._chefNom || ""}`
                .toLowerCase()
                .includes(q)
        );
    }, [modal, search]);

    const pagination = usePagination(filtered, 15);

    if (!modal) return null;

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
            onClick={onClose}
        >
            <div
                className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-xl bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark shadow-2xl overflow-hidden"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="px-6 py-4 border-b border-border-light dark:border-border-dark flex items-start justify-between gap-4">
                    <div>
                        <h2 className="text-lg font-bold text-text-main dark:text-white">
                            {modal.title}
                        </h2>
                        {modal.subtitle && (
                            <p className="text-sm text-text-secondary mt-0.5">{modal.subtitle}</p>
                        )}
                    </div>
                    <Button variant="ghost" size="sm" onClick={onClose} aria-label="Fermer">
                        <X className="h-5 w-5" />
                    </Button>
                </div>

                <div className="px-6 py-3 border-b border-border-light dark:border-border-dark flex flex-wrap items-center justify-between gap-3">
                    <div className="relative w-full max-w-sm">
                        <Search className="h-4 w-4 text-text-secondary absolute left-3 top-1/2 -translate-y-1/2" />
                        <Input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Rechercher nom, prénom, code SEFI-..."
                            className="pl-9"
                        />
                    </div>
                    <span className="text-sm text-text-secondary">
                        <strong className="text-text-main dark:text-white">{filtered.length}</strong>{" "}
                        personne{filtered.length > 1 ? "s" : ""}
                    </span>
                </div>

                <div className="flex-1 overflow-auto">
                    {filtered.length === 0 ? (
                        <p className="p-8 text-center text-sm text-text-secondary">
                            Aucun dossier trouvé.
                        </p>
                    ) : (
                        <table className="w-full text-left text-sm">
                            <thead className="sticky top-0 bg-gray-50 dark:bg-gray-800 border-b border-border-light dark:border-border-dark">
                                <tr>
                                    <th className="p-3 font-semibold text-text-main dark:text-white">Code</th>
                                    <th className="p-3 font-semibold text-text-main dark:text-white">Participant</th>
                                    <th className="p-3 font-semibold text-text-main dark:text-white">Origine</th>
                                    <th className="p-3 font-semibold text-text-main dark:text-white text-right">Encaissé</th>
                                    <th className="p-3 font-semibold text-text-main dark:text-white text-right">En attente</th>
                                    <th className="p-3 font-semibold text-text-main dark:text-white text-right">Refusé</th>
                                    <th className="p-3 font-semibold text-text-main dark:text-white text-right">Reste dû</th>
                                    <th className="p-3 font-semibold text-text-main dark:text-white text-center">Statut</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border-light dark:divide-border-dark">
                                {pagination.pageItems.map((item) => {
                                    const meta = getFinanceStatusMeta(item);
                                    return (
                                        <tr key={item.id} className="hover:bg-gray-50 dark:hover:bg-white/5">
                                            <td className="p-3 font-mono text-xs font-semibold text-primary whitespace-nowrap">
                                                {item.reference_id || "—"}
                                            </td>
                                            <td className="p-3">
                                                <p className="font-medium text-text-main dark:text-white">
                                                    {item.nom} {item.prenom}
                                                </p>
                                                <p className="text-xs text-text-secondary">
                                                    {item.age ? `${item.age} ans` : "Âge N/R"}
                                                    {item.est_pepiniere ? " • Pépinière" : ""}
                                                </p>
                                            </td>
                                            <td className="p-3 text-text-secondary text-xs">
                                                {item._chefNom}
                                            </td>
                                            <td className="p-3 text-right font-semibold text-emerald-600 whitespace-nowrap">
                                                {formatMontant(item._recu)}
                                            </td>
                                            <td className="p-3 text-right text-amber-600 whitespace-nowrap">
                                                {formatMontant(item._attente)}
                                            </td>
                                            <td className={`p-3 text-right whitespace-nowrap ${item._refuse > 0 ? "text-red-600 font-semibold" : "text-text-secondary"}`}>
                                                {formatMontant(item._refuse)}
                                            </td>
                                            <td className="p-3 text-right text-text-main dark:text-white whitespace-nowrap">
                                                {formatMontant(item._reste)}
                                            </td>
                                            <td className="p-3 text-center whitespace-nowrap">
                                                <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${getFinanceBadgeClasses(meta.variant)}`}>
                                                    {meta.label}
                                                </span>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </div>

                <TablePagination
                    page={pagination.page}
                    totalPages={pagination.totalPages}
                    totalItems={pagination.totalItems}
                    startIndex={pagination.startIndex}
                    endIndex={pagination.endIndex}
                    onPageChange={pagination.setPage}
                />
            </div>
        </div>
    );
}

export function FinanceStats() {
    const { inscriptions, paiements, chefsQuartier, loading, refresh } = useData();
    const [detailModal, setDetailModal] = useState(null);
    const [exportingExcel, setExportingExcel] = useState(false);
    const [exportingPdf, setExportingPdf] = useState(false);

    const stats = useMemo(
        () => computeFinanceStats({ inscriptions, paiements, chefsQuartier }),
        [inscriptions, paiements, chefsQuartier]
    );

    const { g, originRows, amountRows, presidentRows, situationRows, modeRows, caisseRecu, caisseAttente, caisseRefuse } = stats;

    const handleExportExcel = async () => {
        setExportingExcel(true);
        try {
            await exportFinanceStatsExcel({ inscriptions, paiements, chefsQuartier });
            notify.success("Rapport statistique Excel téléchargé.", { title: "Export réussi" });
        } catch (err) {
            notify.error(err.message || "Export impossible", { title: "Erreur" });
        } finally {
            setExportingExcel(false);
        }
    };

    const handleExportPdf = async () => {
        setExportingPdf(true);
        try {
            await exportFinanceStatsPdf({ inscriptions, paiements, chefsQuartier });
            notify.success("Rapport statistique PDF téléchargé.", { title: "Export réussi" });
        } catch (err) {
            notify.error(err.message || "Export impossible", { title: "Erreur" });
        } finally {
            setExportingPdf(false);
        }
    };

    return (
        <div className="h-full flex flex-col overflow-hidden">
            <header className="bg-surface-light dark:bg-surface-dark border-b border-border-light dark:border-border-dark py-4 px-8 flex flex-wrap justify-between items-center gap-3 z-10 shrink-0">
                <div>
                    <h1 className="text-2xl font-bold text-text-main dark:text-white tracking-tight flex items-center gap-2">
                        <BarChart3 className="h-6 w-6 text-emerald-500" />
                        Statistiques Finance
                    </h1>
                    <p className="text-sm text-text-secondary dark:text-gray-400 mt-1">
                        Cliquez sur « Voir détails » sur n'importe quelle ligne pour afficher les personnes concernées
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Button
                        variant="outline"
                        onClick={() => {
                            refresh();
                            notify.success("Statistiques actualisées.", { title: "Actualisation réussie" });
                        }}
                        disabled={loading}
                        className="gap-2"
                    >
                        <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                        Actualiser
                    </Button>
                    <Button variant="outline" className="gap-2" onClick={handleExportExcel} disabled={exportingExcel || !inscriptions.length}>
                        <FileSpreadsheet className="h-4 w-4" />
                        {exportingExcel ? "Export…" : "Excel"}
                    </Button>
                    <Button className="gap-2" onClick={handleExportPdf} disabled={exportingPdf || !inscriptions.length}>
                        <FileText className="h-4 w-4" />
                        {exportingPdf ? "Export…" : "PDF"}
                    </Button>
                </div>
            </header>

            <div className="flex-1 overflow-y-auto p-6 md:p-8">
                <div className="max-w-[1400px] mx-auto space-y-6">
                    {/* KPI Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
                        <Card className="p-4">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-primary/10">
                                    <Users className="h-5 w-5 text-primary" />
                                </div>
                                <div>
                                    <p className="text-xs text-text-secondary">Total inscrits</p>
                                    <p className="text-xl font-bold text-text-main dark:text-white">{g.total_inscrits}</p>
                                    <p className="text-[11px] text-text-secondary">
                                        {g.valides} val. • {g.pepinieres} pép.
                                        {g.en_attente_finance > 0 ? ` • +${g.en_attente_finance} att. fin.` : ""}
                                    </p>
                                </div>
                            </div>
                        </Card>
                        <Card className="p-4">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-900/20">
                                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                                </div>
                                <div>
                                    <p className="text-xs text-text-secondary">Encaissé en caisse</p>
                                    <p className="text-base font-bold text-emerald-600">{formatMontant(caisseRecu.total_fcfa)}</p>
                                    <p className="text-[11px] text-text-secondary">{caisseRecu.nb_versements} vers. validés</p>
                                </div>
                            </div>
                        </Card>
                        <Card className="p-4">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-900/20">
                                    <Clock3 className="h-5 w-5 text-amber-600" />
                                </div>
                                <div>
                                    <p className="text-xs text-text-secondary">En attente (dehors)</p>
                                    <p className="text-base font-bold text-amber-600">{formatMontant(caisseAttente.total_fcfa)}</p>
                                    <p className="text-[11px] text-text-secondary">{caisseAttente.nb_versements} vers.</p>
                                </div>
                            </div>
                        </Card>
                        <Card className="p-4">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-900/20">
                                    <Wallet className="h-5 w-5 text-blue-600" />
                                </div>
                                <div>
                                    <p className="text-xs text-text-secondary">Total déclaré net</p>
                                    <p className="text-base font-bold text-blue-600">{formatMontant(g.total_declare)}</p>
                                    <p className="text-[11px] text-text-secondary">Hors refusés</p>
                                </div>
                            </div>
                        </Card>
                        <Card className="p-4">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-red-50 dark:bg-red-900/20">
                                    <XCircle className="h-5 w-5 text-red-600" />
                                </div>
                                <div>
                                    <p className="text-xs text-text-secondary">Paiements refusés</p>
                                    <p className="text-base font-bold text-red-600">{formatMontant(caisseRefuse.total_fcfa)}</p>
                                    <p className="text-[11px] text-text-secondary">{caisseRefuse.nb_versements} vers. exclus</p>
                                </div>
                            </div>
                        </Card>
                        <Card className="p-4">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-gray-100 dark:bg-gray-800">
                                    <BarChart3 className="h-5 w-5 text-gray-500" />
                                </div>
                                <div>
                                    <p className="text-xs text-text-secondary">Reste dû</p>
                                    <p className="text-base font-bold text-text-main dark:text-white">{formatMontant(g.reste_du_net)}</p>
                                    <p className="text-[11px] text-text-secondary">Sur {formatMontant(g.total_attendu)}</p>
                                </div>
                            </div>
                        </Card>
                    </div>

                    {/* 1. Répartition par origine */}
                    <Card className="overflow-hidden">
                        <div className="px-6 py-4 border-b border-border-light dark:border-border-dark">
                            <h2 className="text-base font-bold text-text-main dark:text-white">
                                1. Répartition par origine (Présidents de section vs Présentiel)
                            </h2>
                            <p className="text-xs text-text-secondary mt-0.5">
                                Les paiements refusés sont isolés dans leur propre colonne et exclus de la caisse.
                            </p>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-gray-50 dark:bg-gray-800/50 border-b border-border-light dark:border-border-dark">
                                    <tr>
                                        <th className="p-3.5 font-semibold">Origine</th>
                                        <th className="p-3.5 font-semibold text-right">Inscrits</th>
                                        <th className="p-3.5 font-semibold text-right">Validés</th>
                                        <th className="p-3.5 font-semibold text-right">Attente</th>
                                        <th className="p-3.5 font-semibold text-right">Encaissé</th>
                                        <th className="p-3.5 font-semibold text-right">En attente</th>
                                        <th className="p-3.5 font-semibold text-right">Refusés</th>
                                        <th className="p-3.5 font-semibold text-right">Reste dû</th>
                                        <th className="p-3.5 font-semibold text-right">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border-light dark:divide-border-dark">
                                    {originRows.map((o) => (
                                        <tr key={o.origine} className="hover:bg-gray-50 dark:hover:bg-white/5">
                                            <td className="p-3.5 font-semibold text-text-main dark:text-white">{o.origine}</td>
                                            <td className="p-3.5 text-right">{o.nb_inscrits}</td>
                                            <td className="p-3.5 text-right">{o.valides}</td>
                                            <td className="p-3.5 text-right">{o.en_attente}</td>
                                            <td className="p-3.5 text-right font-semibold text-emerald-600">{formatMontant(o.total_recu)}</td>
                                            <td className="p-3.5 text-right text-amber-600">{formatMontant(o.total_attente)}</td>
                                            <td className={`p-3.5 text-right ${o.total_refuse > 0 ? "text-red-600 font-semibold" : "text-text-secondary"}`}>
                                                {formatMontant(o.total_refuse)}
                                            </td>
                                            <td className="p-3.5 text-right">{formatMontant(o.reste_du)}</td>
                                            <td className="p-3.5 text-right">
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="gap-1.5"
                                                    disabled={o.items.length === 0}
                                                    onClick={() => setDetailModal({
                                                        title: `Détail — ${o.origine}`,
                                                        subtitle: `${o.nb_inscrits} inscrits • Encaissé : ${formatMontant(o.total_recu)} • Refusés : ${formatMontant(o.total_refuse)}`,
                                                        items: o.items,
                                                    })}
                                                >
                                                    <Eye className="h-3.5 w-3.5" />
                                                    Voir détails
                                                </Button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </Card>

                    {/* 2. Nombre de personnes par montant exact payé + 3. Modes de paiement */}
                    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                        <Card className="xl:col-span-2 overflow-hidden">
                            <div className="px-6 py-4 border-b border-border-light dark:border-border-dark">
                                <h2 className="text-base font-bold text-text-main dark:text-white">
                                    2. Nombre de personnes par montant exact payé (0 F à 5 000 F)
                                </h2>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <thead className="bg-gray-50 dark:bg-gray-800/50 border-b border-border-light dark:border-border-dark">
                                        <tr>
                                            <th className="p-3.5 font-semibold text-right">Montant exact</th>
                                            <th className="p-3.5 font-semibold text-right">Nb total</th>
                                            <th className="p-3.5 font-semibold text-right">Présidents</th>
                                            <th className="p-3.5 font-semibold text-right">Présentiel</th>
                                            <th className="p-3.5 font-semibold text-right">Part</th>
                                            <th className="p-3.5 font-semibold text-right">Cumul</th>
                                            <th className="p-3.5 font-semibold text-right">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border-light dark:divide-border-dark">
                                        {amountRows.map((a) => (
                                            <tr
                                                key={a.montant}
                                                className={
                                                    a.montant === 1
                                                        ? "bg-amber-50/70 dark:bg-amber-900/15 hover:bg-amber-50 dark:hover:bg-amber-900/25"
                                                        : "hover:bg-gray-50 dark:hover:bg-white/5"
                                                }
                                            >
                                                <td className="p-3.5 text-right font-bold text-text-main dark:text-white">
                                                    {formatMontant(a.montant)}
                                                </td>
                                                <td className="p-3.5 text-right font-semibold">{a.nb_personnes}</td>
                                                <td className="p-3.5 text-right text-text-secondary">{a.nb_presidents}</td>
                                                <td className="p-3.5 text-right text-text-secondary">{a.nb_presentiel}</td>
                                                <td className="p-3.5 text-right text-text-secondary">{formatPct(a.nb_personnes, g.total_inscrits)}</td>
                                                <td className="p-3.5 text-right font-medium text-emerald-600">{formatMontant(a.cumul_fcfa)}</td>
                                                <td className="p-3.5 text-right">
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        className="gap-1.5"
                                                        disabled={a.items.length === 0}
                                                        onClick={() => setDetailModal({
                                                            title: `Personnes ayant payé exactement ${formatMontant(a.montant)}`,
                                                            subtitle: `${a.nb_personnes} personne${a.nb_personnes > 1 ? "s" : ""} • Cumul : ${formatMontant(a.cumul_fcfa)}`,
                                                            items: a.items,
                                                        })}
                                                    >
                                                        <Eye className="h-3.5 w-3.5" />
                                                        Voir détails
                                                    </Button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </Card>

                        <Card className="overflow-hidden h-fit">
                            <div className="px-6 py-4 border-b border-border-light dark:border-border-dark">
                                <h2 className="text-base font-bold text-text-main dark:text-white">
                                    3. Modes de paiement (validés)
                                </h2>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <thead className="bg-gray-50 dark:bg-gray-800/50 border-b border-border-light dark:border-border-dark">
                                        <tr>
                                            <th className="p-3.5 font-semibold">Mode</th>
                                            <th className="p-3.5 font-semibold text-right">Vers.</th>
                                            <th className="p-3.5 font-semibold text-right">Total</th>
                                            <th className="p-3.5 font-semibold text-right">Part</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border-light dark:divide-border-dark">
                                        {modeRows.map((m) => (
                                            <tr key={m.mode} className="hover:bg-gray-50 dark:hover:bg-white/5">
                                                <td className="p-3.5 font-medium text-text-main dark:text-white">{m.mode}</td>
                                                <td className="p-3.5 text-right">{m.nb}</td>
                                                <td className="p-3.5 text-right font-semibold text-emerald-600">{formatMontant(m.total)}</td>
                                                <td className="p-3.5 text-right text-text-secondary">{formatPct(m.total, caisseRecu.total_fcfa)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </Card>
                    </div>

                    {/* 4. Détail par président de section (et Présentiel) */}
                    <Card className="overflow-hidden">
                        <div className="px-6 py-4 border-b border-border-light dark:border-border-dark">
                            <h2 className="text-base font-bold text-text-main dark:text-white">
                                4. Détail par président de section (et Présentiel)
                            </h2>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-gray-50 dark:bg-gray-800/50 border-b border-border-light dark:border-border-dark">
                                    <tr>
                                        <th className="p-3.5 font-semibold">Origine / Président</th>
                                        <th className="p-3.5 font-semibold text-right">Total</th>
                                        <th className="p-3.5 font-semibold text-right">Validés</th>
                                        <th className="p-3.5 font-semibold text-right">1 F</th>
                                        <th className="p-3.5 font-semibold text-right">5 000 F</th>
                                        <th className="p-3.5 font-semibold text-right">Encaissé</th>
                                        <th className="p-3.5 font-semibold text-right">Refusés</th>
                                        <th className="p-3.5 font-semibold text-right">Reste dû</th>
                                        <th className="p-3.5 font-semibold text-right">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border-light dark:divide-border-dark">
                                    {presidentRows.map((p) => (
                                        <tr key={p.origine} className={p.is_presentiel ? "bg-amber-50/40 dark:bg-amber-900/10 hover:bg-amber-50/70" : "hover:bg-gray-50 dark:hover:bg-white/5"}>
                                            <td className="p-3.5">
                                                <p className="font-semibold text-text-main dark:text-white">{p.origine}</p>
                                                {p.zone !== "—" && <p className="text-xs text-text-secondary">{p.zone}</p>}
                                            </td>
                                            <td className="p-3.5 text-right">{p.nb_inscrits}</td>
                                            <td className="p-3.5 text-right">{p.valides}</td>
                                            <td className="p-3.5 text-right">{p.nb_1f}</td>
                                            <td className="p-3.5 text-right">{p.nb_5000f}</td>
                                            <td className="p-3.5 text-right font-semibold text-emerald-600">{formatMontant(p.total_recu)}</td>
                                            <td className={`p-3.5 text-right ${p.total_refuse > 0 ? "text-red-600 font-semibold" : "text-text-secondary"}`}>
                                                {formatMontant(p.total_refuse)}
                                            </td>
                                            <td className="p-3.5 text-right">{formatMontant(p.reste_du)}</td>
                                            <td className="p-3.5 text-right">
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="gap-1.5"
                                                    disabled={p.items.length === 0}
                                                    onClick={() => setDetailModal({
                                                        title: `Inscrits — ${p.origine}`,
                                                        subtitle: `${p.nb_inscrits} inscrits • Encaissé : ${formatMontant(p.total_recu)} • Refusés : ${formatMontant(p.total_refuse)}`,
                                                        items: p.items,
                                                    })}
                                                >
                                                    <Eye className="h-3.5 w-3.5" />
                                                    Voir détails
                                                </Button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </Card>

                    {/* 5. Situation des dossiers */}
                    <Card className="overflow-hidden">
                        <div className="px-6 py-4 border-b border-border-light dark:border-border-dark">
                            <h2 className="text-base font-bold text-text-main dark:text-white">
                                5. Situation des dossiers (état d'avancement et paiement)
                            </h2>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-gray-50 dark:bg-gray-800/50 border-b border-border-light dark:border-border-dark">
                                    <tr>
                                        <th className="p-3.5 font-semibold">Canal d'inscription</th>
                                        <th className="p-3.5 font-semibold">Situation du dossier</th>
                                        <th className="p-3.5 font-semibold">État paiement</th>
                                        <th className="p-3.5 font-semibold text-right">Nb</th>
                                        <th className="p-3.5 font-semibold text-right">Encaissé</th>
                                        <th className="p-3.5 font-semibold text-right">En attente</th>
                                        <th className="p-3.5 font-semibold text-right">Reste dû</th>
                                        <th className="p-3.5 font-semibold text-right">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border-light dark:divide-border-dark">
                                    {situationRows.map((s) => (
                                        <tr key={`${s.canal}|${s.situation}|${s.etat}`} className="hover:bg-gray-50 dark:hover:bg-white/5">
                                            <td className="p-3.5 font-medium text-text-main dark:text-white">{s.canal}</td>
                                            <td className="p-3.5 text-text-secondary">{s.situation}</td>
                                            <td className="p-3.5">{s.etat}</td>
                                            <td className="p-3.5 text-right font-semibold">{s.nb}</td>
                                            <td className="p-3.5 text-right font-semibold text-emerald-600">{formatMontant(s.total_recu)}</td>
                                            <td className="p-3.5 text-right text-amber-600">{formatMontant(s.total_attente)}</td>
                                            <td className="p-3.5 text-right">{formatMontant(s.reste_du)}</td>
                                            <td className="p-3.5 text-right">
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="gap-1.5"
                                                    disabled={s.items.length === 0}
                                                    onClick={() => setDetailModal({
                                                        title: `${s.canal} — ${s.situation}`,
                                                        subtitle: `${s.etat} • ${s.nb} dossier${s.nb > 1 ? "s" : ""}`,
                                                        items: s.items,
                                                    })}
                                                >
                                                    <Eye className="h-3.5 w-3.5" />
                                                    Voir détails
                                                </Button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </Card>
                </div>
            </div>

            <DetailModal modal={detailModal} onClose={() => setDetailModal(null)} />
        </div>
    );
}
