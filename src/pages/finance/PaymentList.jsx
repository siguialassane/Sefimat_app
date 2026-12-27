import { useState, useMemo, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RefreshCw, Download, Banknote, HandCoins, Hourglass, XCircle, Pencil, History, X } from "lucide-react";
import { useLocation } from "react-router-dom";
import { useAuth, useData } from "@/contexts";
import { supabase } from "@/lib/supabase";
import { PaymentModal } from "./components";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TablePagination, usePagination } from "@/components/ui/table-pagination";
import { notify } from "@/components/ui/toast";
import {
    getFinanceBadgeClasses,
    getVersementStatusMeta,
} from "@/lib/finance";
import { getUserLabel } from "@/config/users.config";

export function PaymentList() {
    const { userProfile, user } = useAuth();
    const {
        inscriptions: allInscriptions,
        paiements,
        chefsQuartier,
        loading,
        refresh,
    } = useData();

    const location = useLocation();
    const [searchTerm, setSearchTerm] = useState("");
    const [filterChef, setFilterChef] = useState(location.state?.filterChef || "");
    const [filterStatut, setFilterStatut] = useState("tous");
    const [selectedInscription, setSelectedInscription] = useState(null);
    const [modalOpen, setModalOpen] = useState(false);

    // Modification tracée du montant
    const [editingVersement, setEditingVersement] = useState(null);
    const [newMontant, setNewMontant] = useState("");
    const [editMotif, setEditMotif] = useState("");
    const [savingEdit, setSavingEdit] = useState(false);

    // Historique d'audit des modifications
    const [auditOpen, setAuditOpen] = useState(false);
    const [auditRows, setAuditRows] = useState([]);
    const [loadingAudit, setLoadingAudit] = useState(false);

    const inscriptionById = useMemo(() => {
        const map = new Map();
        for (const inscription of allInscriptions) {
            map.set(inscription.id, inscription);
        }
        return map;
    }, [allInscriptions]);

    const chefById = useMemo(() => {
        const map = new Map();
        for (const chef of chefsQuartier || []) {
            map.set(chef.id, chef);
        }
        return map;
    }, [chefsQuartier]);

    // Traçabilité déclarant : acteur tracé, sinon président de la section.
    const getDeclarantLabel = (versement, inscription) => {
        if (versement.cree_par) return getUserLabel(versement.cree_par);
        const chef = chefById.get(inscription?.chef_quartier_id);
        if (chef) return `${chef.nom_complet} (président)`;
        if (inscription?.chef_quartier_id) return "Président de section";
        return "—";
    };

    const stats = useMemo(() => {
        let declare = 0;
        let recu = 0;
        let attente = 0;
        let refuses = 0;
        for (const paiement of paiements) {
            const montant = paiement.montant || 0;
            if (paiement.statut === "refuse") {
                refuses += 1;
            } else if (paiement.statut === "validé") {
                recu += montant;
                declare += montant;
            } else {
                attente += montant;
                declare += montant;
            }
        }
        return { total: paiements.length, declare, recu, attente, refuses };
    }, [paiements]);

    const filteredVersements = useMemo(() => {
        let filtered = [...paiements];

        if (filterStatut !== "tous") {
            if (filterStatut === "attente") {
                filtered = filtered.filter((p) => p.statut !== "validé" && p.statut !== "refuse");
            } else {
                filtered = filtered.filter((p) => p.statut === filterStatut);
            }
        }

        if (filterChef) {
            filtered = filtered.filter((p) => {
                const inscription = inscriptionById.get(p.inscription_id);
                if (filterChef === "guichet") {
                    return inscription && !inscription.chef_quartier_id;
                }
                return inscription?.chef_quartier_id === filterChef;
            });
        }

        if (searchTerm) {
            const term = searchTerm.toLowerCase();
            filtered = filtered.filter((p) => {
                const inscription = inscriptionById.get(p.inscription_id);
                const nom = inscription ? `${inscription.nom} ${inscription.prenom}` : "";
                return (
                    nom.toLowerCase().includes(term) ||
                    inscription?.reference_id?.toLowerCase().includes(term)
                );
            });
        }

        return filtered.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    }, [paiements, filterStatut, filterChef, searchTerm, inscriptionById]);

    const handleRefresh = useCallback(() => {
        refresh();
        notify.success("Liste des versements actualisée.", { title: "Actualisation réussie" });
    }, [refresh]);

    const formatMontant = (montant) => {
        return new Intl.NumberFormat("fr-FR").format(montant || 0) + " FCFA";
    };

    const formatDateTime = (value) => {
        if (!value) return "—";
        return new Date(value).toLocaleString("fr-FR", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        });
    };

    const pagination = usePagination(filteredVersements, 15);

    const openDossier = (versement) => {
        const inscription = inscriptionById.get(versement.inscription_id);
        if (!inscription) {
            notify.warning("Dossier introuvable pour ce versement.", { title: "Dossier inconnu" });
            return;
        }
        setSelectedInscription(inscription);
        setModalOpen(true);
    };

    const openEditMontant = (versement) => {
        setEditingVersement(versement);
        setNewMontant(String(versement.montant ?? 0));
        setEditMotif("");
    };

    const handleSaveMontant = async (e) => {
        e.preventDefault();
        if (!editingVersement) return;
        const parsed = Number(newMontant);
        if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100000) {
            notify.error("Veuillez saisir un montant valide (entre 0 et 100 000 FCFA).");
            return;
        }
        if (parsed === Number(editingVersement.montant || 0)) {
            notify.warning("Le nouveau montant est identique au montant actuel.");
            return;
        }
        if (editMotif.trim().length < 3) {
            notify.error("Veuillez indiquer le motif de la modification (3 caractères min.).");
            return;
        }
        setSavingEdit(true);
        try {
            const acteurNom =
                userProfile?.nom_complet ||
                `${userProfile?.nom || ""} ${userProfile?.prenom || ""}`.trim() ||
                user?.email ||
                "Admin Finance";

            const { error } = await supabase.rpc("modifier_montant_paiement", {
                p_paiement_id: editingVersement.id,
                p_nouveau_montant: parsed,
                p_motif: editMotif.trim(),
                p_acteur_nom: acteurNom,
            });
            if (error) throw error;

            notify.success(
                `Montant modifié : ${formatMontant(editingVersement.montant)} → ${formatMontant(parsed)}. Traçabilité enregistrée.`,
                { title: "Modification enregistrée" }
            );
            setEditingVersement(null);
            setEditMotif("");
            await refresh();
        } catch (err) {
            notify.error(err.message || "Impossible de modifier ce montant.", { title: "Erreur" });
        } finally {
            setSavingEdit(false);
        }
    };

    const openAuditModal = async () => {
        setAuditOpen(true);
        setLoadingAudit(true);
        try {
            const { data, error } = await supabase
                .from("paiements_audit")
                .select("*")
                .order("created_at", { ascending: false })
                .limit(100);
            if (error) throw error;
            setAuditRows(data || []);
        } catch (err) {
            notify.error(err.message || "Impossible de charger l'historique.");
        } finally {
            setLoadingAudit(false);
        }
    };

    const exportToCSV = () => {
        const headers = ["Date déclaration", "Référence", "Nom", "Prénom", "Origine", "Montant", "Statut", "Déclaré par", "Reçu le", "Reçu par", "Motif refus"];
        const rows = filteredVersements.map((p) => {
            const inscription = inscriptionById.get(p.inscription_id);
            const meta = getVersementStatusMeta(p);
            return [
                p.created_at ? new Date(p.created_at).toLocaleString("fr-FR") : "",
                inscription?.reference_id || "",
                inscription?.nom || "",
                inscription?.prenom || "",
                inscription?.chef_quartier_id ? "Président" : "Guichet",
                p.montant || 0,
                meta.label,
                getDeclarantLabel(p, inscription),
                p.date_reception ? new Date(p.date_reception).toLocaleString("fr-FR") : "",
                p.recu_par ? getUserLabel(p.recu_par) : "",
                p.statut === "refuse" ? (p.motif_refus || "") : "",
            ];
        });

        const csvContent = "data:text/csv;charset=utf-8," +
            [headers.join(";"), ...rows.map((r) => r.join(";"))].join("\n");

        const link = document.createElement("a");
        link.setAttribute("href", encodeURI(csvContent));
        link.setAttribute("download", `versements_${new Date().toISOString().split("T")[0]}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        notify.success("Export CSV généré avec succès.", { title: "Export réussi" });
    };

    return (
        <div className="h-full flex flex-col overflow-hidden">
            <header className="bg-surface-light dark:bg-surface-dark border-b border-border-light dark:border-border-dark py-4 px-8 flex justify-between items-center z-10 shrink-0">
                <div>
                    <h1 className="text-2xl font-bold text-text-main dark:text-white tracking-tight">
                        Versements
                    </h1>
                    <p className="text-sm text-text-secondary dark:text-gray-400 mt-1">
                        Tous les versements déclarés, reçus ou refusés — traçabilité complète
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Button
                        variant="outline"
                        onClick={openAuditModal}
                        className="gap-2"
                    >
                        <History className="h-4 w-4" />
                        Historique modifications
                    </Button>
                    <Button
                        variant="outline"
                        onClick={handleRefresh}
                        disabled={loading}
                        className="gap-2"
                    >
                        <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                        Actualiser
                    </Button>
                    <Button onClick={exportToCSV} className="gap-2">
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
                                <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-900/20">
                                    <Banknote className="h-5 w-5 text-blue-600" />
                                </div>
                                <div>
                                    <p className="text-sm text-text-secondary">Versements</p>
                                    <p className="text-xl font-bold text-blue-600">{stats.total}</p>
                                </div>
                            </div>
                        </Card>
                        <Card className="p-5">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-900/20">
                                    <HandCoins className="h-5 w-5 text-emerald-600" />
                                </div>
                                <div>
                                    <p className="text-sm text-text-secondary">Reçu (dedans)</p>
                                    <p className="text-xl font-bold text-emerald-600">{formatMontant(stats.recu)}</p>
                                </div>
                            </div>
                        </Card>
                        <Card className="p-5">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-900/20">
                                    <Hourglass className="h-5 w-5 text-amber-600" />
                                </div>
                                <div>
                                    <p className="text-sm text-text-secondary">En attente (dehors)</p>
                                    <p className="text-xl font-bold text-amber-600">{formatMontant(stats.attente)}</p>
                                </div>
                            </div>
                        </Card>
                        <Card className="p-5">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-red-50 dark:bg-red-900/20">
                                    <XCircle className="h-5 w-5 text-red-600" />
                                </div>
                                <div>
                                    <p className="text-sm text-text-secondary">Versements refusés</p>
                                    <p className="text-xl font-bold text-red-600">{stats.refuses}</p>
                                </div>
                            </div>
                        </Card>
                        <Card className="p-5">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-primary/10">
                                    <Banknote className="h-5 w-5 text-primary" />
                                </div>
                                <div>
                                    <p className="text-sm text-text-secondary">Total déclaré</p>
                                    <p className="text-xl font-bold text-primary">{formatMontant(stats.declare)}</p>
                                </div>
                            </div>
                        </Card>
                    </div>

                    <Card className="p-4">
                        <div className="flex flex-col md:flex-row gap-3">
                            <input
                                type="text"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                placeholder="Rechercher un participant ou une référence..."
                                className="flex-1 px-4 py-2 rounded-lg border border-border-light dark:border-border-dark bg-white dark:bg-gray-800 text-text-main dark:text-white text-sm"
                            />
                            <select
                                value={filterStatut}
                                onChange={(e) => setFilterStatut(e.target.value)}
                                className="px-4 py-2 rounded-lg border border-border-light dark:border-border-dark bg-white dark:bg-gray-800 text-text-main dark:text-white text-sm"
                            >
                                <option value="tous">Tous les statuts</option>
                                <option value="attente">En attente</option>
                                <option value="validé">Reçus</option>
                                <option value="refuse">Refusés</option>
                            </select>
                            <select
                                value={filterChef}
                                onChange={(e) => setFilterChef(e.target.value)}
                                className="px-4 py-2 rounded-lg border border-border-light dark:border-border-dark bg-white dark:bg-gray-800 text-text-main dark:text-white text-sm"
                            >
                                <option value="">Toutes les origines</option>
                                <option value="guichet">Guichet</option>
                                {chefsQuartier.map((chef) => (
                                    <option key={chef.id} value={chef.id}>
                                        {chef.nom_complet}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </Card>

                    <Card className="overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-gray-50 dark:bg-gray-800/50 border-b border-border-light dark:border-border-dark">
                                    <tr>
                                        <th className="p-4 font-semibold text-text-main dark:text-white">Déclaré le</th>
                                        <th className="p-4 font-semibold text-text-main dark:text-white">Participant</th>
                                        <th className="p-4 font-semibold text-text-main dark:text-white">Origine</th>
                                        <th className="p-4 font-semibold text-text-main dark:text-white text-right">Montant</th>
                                        <th className="p-4 font-semibold text-text-main dark:text-white text-center">Statut</th>
                                        <th className="p-4 font-semibold text-text-main dark:text-white">Déclaré par</th>
                                        <th className="p-4 font-semibold text-text-main dark:text-white">Réception</th>
                                        <th className="p-4 font-semibold text-text-main dark:text-white text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border-light dark:divide-border-dark">
                                    {pagination.pageItems.map((versement) => {
                                        const inscription = inscriptionById.get(versement.inscription_id);
                                        const meta = getVersementStatusMeta(versement);
                                        return (
                                            <tr key={versement.id} className="hover:bg-gray-50 dark:hover:bg-white/5">
                                                <td className="p-4 whitespace-nowrap text-text-secondary">
                                                    {formatDateTime(versement.created_at)}
                                                </td>
                                                <td className="p-4">
                                                    <p className="font-medium text-text-main dark:text-white">
                                                        {inscription ? `${inscription.nom} ${inscription.prenom}` : "Dossier inconnu"}
                                                    </p>
                                                    <p className="text-xs font-mono text-primary">
                                                        {inscription?.reference_id || "—"}
                                                    </p>
                                                </td>
                                                <td className="p-4">
                                                    {inscription?.chef_quartier_id ? (
                                                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300">
                                                            Président
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">
                                                            Guichet
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="p-4 text-right font-bold text-text-main dark:text-white">
                                                    <div>{formatMontant(versement.montant)}</div>
                                                    {versement.notes && versement.notes.includes("Montant modifié") && (
                                                        <span className="inline-block mt-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                                                            Modifié (tracé)
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="p-4 text-center">
                                                    <Badge className={getFinanceBadgeClasses(meta.variant)}>{meta.label}</Badge>
                                                    {versement.statut === "refuse" && versement.motif_refus && (
                                                        <p className="text-xs text-red-600 mt-1">{versement.motif_refus}</p>
                                                    )}
                                                </td>
                                                <td className="p-4 text-text-secondary">
                                                    {getDeclarantLabel(versement, inscription)}
                                                </td>
                                                <td className="p-4 text-text-secondary text-xs">
                                                    {versement.statut === "validé" ? (
                                                        <>
                                                            <p>{formatDateTime(versement.date_reception)}</p>
                                                            <p>{versement.recu_par ? getUserLabel(versement.recu_par) : "—"}</p>
                                                        </>
                                                    ) : (
                                                        "—"
                                                    )}
                                                </td>
                                                <td className="p-4 text-right">
                                                    <div className="inline-flex items-center justify-end gap-2">
                                                        {versement.statut !== "refuse" && (
                                                            <Button
                                                                variant="outline"
                                                                size="sm"
                                                                className="gap-1.5"
                                                                onClick={() => openEditMontant(versement)}
                                                                title="Modifier le montant avec traçabilité"
                                                            >
                                                                <Pencil className="h-3.5 w-3.5" />
                                                                Modifier
                                                            </Button>
                                                        )}
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            onClick={() => openDossier(versement)}
                                                        >
                                                            Dossier
                                                        </Button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                    {filteredVersements.length === 0 && (
                                        <tr>
                                            <td colSpan={8} className="p-8 text-center text-text-secondary">
                                                Aucun versement ne correspond à vos critères.
                                            </td>
                                        </tr>
                                    )}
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
                                        {filteredVersements.length}
                                    </span>{" "}
                                    versements affichés
                                </p>
                            </div>
                        )}
                    </Card>
                </div>
            </div>

            {modalOpen && selectedInscription && (
                <PaymentModal
                    inscription={selectedInscription}
                    paiements={paiements}
                    onClose={() => {
                        setModalOpen(false);
                        setSelectedInscription(null);
                    }}
                    showActions={false}
                />
            )}

            {/* Modal Modification tracée du montant */}
            {editingVersement && (() => {
                const insc = inscriptionById.get(editingVersement.inscription_id);
                const ancien = Number(editingVersement.montant || 0);
                const parsed = Number(newMontant);
                const diff = Number.isFinite(parsed) ? parsed - ancien : 0;
                return (
                    <div
                        className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
                        onClick={() => !savingEdit && setEditingVersement(null)}
                    >
                        <div
                            className="w-full max-w-md rounded-xl bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark shadow-2xl overflow-hidden"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="px-5 py-4 border-b border-border-light dark:border-border-dark flex items-center justify-between">
                                <div>
                                    <h2 className="text-base font-bold text-text-main dark:text-white">
                                        Modifier le montant du versement
                                    </h2>
                                    <p className="text-xs text-text-secondary mt-0.5">
                                        {insc ? `${insc.reference_id || ""} · ${insc.nom} ${insc.prenom}` : "Versement"}
                                    </p>
                                </div>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    disabled={savingEdit}
                                    onClick={() => setEditingVersement(null)}
                                >
                                    <X className="h-4 w-4" />
                                </Button>
                            </div>
                            <form onSubmit={handleSaveMontant} className="p-5 space-y-4">
                                <div className="rounded-lg bg-gray-50 dark:bg-gray-800/60 p-3 flex items-center justify-between text-sm">
                                    <span className="text-text-secondary">Montant actuel</span>
                                    <strong className="text-text-main dark:text-white">{formatMontant(ancien)}</strong>
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-sm font-medium text-text-main dark:text-white block">
                                        Nouveau montant (FCFA)
                                    </label>
                                    <Input
                                        type="number"
                                        min="0"
                                        max="100000"
                                        step="1"
                                        required
                                        disabled={savingEdit}
                                        value={newMontant}
                                        onChange={(e) => setNewMontant(e.target.value)}
                                        placeholder="Ex. 4000 ou 1 (cas social)"
                                    />
                                    {Number.isFinite(parsed) && diff !== 0 && (
                                        <p className={`text-xs font-semibold ${diff > 0 ? "text-emerald-600" : "text-red-600"}`}>
                                            Écart caisse : {diff > 0 ? "+" : ""}{formatMontant(diff)}
                                        </p>
                                    )}
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-sm font-medium text-text-main dark:text-white block">
                                        Motif de la modification <span className="text-red-500">*</span>
                                    </label>
                                    <Input
                                        type="text"
                                        required
                                        minLength={3}
                                        maxLength={200}
                                        disabled={savingEdit}
                                        value={editMotif}
                                        onChange={(e) => setEditMotif(e.target.value)}
                                        placeholder="Ex. Réconciliation caisse physique / cas social"
                                    />
                                    <p className="text-[11px] text-text-secondary">
                                        Cette modification sera enregistrée dans l&apos;historique d&apos;audit et mettra automatiquement à jour le dossier et toutes les statistiques.
                                    </p>
                                </div>

                                <div className="flex justify-end gap-2 pt-2">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        disabled={savingEdit}
                                        onClick={() => setEditingVersement(null)}
                                    >
                                        Annuler
                                    </Button>
                                    <Button type="submit" disabled={savingEdit}>
                                        {savingEdit ? "Enregistrement..." : "Valider la modification"}
                                    </Button>
                                </div>
                            </form>
                        </div>
                    </div>
                );
            })()}

            {/* Modal Historique d'audit des modifications */}
            {auditOpen && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
                    onClick={() => setAuditOpen(false)}
                >
                    <div
                        className="w-full max-w-4xl max-h-[85vh] flex flex-col rounded-xl bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark shadow-2xl overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="px-5 py-4 border-b border-border-light dark:border-border-dark flex items-center justify-between">
                            <div>
                                <h2 className="text-base font-bold text-text-main dark:text-white flex items-center gap-2">
                                    <History className="h-4 w-4 text-primary" />
                                    Historique des modifications de montants
                                </h2>
                                <p className="text-xs text-text-secondary mt-0.5">
                                    Traçabilité complète des ajustements effectués par la cellule Finance
                                </p>
                            </div>
                            <Button variant="ghost" size="sm" onClick={() => setAuditOpen(false)}>
                                <X className="h-4 w-4" />
                            </Button>
                        </div>
                        <div className="flex-1 overflow-auto">
                            {loadingAudit ? (
                                <p className="p-8 text-center text-sm text-text-secondary">Chargement de l&apos;historique...</p>
                            ) : auditRows.length === 0 ? (
                                <p className="p-8 text-center text-sm text-text-secondary">
                                    Aucune modification de montant enregistrée pour le moment.
                                </p>
                            ) : (
                                <table className="w-full text-left text-sm">
                                    <thead className="sticky top-0 bg-gray-50 dark:bg-gray-800 border-b border-border-light dark:border-border-dark">
                                        <tr>
                                            <th className="p-3 font-semibold">Date</th>
                                            <th className="p-3 font-semibold">Participant</th>
                                            <th className="p-3 font-semibold text-right">Ancien</th>
                                            <th className="p-3 font-semibold text-right">Nouveau</th>
                                            <th className="p-3 font-semibold text-right">Écart</th>
                                            <th className="p-3 font-semibold">Motif</th>
                                            <th className="p-3 font-semibold">Par</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border-light dark:divide-border-dark">
                                        {auditRows.map((row) => (
                                            <tr key={row.id} className="hover:bg-gray-50 dark:hover:bg-white/5">
                                                <td className="p-3 whitespace-nowrap text-xs text-text-secondary">
                                                    {formatDateTime(row.created_at)}
                                                </td>
                                                <td className="p-3">
                                                    <p className="font-medium text-text-main dark:text-white">{row.participant_nom || "—"}</p>
                                                    <p className="text-xs font-mono text-primary">{row.reference_id || "—"}</p>
                                                </td>
                                                <td className="p-3 text-right whitespace-nowrap text-text-secondary">
                                                    {formatMontant(row.ancien_montant)}
                                                </td>
                                                <td className="p-3 text-right whitespace-nowrap font-bold text-text-main dark:text-white">
                                                    {formatMontant(row.nouveau_montant)}
                                                </td>
                                                <td className={`p-3 text-right whitespace-nowrap font-semibold ${Number(row.difference) > 0 ? "text-emerald-600" : "text-red-600"}`}>
                                                    {Number(row.difference) > 0 ? "+" : ""}{formatMontant(row.difference)}
                                                </td>
                                                <td className="p-3 text-xs text-text-main dark:text-gray-200 max-w-xs">
                                                    {row.motif}
                                                </td>
                                                <td className="p-3 text-xs text-text-secondary whitespace-nowrap">
                                                    {row.modifie_par_nom || "—"}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
