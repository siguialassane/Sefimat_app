/* eslint-disable react-refresh/only-export-components */
import { Outlet, NavLink } from "react-router-dom";
import { useState, useEffect, useCallback, useMemo } from "react";
import { LayoutDashboard, UserPlus, ClipboardList, LogOut, Menu, X } from "lucide-react";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { cn } from "@/lib/utils";
import { supabase } from "@/lib/supabase";
import { notify } from "@/components/ui/toast";

export function isToday(iso) {
    if (!iso) return false;
    const d = new Date(iso);
    const now = new Date();
    return (
        d.getFullYear() === now.getFullYear() &&
        d.getMonth() === now.getMonth() &&
        d.getDate() === now.getDate()
    );
}

export function isThisWeek(iso) {
    if (!iso) return false;
    const d = new Date(iso);
    const now = new Date();
    const startOfWeek = new Date(now);
    const day = now.getDay(); // 0 = dimanche, 1 = lundi...
    const diffToMonday = day === 0 ? 6 : day - 1;
    startOfWeek.setDate(now.getDate() - diffToMonday);
    startOfWeek.setHours(0, 0, 0, 0);
    return d >= startOfWeek;
}

export function VisiteursLayout() {
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [visiteurs, setVisiteurs] = useState([]);
    const [loading, setLoading] = useState(true);

    const loadVisiteurs = useCallback(async (silent = false) => {
        if (!silent) setLoading(true);
        try {
            const { data, error } = await supabase
                .from("visiteurs")
                .select("id, nom, prenom, contact, sexe, type_visiteur, motif, heure_entree, heure_sortie")
                .order("heure_entree", { ascending: false })
                .limit(1000);
            if (error) throw error;
            setVisiteurs(data || []);
        } catch (err) {
            console.error("Erreur chargement visiteurs:", err);
            notify.error(err.message || "Impossible de charger les visiteurs.", { title: "Erreur" });
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        let active = true;
        (async () => {
            try {
                const { data, error } = await supabase
                    .from("visiteurs")
                    .select("id, nom, prenom, contact, sexe, motif, heure_entree, heure_sortie")
                    .order("heure_entree", { ascending: false })
                    .limit(1000);
                if (error) throw error;
                if (active) setVisiteurs(data || []);
            } catch (err) {
                console.error("Erreur chargement visiteurs:", err);
                notify.error(err.message || "Impossible de charger les visiteurs.", { title: "Erreur" });
            } finally {
                if (active) setLoading(false);
            }
        })();
        return () => { active = false; };
    }, []);

    const addVisiteurLocal = useCallback((row) => {
        if (!row) return;
        setVisiteurs((prev) => [row, ...prev.filter((v) => v.id !== row.id)]);
    }, []);

    const markSortie = useCallback(async (visiteur) => {
        if (!visiteur?.id || visiteur.heure_sortie) return false;
        const nowIso = new Date().toISOString();
        const { data, error } = await supabase
            .from("visiteurs")
            .update({ heure_sortie: nowIso })
            .eq("id", visiteur.id)
            .select("id, nom, prenom, contact, sexe, type_visiteur, motif, heure_entree, heure_sortie")
            .single();
        if (error) {
            notify.error(error.message || "Impossible d'enregistrer la sortie.", { title: "Erreur" });
            return false;
        }
        setVisiteurs((prev) => prev.map((v) => (v.id === visiteur.id ? data : v)));
        const heureLabel = new Date(data.heure_sortie).toLocaleTimeString("fr-FR", {
            hour: "2-digit",
            minute: "2-digit",
        });
        notify.success(`Sortie de ${visiteur.nom} ${visiteur.prenom} enregistrée à ${heureLabel}.`, {
            title: "Sortie notifiée",
        });
        return true;
    }, []);

    const summary = useMemo(() => {
        const today = visiteurs.filter((v) => isToday(v.heure_entree));
        const presents = visiteurs.filter((v) => !v.heure_sortie);
        return {
            todayCount: today.length,
            presentsCount: presents.length,
        };
    }, [visiteurs]);

    const menuItems = [
        {
            icon: LayoutDashboard,
            label: "Tableau de Bord",
            path: "/visiteurs/dashboard",
        },
        {
            icon: UserPlus,
            label: "Nouveau Visiteur",
            path: "/visiteurs/nouveau",
        },
        {
            icon: ClipboardList,
            label: "Liste & Sorties",
            path: "/visiteurs/liste",
            badge: summary.presentsCount > 0 ? summary.presentsCount : null,
        },
    ];

    const renderNav = (closeMobile = false) => (
        <nav className="flex-1 p-4 space-y-1">
            {menuItems.map((item) => (
                <NavLink
                    key={item.path}
                    to={item.path}
                    onClick={closeMobile ? () => setMobileMenuOpen(false) : undefined}
                    className={({ isActive }) =>
                        cn(
                            "flex items-center justify-between gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors",
                            isActive
                                ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                                : "text-text-secondary hover:text-text-main dark:hover:text-white hover:bg-gray-100 dark:hover:bg-white/5"
                        )
                    }
                >
                    <span className="flex items-center gap-3">
                        <item.icon className="h-5 w-5" />
                        {item.label}
                    </span>
                    {item.badge !== null && item.badge !== undefined && (
                        <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                            {item.badge}
                        </span>
                    )}
                </NavLink>
            ))}
        </nav>
    );

    return (
        <div className="flex h-screen w-full overflow-hidden bg-background-light dark:bg-background-dark">
            {/* Desktop Sidebar */}
            <aside className="hidden lg:flex flex-col w-64 bg-surface-light dark:bg-surface-dark border-r border-border-light dark:border-border-dark">
                <div className="p-6 border-b border-border-light dark:border-border-dark">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <Logo />
                            <div>
                                <h1 className="font-bold text-lg text-text-main dark:text-white">SEFIMAP</h1>
                                <p className="text-xs text-amber-600 font-medium">Accueil Visiteurs</p>
                            </div>
                        </div>
                        <ThemeToggle />
                    </div>
                </div>

                {/* Encadré état en direct (même style que PresidentLayout) */}
                <div className="p-4 bg-amber-50 dark:bg-amber-900/20 mx-4 mt-4 rounded-lg">
                    <p className="text-xs text-amber-600 font-medium mb-1">Registre des visites</p>
                    <p className="font-bold text-text-main dark:text-white">
                        {summary.presentsCount} présent{summary.presentsCount > 1 ? "s" : ""} sur site
                    </p>
                    <p className="text-sm text-text-secondary">
                        {summary.todayCount} entrée{summary.todayCount > 1 ? "s" : ""} aujourd'hui
                    </p>
                </div>

                {renderNav(false)}

                <div className="p-4 border-t border-border-light dark:border-border-dark">
                    <a
                        href="/inscription"
                        className="flex items-center gap-2 w-full px-4 py-2.5 rounded-lg text-sm font-medium text-text-secondary hover:bg-gray-100 dark:hover:bg-white/5"
                    >
                        <LogOut className="h-4 w-4" />
                        Retour au site public
                    </a>
                </div>
            </aside>

            {/* Mobile Sidebar */}
            {mobileMenuOpen && (
                <>
                    <div
                        className="lg:hidden fixed inset-0 bg-black/50 z-40"
                        onClick={() => setMobileMenuOpen(false)}
                    />
                    <aside className="lg:hidden fixed inset-y-0 left-0 w-64 bg-surface-light dark:bg-surface-dark z-50 flex flex-col">
                        <div className="p-6 border-b border-border-light dark:border-border-dark flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <Logo />
                                <div>
                                    <h1 className="font-bold text-lg text-text-main dark:text-white">SEFIMAP</h1>
                                    <p className="text-xs text-amber-600 font-medium">Accueil Visiteurs</p>
                                </div>
                            </div>
                            <button
                                onClick={() => setMobileMenuOpen(false)}
                                className="text-text-secondary"
                                aria-label="Fermer le menu"
                            >
                                <X className="h-6 w-6" />
                            </button>
                        </div>
                        <div className="p-4 bg-amber-50 dark:bg-amber-900/20 mx-4 mt-4 rounded-lg">
                            <p className="text-xs text-amber-600 font-medium mb-1">Registre des visites</p>
                            <p className="font-bold text-text-main dark:text-white">
                                {summary.presentsCount} présent{summary.presentsCount > 1 ? "s" : ""} sur site
                            </p>
                            <p className="text-sm text-text-secondary">
                                {summary.todayCount} entrée{summary.todayCount > 1 ? "s" : ""} aujourd'hui
                            </p>
                        </div>
                        {renderNav(true)}
                        <div className="p-4 border-t border-border-light dark:border-border-dark">
                            <a
                                href="/inscription"
                                className="flex items-center gap-2 w-full px-4 py-2.5 rounded-lg text-sm font-medium text-text-secondary hover:bg-gray-100 dark:hover:bg-white/5"
                            >
                                <LogOut className="h-4 w-4" />
                                Retour au site public
                            </a>
                        </div>
                    </aside>
                </>
            )}

            {/* Main Content */}
            <main className="flex-1 flex flex-col h-full overflow-hidden">
                <header className="lg:hidden flex items-center justify-between p-4 bg-surface-light dark:bg-surface-dark border-b border-border-light dark:border-border-dark">
                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => setMobileMenuOpen(true)}
                            className="text-text-secondary hover:text-text-main"
                            aria-label="Ouvrir le menu"
                        >
                            <Menu className="h-6 w-6" />
                        </button>
                        <div className="flex items-center gap-2">
                            <Logo className="h-8 w-8" />
                            <div>
                                <span className="font-bold text-sm text-text-main dark:text-white block">
                                    Accueil Visiteurs
                                </span>
                                <span className="text-xs text-text-secondary">
                                    {summary.presentsCount} sur site • {summary.todayCount} aujourd'hui
                                </span>
                            </div>
                        </div>
                    </div>
                    <ThemeToggle />
                </header>

                <div className="flex-1 overflow-y-auto">
                    <Outlet
                        context={{
                            visiteurs,
                            loading,
                            refresh: () => loadVisiteurs(false),
                            addVisiteurLocal,
                            markSortie,
                        }}
                    />
                </div>
            </main>
        </div>
    );
}
