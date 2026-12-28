import { useState, useMemo } from "react";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { TablePagination, usePagination } from "@/components/ui/table-pagination";
import {
    Search,
    Download,
    DollarSign,
    FileSpreadsheet,
    FileText,
    RefreshCw,
    CheckCircle2,
    Circle,
} from "lucide-react";
import { useData } from "@/contexts";
import { notify } from "@/components/ui/toast";
import { supabase } from "@/lib/supabase";
import { loadFinanceRegister, createFinanceWorkbook } from "@/lib/financeRegister";
import { exportFinanceStatsExcel, exportFinanceStatsPdf } from "@/lib/financeStatsReport";
import {
    getFinanceCollectedAmount,
    getFinanceStatusKey,
    getFinanceStatusMeta,
    getPendingAmount,
    getRemainingDue,
    REQUIRED_PAYMENT_AMOUNT,
} from "@/lib/finance";

export function PaymentSummary() {
    const { inscriptions, paiements, chefsQuartier, loading, refresh } = useData();

    const [exportingRegister, setExportingRegister] = useState(false);
    const [exportingStatsExcel, setExportingStatsExcel] = useState(false);
    const [exportingStatsPdf, setExportingStatsPdf] = useState(false);
    const [searchTerm, setSearchTerm] = useState("");
    const [filters, setFilters] = useState({
        statut_paiement: "",
        chef_quartier: "",
        verification: "",
    });
    const [verifOverrides, setVerifOverrides] = useState({});
    const [togglingId, setTogglingId] = useState(null);
    const [codeValues, setCodeValues] = useState({});
    const [savingCodeId, setSavingCodeId] = useState(null);

    const getCodeValue = (inscription) => {
        if (Object.prototype.hasOwnProperty.call(codeValues, inscription.id)) {
            return codeValues[inscription.id];
        }
        return inscription.code_finance || "";
    };

    const handleCodeChange = (inscription, raw) => {
        const digitsOnly = raw.replace(/\D/g, "");
        setCodeValues((prev) => ({ ...prev, [inscription.id]: digitsOnly }));
    };

    const handleCodeBlur = async (inscription) => {
        const currentVal = getCodeValue(inscription).trim();
        const savedVal = (inscription.code_finance || "").trim();
        if (currentVal === savedVal) return;

        setSavingCodeId(inscription.id);
        try {
            const { error } = await supabase
                .from("inscriptions")
                .update({ code_finance: currentVal || null })
                .eq("id", inscription.id);
            if (error) throw error;
            notify.success(`Code enregistré${currentVal ? ` (${currentVal})` : " (vidé)"}.`, {
                title: inscription.reference_id || "Enregistré",
            });
        } catch (error) {
            setCodeValues((prev) => {
                const copy = { ...prev };
                delete copy[inscription.id];
                return copy;
            });
            notify.error(error.message || "Impossible d'enregistrer le code.");
        } finally {
            setSavingCodeId(null);
        }
    };

    const isVerified = (inscription) => {
        if (Object.prototype.hasOwnProperty.call(verifOverrides, inscription.id)) {
            return verifOverrides[inscription.id];
        }
        return Boolean(inscription.verification_finance);
    };

    const toggleVerification = async (inscription) => {
        const nextVal = !isVerified(inscription);
        setTogglingId(inscription.id);
        setVerifOverrides((prev) => ({ ...prev, [inscription.id]: nextVal }));
        try {
            const { error } = await supabase
                .from("inscriptions")
                .update({ verification_finance: nextVal })
                .eq("id", inscription.id);
            if (error) throw error;
        } catch (error) {
            setVerifOverrides((prev) => {
                const copy = { ...prev };
                delete copy[inscription.id];
                return copy;
            });
            notify.error(error.message || "Impossible de mettre à jour la vérification.");
        } finally {
            setTogglingId(null);
        }
    };

    const totals = useMemo(() => {
        const totalCollecte = inscriptions.reduce((acc, i) => acc + getFinanceCollectedAmount(i), 0);
        const totalDeclare = inscriptions.reduce((acc, i) => acc + (i.montant_total_paye || 0), 0);
        const totalDehors = inscriptions.reduce((acc, i) => acc + getPendingAmount(i), 0);
        // Reste dû : même source que les écrans président (indépendant de la validation).
        const totalRestant = inscriptions.reduce((acc, i) => acc + getRemainingDue(i), 0);
        const nombreComplet = inscriptions.filter((i) => getFinanceCollectedAmount(i) > 0 && getRemainingDue(i) === 0).length;
        const nombrePartiel = inscriptions.filter((i) => getFinanceCollectedAmount(i) > 0 && getRemainingDue(i) > 0).length;

        return { totalCollecte, totalDeclare, totalDehors, totalRestant, nombreComplet, nombrePartiel };
    }, [inscriptions]);

    const formatMontant = (montant) => {
        return new Intl.NumberFormat("fr-FR").format(montant || 0) + " FCFA";
    };

    const filteredInscriptions = useMemo(() => {
        return inscriptions.filter((i) => {
            const codeVal = Object.prototype.hasOwnProperty.call(codeValues, i.id)
                ? codeValues[i.id]
                : (i.code_finance || "");
            const matchesSearch = `${i.nom} ${i.prenom} ${i.reference_id || ""} ${codeVal}`.toLowerCase().includes(searchTerm.toLowerCase());

            const matchesStatut = !filters.statut_paiement || getFinanceStatusKey(i) === filters.statut_paiement;
            const matchesChef = !filters.chef_quartier || i.chef_quartier?.id === filters.chef_quartier;
            const checked = Object.prototype.hasOwnProperty.call(verifOverrides, i.id)
                ? verifOverrides[i.id]
                : Boolean(i.verification_finance);
            const matchesVerif =
                !filters.verification ||
                (filters.verification === "ok" && checked) ||
                (filters.verification === "non" && !checked);
            return matchesSearch && matchesStatut && matchesChef && matchesVerif;
        });
    }, [inscriptions, searchTerm, filters, verifOverrides, codeValues]);

    const pagination = usePagination(filteredInscriptions, 15);

    const handleExportStatsExcel = async () => {
        setExportingStatsExcel(true);
        try {
            await exportFinanceStatsExcel({ inscriptions, paiements, chefsQuartier });
            notify.success("Rapport statistique Excel téléchargé.", { title: "Export réussi" });
        } catch (error) {
            notify.error(error.message || "Veuillez réessayer.", { title: "Export impossible" });
        } finally {
            setExportingStatsExcel(false);
        }
    };

    const handleExportStatsPdf = async () => {
        setExportingStatsPdf(true);
        try {
            await exportFinanceStatsPdf({ inscriptions, paiements, chefsQuartier });
            notify.success("Rapport statistique PDF téléchargé.", { title: "Export réussi" });
        } catch (error) {
            notify.error(error.message || "Veuillez réessayer.", { title: "Export impossible" });
        } finally {
            setExportingStatsPdf(false);
        }
    };

    const exportRegister = async () => {
        setExportingRegister(true);
        try {
            const rows = await loadFinanceRegister(supabase);
            const buffer = await createFinanceWorkbook(rows);
            const url = URL.createObjectURL(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
            const link = document.createElement("a");
            link.href = url;
            link.download = `registre_seminaristes_${new Date().toISOString().slice(0, 10)}.xlsx`;
            document.body.appendChild(link); link.click(); link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 10000);
            notify.success(`${rows.length} inscription(s) exportée(s) avec les données à jour.`, { title: "Registre téléchargé" });
        } catch (error) {
            notify.error(error.message || "Veuillez réessayer.", { title: "Téléchargement impossible" });
        } finally { setExportingRegister(false); }
    };

    const exportToCSV = () => {
        const headers = [
            "Référence",
            "Nom",
            "Prénom",
            "Téléphone",
            "Président de section",
            "Reçu (dedans)",
            "Dehors (en attente)",
            "Montant déclaré",
            "Montant requis",
            "Reste dû",
            "Statut finance",
            "Date inscription",
        ];
        const rows = filteredInscriptions.map((i) => {
            const status = getFinanceStatusMeta(i).label;
            return [
                i.reference_id || "",
                i.nom,
                i.prenom,
                i.telephone || "",
                i.chef_quartier?.nom_complet || "Présentiel",
                getFinanceCollectedAmount(i),
                getPendingAmount(i),
                i.montant_total_paye || 0,
                i.montant_requis || REQUIRED_PAYMENT_AMOUNT,
                getRemainingDue(i),
                status,
                new Date(i.created_at).toLocaleDateString("fr-FR"),
            ];
        });

        const csvContent =
            "data:text/csv;charset=utf-8," +
            [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");

        const link = document.createElement("a");
        link.setAttribute("href", encodeURI(csvContent));
        link.setAttribute("download", `recapitulatif_paiements_${new Date().toISOString().split("T")[0]}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        notify.success("Récapitulatif exporté en CSV.", { title: "Export réussi" });
    };

    return (
        <div className="h-full flex flex-col overflow-hidden">
            <header className="bg-surface-light dark:bg-surface-dark border-b border-border-light dark:border-border-dark py-4 px-8 flex justify-between items-center z-10 flex-shrink-0">
                <div>
                    <h1 className="text-2xl font-bold text-text-main dark:text-white tracking-tight flex items-center gap-2">
                        <FileSpreadsheet className="h-6 w-6 text-emerald-500" />
                        Récapitulatif des Paiements
                    </h1>
                    <p className="text-sm text-text-secondary dark:text-gray-400 mt-1">
                        Vue d'ensemble des montants, validés ou encore en attente
                    </p>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                    <Button
                        variant="outline"
                        className="gap-2"
                        onClick={() => {
                            refresh();
                            notify.success("Récapitulatif actualisé.", { title: "Actualisation réussie" });
                        }}
                        disabled={loading}
                    >
                        <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                        Actualiser
                    </Button>
                    <Button className="gap-2" onClick={exportRegister} disabled={exportingRegister}>
                        <Download className="h-4 w-4" />
                        {exportingRegister ? "Préparation…" : "Télécharger le registre Excel complet"}
                    </Button>
                    <Button variant="outline" className="gap-2" onClick={handleExportStatsExcel} disabled={exportingStatsExcel || !inscriptions.length}>
                        <FileSpreadsheet className="h-4 w-4" />
                        {exportingStatsExcel ? "Export…" : "Rapport stats Excel"}
                    </Button>
                    <Button variant="outline" className="gap-2" onClick={handleExportStatsPdf} disabled={exportingStatsPdf || !inscriptions.length}>
                        <FileText className="h-4 w-4" />
                        {exportingStatsPdf ? "Export…" : "Rapport stats PDF"}
                    </Button>
                    <Button variant="outline" className="gap-2" onClick={exportToCSV}>
                        <Download className="h-4 w-4" />
                        Exporter CSV
                    </Button>
                </div>
            </header>

            <div className="flex-1 overflow-y-auto p-8">
                <div className="max-w-[1400px] mx-auto space-y-6">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
                        <Card className="p-5">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-900/20">
                                    <DollarSign className="h-5 w-5 text-emerald-600" />
                                </div>
                                <div>
                                    <p className="text-sm text-text-secondary">En caisse (dedans)</p>
                                    <p className="text-xl font-bold text-emerald-600">
                                        {formatMontant(totals.totalCollecte)}
                                    </p>
                                    <p className="text-xs text-text-secondary">
                                        Déclaré : {formatMontant(totals.totalDeclare)}
                                    </p>
                                </div>
                            </div>
                        </Card>
                        <Card className="p-5">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-900/20">
                                    <DollarSign className="h-5 w-5 text-amber-600" />
                                </div>
                                <div>
                                    <p className="text-sm text-text-secondary">En attente (dehors)</p>
                                    <p className="text-xl font-bold text-amber-600">
                                        {formatMontant(totals.totalDehors)}
                                    </p>
                                </div>
                            </div>
                        </Card>
                        <Card className="p-5">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-red-50 dark:bg-red-900/20">
                                    <DollarSign className="h-5 w-5 text-red-600" />
                                </div>
                                <div>
                                    <p className="text-sm text-text-secondary">Total restant</p>
                                    <p className="text-xl font-bold text-red-600">
                                        {formatMontant(totals.totalRestant)}
                                    </p>
                                </div>
                            </div>
                        </Card>
                        <Card className="p-5">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-900/20">
                                    <DollarSign className="h-5 w-5 text-blue-600" />
                                </div>
                                <div>
                                    <p className="text-sm text-text-secondary">Paiements complets</p>
                                    <p className="text-xl font-bold text-blue-600">{totals.nombreComplet}</p>
                                </div>
                            </div>
                        </Card>
                        <Card className="p-5">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-900/20">
                                    <DollarSign className="h-5 w-5 text-amber-600" />
                                </div>
                                <div>
                                    <p className="text-sm text-text-secondary">Paiements partiels</p>
                                    <p className="text-xl font-bold text-amber-600">{totals.nombrePartiel}</p>
                                </div>
                            </div>
                        </Card>
                    </div>

                    <Card className="p-5">
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                            <div>
                                <Label className="mb-1.5 block text-xs">Recherche</Label>
                                <div className="relative">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-secondary" />
                                    <Input
                                        placeholder="Nom, prénom ou SEFI-..."
                                        value={searchTerm}
                                        onChange={(e) => setSearchTerm(e.target.value)}
                                        className="pl-10"
                                    />
                                </div>
                            </div>
                            <div>
                                <Label className="mb-1.5 block text-xs">Statut finance</Label>
                                <Select
                                    value={filters.statut_paiement}
                                    onChange={(e) =>
                                        setFilters({ ...filters, statut_paiement: e.target.value })
                                    }
                                >
                                    <option value="">Tous les statuts</option>
                                    <option value="valide_financier">Validé finance</option>
                                    <option value="en_attente_validation">En attente validation</option>
                                    <option value="solde">Soldé</option>
                                    <option value="partiel">Partiel</option>
                                    <option value="non_payé">Non payé</option>
                                    <option value="refuse">Refusé</option>
                                </Select>
                            </div>
                            <div>
                                <Label className="mb-1.5 block text-xs">Président de section</Label>
                                <Select
                                    value={filters.chef_quartier}
                                    onChange={(e) =>
                                        setFilters({ ...filters, chef_quartier: e.target.value })
                                    }
                                >
                                    <option value="">Tous</option>
                                    {chefsQuartier.map((chef) => (
                                        <option key={chef.id} value={chef.id}>
                                            {chef.nom_complet}
                                        </option>
                                    ))}
                                </Select>
                            </div>
                            <div>
                                <Label className="mb-1.5 block text-xs">Vérification interne</Label>
                                <Select
                                    value={filters.verification}
                                    onChange={(e) =>
                                        setFilters({ ...filters, verification: e.target.value })
                                    }
                                >
                                    <option value="">Tous</option>
                                    <option value="ok">Validés (OK)</option>
                                    <option value="non">Non validés</option>
                                </Select>
                            </div>
                        </div>
                    </Card>

                    <Card className="overflow-hidden">
                        {loading && !inscriptions.length ? (
                            <div className="flex flex-col items-center justify-center py-16">
                                <div className="h-12 w-12 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mb-4" />
                                <p className="text-text-secondary">Chargement...</p>
                            </div>
                        ) : (
                            <>
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left text-sm">
                                        <thead className="bg-gray-50 dark:bg-gray-800/50 border-b border-border-light dark:border-border-dark">
                                            <tr>
                                                <th className="p-4 font-semibold text-text-main dark:text-white">Référence</th>
                                                <th className="p-4 font-semibold text-text-main dark:text-white">Participant</th>
                                                <th className="p-4 font-semibold text-text-main dark:text-white">Président de section</th>
                                                <th className="p-4 font-semibold text-text-main dark:text-white text-center">Déclaré</th>
                                                <th className="p-4 font-semibold text-text-main dark:text-white text-center">Reçu (dedans)</th>
                                                <th className="p-4 font-semibold text-text-main dark:text-white text-center">Reste dû</th>
                                                <th className="p-4 font-semibold text-text-main dark:text-white text-center">Statut</th>
                                                <th className="p-4 font-semibold text-text-main dark:text-white">Date</th>
                                                <th className="p-4 font-semibold text-text-main dark:text-white text-center">Valider</th>
                                                <th className="p-4 font-semibold text-text-main dark:text-white text-center">Code</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-border-light dark:divide-border-dark">
                                            {pagination.pageItems.map((inscription) => {
                                                const statusMeta = getFinanceStatusMeta(inscription);
                                                return (
                                                    <tr
                                                        key={inscription.id}
                                                        className="hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
                                                    >
                                                        <td className="p-4 font-mono text-sm text-primary">
                                                            {inscription.reference_id || "N/A"}
                                                        </td>
                                                        <td className="p-4">
                                                            <div className="flex items-center gap-3">
                                                                <div className="h-8 w-8 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden flex items-center justify-center">
                                                                    {inscription.photo_url ? (
                                                                        <img
                                                                            src={inscription.photo_url}
                                                                            alt={inscription.nom}
                                                                            loading="lazy"
                                                                            className="h-full w-full object-cover"
                                                                        />
                                                                    ) : (
                                                                        <span className="text-sm text-gray-400">
                                                                            {inscription.nom?.charAt(0)}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                <div>
                                                                    <p className="font-medium text-text-main dark:text-white">
                                                                        {inscription.nom} {inscription.prenom}
                                                                    </p>
                                                                </div>
                                                            </div>
                                                        </td>
                                                        <td className="p-4 text-text-secondary">
                                                            {inscription.chef_quartier?.nom_complet || "Présentiel"}
                                                        </td>
                                                        <td className="p-4 text-center font-medium text-blue-600">
                                                            {formatMontant(inscription.montant_total_paye)}
                                                        </td>
                                                        <td className="p-4 text-center font-medium text-emerald-600">
                                                            {formatMontant(getFinanceCollectedAmount(inscription))}
                                                        </td>
                                                        <td className="p-4 text-center font-medium text-red-500">
                                                            {formatMontant(getRemainingDue(inscription))}
                                                        </td>
                                                        <td className="p-4 text-center">
                                                            <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                                                        </td>
                                                        <td className="p-4 text-text-secondary text-sm">
                                                            {new Date(inscription.created_at).toLocaleDateString("fr-FR")}
                                                        </td>
                                                        <td className="p-4 text-center">
                                                            {(() => {
                                                                const checked = isVerified(inscription);
                                                                return (
                                                                    <button
                                                                        type="button"
                                                                        disabled={togglingId === inscription.id}
                                                                        onClick={() => toggleVerification(inscription)}
                                                                        title={checked ? "Validé (OK) — cliquer pour annuler" : "Non validé — cliquer pour marquer OK"}
                                                                        className={
                                                                            "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors border " +
                                                                            (checked
                                                                                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25"
                                                                                : "border-border-light dark:border-border-dark text-text-secondary hover:bg-gray-100 dark:hover:bg-white/10")
                                                                        }
                                                                    >
                                                                        {checked ? (
                                                                            <>
                                                                                <CheckCircle2 className="h-3.5 w-3.5" />
                                                                                OK
                                                                            </>
                                                                        ) : (
                                                                            <>
                                                                                <Circle className="h-3.5 w-3.5 opacity-60" />
                                                                                Non validé
                                                                            </>
                                                                        )}
                                                                    </button>
                                                                );
                                                            })()}
                                                        </td>
                                                        <td className="p-4 text-center">
                                                            <Input
                                                                type="text"
                                                                inputMode="numeric"
                                                                pattern="[0-9]*"
                                                                maxLength={20}
                                                                aria-label={`Code pour ${inscription.nom} ${inscription.prenom}`}
                                                                placeholder="N°"
                                                                disabled={savingCodeId === inscription.id}
                                                                value={getCodeValue(inscription)}
                                                                onChange={(e) => handleCodeChange(inscription, e.target.value)}
                                                                onBlur={() => handleCodeBlur(inscription)}
                                                                onKeyDown={(e) => {
                                                                    if (e.key === "Enter") {
                                                                        e.currentTarget.blur();
                                                                    }
                                                                }}
                                                                className="w-24 h-8 text-center font-mono text-xs mx-auto"
                                                            />
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>

                                {pagination.totalPages > 1 ? (
                                    <TablePagination
                                        page={pagination.page}
                                        totalPages={pagination.totalPages}
                                        totalItems={pagination.totalItems}
                                        startIndex={pagination.startIndex}
                                        endIndex={pagination.endIndex}
                                        onPageChange={pagination.setPage}
                                        className="bg-surface-light dark:bg-surface-dark"
                                    />
                                ) : (
                                    <div className="bg-surface-light dark:bg-surface-dark px-4 py-3 flex items-center justify-between border-t border-border-light dark:border-border-dark">
                                        <p className="text-sm text-text-secondary">
                                            <span className="font-medium text-text-main dark:text-white">
                                                {filteredInscriptions.length}
                                            </span>{" "}
                                            résultats
                                        </p>
                                    </div>
                                )}
                            </>
                        )}
                    </Card>
                </div>
            </div>
        </div>
    );
}
