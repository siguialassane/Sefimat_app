import { useMemo, useState } from "react";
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
} from "lucide-react";
import { isToday, isThisWeek } from "@/components/layout/VisiteursLayout";

function formatDateTime(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    return `${d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" })} à ${d.toLocaleTimeString("fr-FR", {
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

export function VisiteursList() {
    const { visiteurs, loading, refresh, markSortie } = useOutletContext();
    const [periode, setPeriode] = useState("today"); // today | week | all
    const [statut, setStatut] = useState("all"); // all | present | sorti
    const [sexe, setSexe] = useState("all"); // all | homme | femme
    const [search, setSearch] = useState("");
    const [busyId, setBusyId] = useState(null);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return visiteurs.filter((v) => {
            if (periode === "today" && !isToday(v.heure_entree)) return false;
            if (periode === "week" && !isThisWeek(v.heure_entree)) return false;
            if (statut === "present" && v.heure_sortie) return false;
            if (statut === "sorti" && !v.heure_sortie) return false;
            if (sexe !== "all" && v.sexe !== sexe) return false;
            if (q) {
                const hay = `${v.nom || ""} ${v.prenom || ""} ${v.contact || ""} ${v.motif || ""}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [visiteurs, periode, statut, sexe, search]);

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

            <div className="p-4 sm:p-8 max-w-6xl w-full mx-auto space-y-5">
                {/* Filtres */}
                <Card className="p-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div className="relative">
                            <Search className="h-4 w-4 text-text-secondary absolute left-3 top-1/2 -translate-y-1/2" />
                            <Input
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Rechercher nom, contact…"
                                className="pl-9"
                            />
                        </div>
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

                {/* Tableau */}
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
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <thead className="bg-gray-50 dark:bg-gray-800/50 border-b border-border-light dark:border-border-dark">
                                        <tr>
                                            <th className="p-3.5 font-semibold">Visiteur</th>
                                            <th className="p-3.5 font-semibold text-center">Sexe</th>
                                            <th className="p-3.5 font-semibold">Contact</th>
                                            <th className="p-3.5 font-semibold">Heure d'entrée</th>
                                            <th className="p-3.5 font-semibold">Heure de sortie</th>
                                            <th className="p-3.5 font-semibold text-center">Durée</th>
                                            <th className="p-3.5 font-semibold text-right">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border-light dark:divide-border-dark">
                                        {pagination.pageItems.map((v) => (
                                            <tr key={v.id} className="hover:bg-gray-50 dark:hover:bg-white/5">
                                                <td className="p-3.5">
                                                    <p className="font-semibold text-text-main dark:text-white">
                                                        {v.nom} {v.prenom}
                                                    </p>
                                                    {v.motif && (
                                                        <p className="text-xs text-text-secondary mt-0.5">{v.motif}</p>
                                                    )}
                                                </td>
                                                <td className="p-3.5 text-center">
                                                    <Badge
                                                        className={
                                                            v.sexe === "homme"
                                                                ? "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300"
                                                                : "bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-300"
                                                        }
                                                    >
                                                        {v.sexe === "homme" ? "H" : "F"}
                                                    </Badge>
                                                </td>
                                                <td className="p-3.5 whitespace-nowrap">
                                                    <a
                                                        href={`tel:${v.contact}`}
                                                        className="inline-flex items-center gap-1.5 text-text-secondary hover:text-primary"
                                                    >
                                                        <Phone className="h-3.5 w-3.5" />
                                                        {v.contact}
                                                    </a>
                                                </td>
                                                <td className="p-3.5 whitespace-nowrap font-medium text-text-main dark:text-white">
                                                    {formatDateTime(v.heure_entree)}
                                                </td>
                                                <td className="p-3.5 whitespace-nowrap">
                                                    {v.heure_sortie ? (
                                                        <span className="text-text-secondary">
                                                            {formatDateTime(v.heure_sortie)}
                                                        </span>
                                                    ) : (
                                                        <Badge className="bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                                                            Sur site
                                                        </Badge>
                                                    )}
                                                </td>
                                                <td className="p-3.5 text-center text-xs text-text-secondary whitespace-nowrap">
                                                    {formatDuree(v.heure_entree, v.heure_sortie)}
                                                </td>
                                                <td className="p-3.5 text-right whitespace-nowrap">
                                                    {v.heure_sortie ? (
                                                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600">
                                                            <CheckCircle2 className="h-4 w-4" />
                                                            Sorti
                                                        </span>
                                                    ) : (
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            className="gap-1.5 text-amber-700 border-amber-300 hover:bg-amber-50 dark:text-amber-300 dark:border-amber-700"
                                                            disabled={busyId === v.id}
                                                            onClick={() => handleSortie(v)}
                                                        >
                                                            <LogOutIcon className="h-3.5 w-3.5" />
                                                            {busyId === v.id ? "En cours…" : "Notifier la sortie"}
                                                        </Button>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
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
        </div>
    );
}
