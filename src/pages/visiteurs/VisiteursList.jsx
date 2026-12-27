import { useEffect, useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { TablePagination, usePagination } from "@/components/ui/table-pagination";
import {
    ClipboardList,
    Search,
    UserPlus,
    LogOut as LogOutIcon,
    RefreshCw,
    Phone,
    CheckCircle2,
    Eye,
    X,
    Clock,
} from "lucide-react";
import { isToday, isThisWeek } from "@/components/layout/VisiteursLayout";

const TYPE_META = {
    visiteur: { label: "Visiteur", cls: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300" },
    seminariste: { label: "Séminariste", cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300" },
    co: { label: "CO", cls: "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300" },
    formateur: { label: "Formateur", cls: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-300" },
};

function getTypeMeta(type) {
    return TYPE_META[type] || TYPE_META.visiteur;
}

function formatDateTime(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    return `${d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" })} à ${d.toLocaleTimeString("fr-FR", {
        hour: "2-digit",
        minute: "2-digit",
    })}`;
}

function formatDuree(entree, sortie) {
    if (!entree || !sortie) return "—";
    const totalSec = Math.max(0, Math.floor((new Date(sortie) - new Date(entree)) / 1000));
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    if (h > 0) return `${h}h ${String(m).padStart(2, "0")} min`;
    if (m === 0) return `${s} s`;
    return s > 0 ? `${m} min ${String(s).padStart(2, "0")} s` : `${m} min`;
}

function VisiteurDetailModal({ visiteur, onClose, onSortie, busy }) {
    useEffect(() => {
        if (!visiteur) return;
        const onKey = (e) => {
            if (e.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [visiteur, onClose]);

    if (!visiteur) return null;

    return (
        <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4"
            onClick={onClose}
        >
            <div
                className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="px-5 py-4 border-b border-border-light dark:border-border-dark flex items-center justify-between gap-3">
                    <div className="min-w-0">
                        <h2 className="text-lg font-bold text-text-main dark:text-white truncate">
                            {visiteur.nom} {visiteur.prenom}
                        </h2>
                        <p className="text-xs text-text-secondary">Détails du visiteur</p>
                    </div>
                    <Button variant="ghost" size="icon" onClick={onClose} aria-label="Fermer">
                        <X className="h-5 w-5" />
                    </Button>
                </div>

                <div className="p-5 space-y-3.5 overflow-y-auto text-sm">
                    <div className="flex items-center justify-between py-2 border-b border-border-light dark:border-border-dark">
                        <span className="text-text-secondary">Statut</span>
                        {visiteur.heure_sortie ? (
                            <Badge variant="secondary" className="gap-1">
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                Sorti
                            </Badge>
                        ) : (
                            <Badge className="bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                                Sur site
                            </Badge>
                        )}
                    </div>

                    <div className="flex items-center justify-between py-2 border-b border-border-light dark:border-border-dark">
                        <span className="text-text-secondary">Catégorie</span>
                        <Badge className={getTypeMeta(visiteur.type_visiteur).cls}>
                            {getTypeMeta(visiteur.type_visiteur).label}
                        </Badge>
                    </div>

                    <div className="flex items-center justify-between py-2 border-b border-border-light dark:border-border-dark">
                        <span className="text-text-secondary">Sexe</span>
                        <Badge
                            className={
                                visiteur.sexe === "homme"
                                    ? "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300"
                                    : "bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-300"
                            }
                        >
                            {visiteur.sexe === "homme" ? "Homme (H)" : "Femme (F)"}
                        </Badge>
                    </div>

                    <div className="flex items-center justify-between py-2 border-b border-border-light dark:border-border-dark">
                        <span className="text-text-secondary">Contact</span>
                        <a
                            href={`tel:${visiteur.contact}`}
                            className="inline-flex items-center gap-1.5 font-semibold text-blue-600 dark:text-blue-400"
                        >
                            <Phone className="h-4 w-4" />
                            {visiteur.contact}
                        </a>
                    </div>

                    <div className="flex items-center justify-between py-2 border-b border-border-light dark:border-border-dark">
                        <span className="text-text-secondary inline-flex items-center gap-1.5">
                            <Clock className="h-4 w-4" />
                            Heure d'entrée
                        </span>
                        <span className="font-medium text-text-main dark:text-white">
                            {formatDateTime(visiteur.heure_entree)}
                        </span>
                    </div>

                    <div className="flex items-center justify-between py-2 border-b border-border-light dark:border-border-dark">
                        <span className="text-text-secondary">Heure de sortie</span>
                        <span className="font-medium text-text-main dark:text-white">
                            {visiteur.heure_sortie ? formatDateTime(visiteur.heure_sortie) : "Pas encore sorti"}
                        </span>
                    </div>

                    <div className="flex items-center justify-between py-2 border-b border-border-light dark:border-border-dark">
                        <span className="text-text-secondary">Durée</span>
                        <span className="font-semibold text-text-main dark:text-white">
                            {formatDuree(visiteur.heure_entree, visiteur.heure_sortie)}
                        </span>
                    </div>

                    {visiteur.motif && (
                        <div className="pt-1">
                            <span className="text-text-secondary block mb-1">Motif / Observation</span>
                            <p className="p-3 rounded-lg bg-gray-50 dark:bg-gray-800/60 text-text-main dark:text-white">
                                {visiteur.motif}
                            </p>
                        </div>
                    )}
                </div>

                <div className="p-4 border-t border-border-light dark:border-border-dark flex items-center gap-2">
                    {!visiteur.heure_sortie && (
                        <Button
                            className="flex-1 gap-1.5 bg-amber-600 hover:bg-amber-700 text-white"
                            disabled={busy}
                            onClick={() => onSortie(visiteur)}
                        >
                            <LogOutIcon className="h-4 w-4" />
                            {busy ? "En cours…" : "Notifier la sortie"}
                        </Button>
                    )}
                    <Button variant="outline" className={visiteur.heure_sortie ? "w-full" : ""} onClick={onClose}>
                        Fermer
                    </Button>
                </div>
            </div>
        </div>
    );
}

export function VisiteursList() {
    const { visiteurs, loading, refresh, markSortie } = useOutletContext();
    const [periode, setPeriode] = useState("today"); // today | week | all
    const [statut, setStatut] = useState("all"); // all | present | sorti
    const [sexe, setSexe] = useState("all"); // all | homme | femme
    const [typeFilter, setTypeFilter] = useState("all"); // all | visiteur | seminariste | co | formateur
    const [search, setSearch] = useState("");
    const [busyId, setBusyId] = useState(null);
    const [selectedId, setSelectedId] = useState(null);

    const selectedVisiteur = useMemo(
        () => (selectedId ? visiteurs.find((v) => v.id === selectedId) || null : null),
        [visiteurs, selectedId]
    );

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return visiteurs.filter((v) => {
            if (periode === "today" && !isToday(v.heure_entree)) return false;
            if (periode === "week" && !isThisWeek(v.heure_entree)) return false;
            if (statut === "present" && v.heure_sortie) return false;
            if (statut === "sorti" && !v.heure_sortie) return false;
            if (sexe !== "all" && v.sexe !== sexe) return false;
            if (typeFilter !== "all" && (v.type_visiteur || "visiteur") !== typeFilter) return false;
            if (q) {
                const hay = `${v.nom || ""} ${v.prenom || ""} ${v.contact || ""} ${v.motif || ""}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [visiteurs, periode, statut, sexe, typeFilter, search]);

    const pagination = usePagination(filtered, 15);

    const handleSortie = async (visiteur) => {
        setBusyId(visiteur.id);
        try {
            await markSortie(visiteur);
        } finally {
            setBusyId(null);
        }
    };

    return (
        <div className="h-full flex flex-col">
            <header className="hidden lg:flex items-center justify-between px-8 py-5 bg-surface-light dark:bg-surface-dark border-b border-border-light dark:border-border-dark">
                <div>
                    <h1 className="text-2xl font-bold text-text-main dark:text-white flex items-center gap-2">
                        <ClipboardList className="h-6 w-6 text-amber-600" />
                        Liste des Visiteurs & Sorties
                    </h1>
                    <p className="text-sm text-text-secondary mt-0.5">
                        {filtered.length} visiteur{filtered.length > 1 ? "s" : ""} affiché{filtered.length > 1 ? "s" : ""}
                    </p>
                </div>
                <div className="flex items-center gap-3">
                    <Button variant="outline" size="sm" className="gap-2" onClick={refresh} disabled={loading}>
                        <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                        Actualiser
                    </Button>
                    <Link to="/visiteurs/nouveau">
                        <Button size="sm" className="gap-2">
                            <UserPlus className="h-4 w-4" />
                            Nouveau visiteur
                        </Button>
                    </Link>
                    <ThemeToggle />
                </div>
            </header>

            <div className="p-4 sm:p-8 max-w-4xl w-full mx-auto space-y-5">
                {/* Filtres */}
                <Card className="p-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                        <div className="relative">
                            <Search className="h-4 w-4 text-text-secondary absolute left-3 top-1/2 -translate-y-1/2" />
                            <Input
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Rechercher nom, contact…"
                                className="pl-9"
                            />
                        </div>
                        <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                            <option value="all">Toutes catégories</option>
                            <option value="visiteur">Visiteur</option>
                            <option value="seminariste">Séminariste</option>
                            <option value="co">CO</option>
                            <option value="formateur">Formateur</option>
                        </Select>
                        <Select value={periode} onChange={(e) => setPeriode(e.target.value)}>
                            <option value="today">Aujourd'hui</option>
                            <option value="week">Cette semaine</option>
                            <option value="all">Tout l'historique</option>
                        </Select>
                        <Select value={statut} onChange={(e) => setStatut(e.target.value)}>
                            <option value="all">Tous les statuts</option>
                            <option value="present">Présents sur site</option>
                            <option value="sorti">Déjà sortis</option>
                        </Select>
                        <Select value={sexe} onChange={(e) => setSexe(e.target.value)}>
                            <option value="all">Tous les genres (H / F)</option>
                            <option value="homme">Hommes (H)</option>
                            <option value="femme">Femmes (F)</option>
                        </Select>
                    </div>
                </Card>

                {/* Liste compacte (sans scroll horizontal sur mobile) */}
                <Card className="overflow-hidden">
                    {loading && !visiteurs.length ? (
                        <div className="py-12 text-center text-sm text-text-secondary">
                            Chargement des visiteurs…
                        </div>
                    ) : filtered.length === 0 ? (
                        <div className="py-12 text-center space-y-3">
                            <p className="text-sm text-text-secondary">
                                Aucun visiteur ne correspond à ces filtres.
                            </p>
                            <Link to="/visiteurs/nouveau">
                                <Button size="sm" className="gap-2">
                                    <UserPlus className="h-4 w-4" />
                                    Enregistrer un visiteur
                                </Button>
                            </Link>
                        </div>
                    ) : (
                        <>
                            <div className="divide-y divide-border-light dark:divide-border-dark">
                                {pagination.pageItems.map((v) => (
                                    <div
                                        key={v.id}
                                        className="px-4 py-3.5 flex items-center justify-between gap-2.5 hover:bg-gray-50 dark:hover:bg-white/5"
                                    >
                                        <p className="font-semibold text-sm sm:text-base text-text-main dark:text-white truncate min-w-0 flex-1">
                                            {v.nom} {v.prenom}
                                        </p>

                                        <div className="flex items-center gap-2 shrink-0">
                                            <Button
                                                size="sm"
                                                className="gap-1.5 bg-blue-600 hover:bg-blue-700 text-white px-3"
                                                onClick={() => setSelectedId(v.id)}
                                            >
                                                <Eye className="h-3.5 w-3.5" />
                                                Détail
                                            </Button>

                                            {v.heure_sortie ? (
                                                <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                                    Sorti
                                                </span>
                                            ) : (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    className="gap-1.5 text-amber-700 border-amber-300 hover:bg-amber-50 dark:text-amber-300 dark:border-amber-700 px-3"
                                                    disabled={busyId === v.id}
                                                    onClick={() => handleSortie(v)}
                                                >
                                                    <LogOutIcon className="h-3.5 w-3.5" />
                                                    {busyId === v.id ? "…" : "Sortie"}
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <TablePagination
                                page={pagination.page}
                                totalPages={pagination.totalPages}
                                totalItems={pagination.totalItems}
                                startIndex={pagination.startIndex}
                                endIndex={pagination.endIndex}
                                onPageChange={pagination.setPage}
                            />
                        </>
                    )}
                </Card>
            </div>

            <VisiteurDetailModal
                visiteur={selectedVisiteur}
                onClose={() => setSelectedId(null)}
                onSortie={handleSortie}
                busy={selectedVisiteur ? busyId === selectedVisiteur.id : false}
            />
        </div>
    );
}
