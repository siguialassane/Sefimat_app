import { useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import {
    Users,
    UserPlus,
    LogOut as LogOutIcon,
    CalendarDays,
    CheckCircle2,
    Clock,
    RefreshCw,
    ArrowRight,
} from "lucide-react";
import { isToday, isThisWeek } from "@/components/layout/VisiteursLayout";

function formatHeure(iso) {
    if (!iso) return "—";
    return new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

export function VisiteursDashboard() {
    const { visiteurs, loading, refresh, markSortie } = useOutletContext();
    const [busyId, setBusyId] = useState(null);

    const stats = useMemo(() => {
        const today = visiteurs.filter((v) => isToday(v.heure_entree));
        const week = visiteurs.filter((v) => isThisWeek(v.heure_entree));

        const presentsNow = visiteurs.filter((v) => !v.heure_sortie).length;
        const sortisToday = today.filter((v) => Boolean(v.heure_sortie)).length;

        const todayH = today.filter((v) => v.sexe === "homme").length;
        const todayF = today.filter((v) => v.sexe === "femme").length;

        const weekH = week.filter((v) => v.sexe === "homme").length;
        const weekF = week.filter((v) => v.sexe === "femme").length;

        return {
            todayTotal: today.length,
            presentsNow,
            sortisToday,
            weekTotal: week.length,
            allTotal: visiteurs.length,
            todayH,
            todayF,
            weekH,
            weekF,
            recentToday: today.slice(0, 6),
        };
    }, [visiteurs]);

    const handleSortie = async (visiteur) => {
        setBusyId(visiteur.id);
        try {
            await markSortie(visiteur);
        } finally {
            setBusyId(null);
        }
    };

    const pct = (part, total) => (total > 0 ? Math.round((part / total) * 100) : 0);

    return (
        <div className="h-full flex flex-col">
            {/* Header desktop (même style que SectionDashboard) */}
            <header className="hidden lg:flex items-center justify-between px-8 py-5 bg-surface-light dark:bg-surface-dark border-b border-border-light dark:border-border-dark">
                <div>
                    <h1 className="text-2xl font-bold text-text-main dark:text-white">
                        Tableau de Bord — Visiteurs
                    </h1>
                    <p className="text-sm text-text-secondary mt-0.5">
                        Suivi en direct des entrées, sorties et statistiques par genre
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

            <div className="p-4 sm:p-8 max-w-6xl w-full mx-auto space-y-6">
                {/* Actions rapides mobile */}
                <div className="flex lg:hidden items-center justify-between gap-2">
                    <Link to="/visiteurs/nouveau" className="flex-1">
                        <Button className="w-full gap-2">
                            <UserPlus className="h-4 w-4" />
                            Nouveau visiteur
                        </Button>
                    </Link>
                    <Button variant="outline" size="icon" onClick={refresh} disabled={loading} aria-label="Actualiser">
                        <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                    </Button>
                </div>

                {/* KPIs Aujourd'hui & Semaine */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <Card className="p-5">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-text-secondary">Entrées aujourd'hui</p>
                                <p className="text-3xl font-black text-text-main dark:text-white mt-1">
                                    {stats.todayTotal}
                                </p>
                                <p className="text-xs text-text-secondary mt-1">
                                    {stats.todayH} H • {stats.todayF} F
                                </p>
                            </div>
                            <div className="h-12 w-12 rounded-xl bg-amber-500/15 flex items-center justify-center">
                                <Users className="h-6 w-6 text-amber-600" />
                            </div>
                        </div>
                    </Card>

                    <Card className="p-5">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-text-secondary">Présents sur site</p>
                                <p className="text-3xl font-black text-emerald-600 mt-1">
                                    {stats.presentsNow}
                                </p>
                                <p className="text-xs text-text-secondary mt-1">
                                    Sortie non encore notifiée
                                </p>
                            </div>
                            <div className="h-12 w-12 rounded-xl bg-emerald-500/15 flex items-center justify-center">
                                <Clock className="h-6 w-6 text-emerald-600" />
                            </div>
                        </div>
                    </Card>

                    <Card className="p-5">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-text-secondary">Sortis aujourd'hui</p>
                                <p className="text-3xl font-black text-blue-600 mt-1">
                                    {stats.sortisToday}
                                </p>
                                <p className="text-xs text-text-secondary mt-1">
                                    Visites clôturées du jour
                                </p>
                            </div>
                            <div className="h-12 w-12 rounded-xl bg-blue-500/15 flex items-center justify-center">
                                <CheckCircle2 className="h-6 w-6 text-blue-600" />
                            </div>
                        </div>
                    </Card>

                    <Card className="p-5">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-text-secondary">Cette semaine</p>
                                <p className="text-3xl font-black text-purple-600 mt-1">
                                    {stats.weekTotal}
                                </p>
                                <p className="text-xs text-text-secondary mt-1">
                                    {stats.weekH} H • {stats.weekF} F (total : {stats.allTotal})
                                </p>
                            </div>
                            <div className="h-12 w-12 rounded-xl bg-purple-500/15 flex items-center justify-center">
                                <CalendarDays className="h-6 w-6 text-purple-600" />
                            </div>
                        </div>
                    </Card>
                </div>

                {/* Répartition par Genre (Aujourd'hui & Semaine) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <Card>
                        <CardHeader className="pb-3">
                            <CardTitle className="text-base">Répartition par genre — Aujourd'hui</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div>
                                <div className="flex justify-between text-sm mb-1.5">
                                    <span className="font-medium text-blue-600 dark:text-blue-400">Hommes (H)</span>
                                    <span className="font-semibold text-text-main dark:text-white">
                                        {stats.todayH} ({pct(stats.todayH, stats.todayTotal)} %)
                                    </span>
                                </div>
                                <div className="h-2.5 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
                                    <div
                                        className="h-full bg-blue-500 rounded-full transition-all"
                                        style={{ width: `${pct(stats.todayH, stats.todayTotal)}%` }}
                                    />
                                </div>
                            </div>
                            <div>
                                <div className="flex justify-between text-sm mb-1.5">
                                    <span className="font-medium text-pink-600 dark:text-pink-400">Femmes (F)</span>
                                    <span className="font-semibold text-text-main dark:text-white">
                                        {stats.todayF} ({pct(stats.todayF, stats.todayTotal)} %)
                                    </span>
                                </div>
                                <div className="h-2.5 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
                                    <div
                                        className="h-full bg-pink-500 rounded-full transition-all"
                                        style={{ width: `${pct(stats.todayF, stats.todayTotal)}%` }}
                                    />
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="pb-3">
                            <CardTitle className="text-base">Répartition par genre — Cette semaine</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div>
                                <div className="flex justify-between text-sm mb-1.5">
                                    <span className="font-medium text-blue-600 dark:text-blue-400">Hommes (H)</span>
                                    <span className="font-semibold text-text-main dark:text-white">
                                        {stats.weekH} ({pct(stats.weekH, stats.weekTotal)} %)
                                    </span>
                                </div>
                                <div className="h-2.5 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
                                    <div
                                        className="h-full bg-blue-500 rounded-full transition-all"
                                        style={{ width: `${pct(stats.weekH, stats.weekTotal)}%` }}
                                    />
                                </div>
                            </div>
                            <div>
                                <div className="flex justify-between text-sm mb-1.5">
                                    <span className="font-medium text-pink-600 dark:text-pink-400">Femmes (F)</span>
                                    <span className="font-semibold text-text-main dark:text-white">
                                        {stats.weekF} ({pct(stats.weekF, stats.weekTotal)} %)
                                    </span>
                                </div>
                                <div className="h-2.5 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
                                    <div
                                        className="h-full bg-pink-500 rounded-full transition-all"
                                        style={{ width: `${pct(stats.weekF, stats.weekTotal)}%` }}
                                    />
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </div>

                {/* Derniers visiteurs du jour */}
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between pb-3">
                        <CardTitle className="text-base">Derniers visiteurs d'aujourd'hui</CardTitle>
                        <Link to="/visiteurs/liste">
                            <Button variant="ghost" size="sm" className="gap-1 text-amber-600">
                                Tout voir
                                <ArrowRight className="h-4 w-4" />
                            </Button>
                        </Link>
                    </CardHeader>
                    <CardContent>
                        {loading && !visiteurs.length ? (
                            <p className="text-sm text-text-secondary py-6 text-center">Chargement…</p>
                        ) : stats.recentToday.length === 0 ? (
                            <div className="text-center py-8 space-y-3">
                                <p className="text-sm text-text-secondary">
                                    Aucun visiteur enregistré aujourd'hui pour le moment.
                                </p>
                                <Link to="/visiteurs/nouveau">
                                    <Button size="sm" className="gap-2">
                                        <UserPlus className="h-4 w-4" />
                                        Enregistrer le premier visiteur
                                    </Button>
                                </Link>
                            </div>
                        ) : (
                            <div className="divide-y divide-border-light dark:divide-border-dark">
                                {stats.recentToday.map((v) => (
                                    <div
                                        key={v.id}
                                        className="py-3 flex flex-wrap items-center justify-between gap-3"
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <Badge
                                                className={
                                                    v.sexe === "homme"
                                                        ? "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300"
                                                        : "bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-300"
                                                }
                                            >
                                                {v.sexe === "homme" ? "H" : "F"}
                                            </Badge>
                                            <div className="min-w-0">
                                                <p className="font-semibold text-sm text-text-main dark:text-white truncate">
                                                    {v.nom} {v.prenom}
                                                </p>
                                                <p className="text-xs text-text-secondary">
                                                    {v.contact} • Entrée à {formatHeure(v.heure_entree)}
                                                    {v.heure_sortie ? ` • Sortie à ${formatHeure(v.heure_sortie)}` : ""}
                                                </p>
                                            </div>
                                        </div>
                                        <div>
                                            {v.heure_sortie ? (
                                                <Badge variant="secondary">Sorti</Badge>
                                            ) : (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    className="gap-1.5 text-amber-700 border-amber-300 hover:bg-amber-50 dark:text-amber-300 dark:border-amber-700"
                                                    disabled={busyId === v.id}
                                                    onClick={() => handleSortie(v)}
                                                >
                                                    <LogOutIcon className="h-3.5 w-3.5" />
                                                    {busyId === v.id ? "En cours…" : "Notifier sortie"}
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
