import { useState, useMemo, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
    Users,
    CheckCircle,
    Clock,
    Download,
    Search,
    Filter,
    MoreVertical,
    ChevronLeft,
    ChevronRight,
    Building,
    BookOpen,
    RefreshCw,
} from "lucide-react";
import { useData } from "@/contexts";
import { isInSecretariatScope } from "@/lib/secretariat";
import { notify } from "@/components/ui/toast";

export function Dashboard() {
    // Utiliser le DataContext global au lieu de charger localement
    const { 
        inscriptions, 
        dortoirs,
        chefsQuartier, 
        loading, 
        lastUpdate, 
        refresh 
    } = useData();
    
    const [searchTerm, setSearchTerm] = useState("");
    const [refreshing, setRefreshing] = useState(false);

    const visibleInscriptions = useMemo(() => {
        return inscriptions.filter(isInSecretariatScope);
    }, [inscriptions]);

    const visibleStats = useMemo(() => {
        const total = visibleInscriptions.length;
        const pepinieres = visibleInscriptions.filter(i => i.est_pepiniere === true).length;
        return {
            totalInscriptions: total,
            inscriptionsValidees: visibleInscriptions.filter((i) => i?.statut === "valide").length,
            inscriptionsEnAttente: visibleInscriptions.filter((i) => i?.statut === "en_attente").length,
            hommes: visibleInscriptions.filter((i) => i?.sexe === "homme").length,
            femmes: visibleInscriptions.filter((i) => i?.sexe === "femme").length,
            pepinieres,
            autresParticipants: total - pepinieres,
        };
    }, [visibleInscriptions]);

    // Calculer les statistiques dérivées depuis le DataContext
    const dashboardStats = useMemo(() => {
        return [
            {
                title: "Total Inscriptions",
                value: visibleStats.totalInscriptions.toString(),
                icon: Users,
                iconBg: "bg-blue-50 dark:bg-blue-900/20",
                iconColor: "text-blue-600 dark:text-blue-400",
            },
            {
                title: "Validées",
                value: visibleStats.inscriptionsValidees.toString(),
                icon: CheckCircle,
                iconBg: "bg-green-50 dark:bg-green-900/20",
                iconColor: "text-green-600 dark:text-green-400",
            },
            {
                title: "En attente",
                value: visibleStats.inscriptionsEnAttente.toString(),
                icon: Clock,
                iconBg: "bg-amber-50 dark:bg-amber-900/20",
                iconColor: "text-amber-600 dark:text-amber-400",
            },
        ];
    }, [visibleStats]);

    // Calculer les données démographiques depuis le DataContext
    const demographics = useMemo(() => {
        const total = visibleInscriptions.length;
        const niveauCounts = visibleInscriptions.reduce((acc, i) => {
            acc[i.niveau_etude] = (acc[i.niveau_etude] || 0) + 1;
            return acc;
        }, {});

        return {
            hommesPercent: total > 0 ? Math.round((visibleStats.hommes / total) * 100) : 0,
            femmesPercent: total > 0 ? Math.round((visibleStats.femmes / total) * 100) : 0,
            total,
            niveauPercent: {
                primaire: total > 0 ? Math.round(((niveauCounts.primaire || 0) / total) * 100) : 0,
                secondaire: total > 0 ? Math.round(((niveauCounts.secondaire || 0) / total) * 100) : 0,
                superieur: total > 0 ? Math.round(((niveauCounts.superieur || 0) / total) * 100) : 0,
            }
        };
    }, [visibleInscriptions, visibleStats]);

    // Calculer les données des leaders depuis le DataContext
    const leadersData = useMemo(() => {
        if (!chefsQuartier.length) return [];
        
        return chefsQuartier.map(chef => {
            const chefInscriptions = visibleInscriptions.filter(i => i.chef_quartier_id === chef.id);
            const totalChef = chefInscriptions.length;
            const validated = chefInscriptions.filter(i => i.statut === 'valide').length;
            const pending = chefInscriptions.filter(i => i.statut === 'en_attente').length;
            const progress = totalChef > 0 ? Math.round((validated / totalChef) * 100) : 0;

            return {
                id: chef.id,
                name: chef.nom_complet,
                zone: chef.zone,
                total: totalChef,
                validated,
                pending,
                progress,
                avatar: chef.nom_complet.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase(),
            };
        }).sort((a, b) => b.total - a.total);
    }, [chefsQuartier, visibleInscriptions]);

    const dortoirStats = useMemo(() => {
        if (!dortoirs.length) return [];

        return dortoirs.map((dortoir) => {
            const nombreInscrits = visibleInscriptions.filter((i) => i.dortoir_id === dortoir.id).length;
            const capacite = Number(dortoir.capacite) || 0;
            const placesDisponibles = Math.max(capacite - nombreInscrits, 0);
            const tauxRemplissage = capacite > 0 ? Math.round((nombreInscrits / capacite) * 100) : 0;

            return {
                id: dortoir.id,
                nom: dortoir.nom,
                capacite,
                nombre_inscrits: nombreInscrits,
                places_disponibles: placesDisponibles,
                taux_remplissage: tauxRemplissage,
            };
        });
    }, [dortoirs, visibleInscriptions]);

    const niveauFormationStats = useMemo(() => {
        const counts = {
            debutant: 0,
            normal: 0,
            superieur: 0,
        };

        visibleInscriptions.forEach((inscription) => {
            const niveau = inscription?.niveau_formation;
            if (niveau && Object.prototype.hasOwnProperty.call(counts, niveau)) {
                counts[niveau] += 1;
            }
        });

        const total = visibleInscriptions.length;

        return Object.entries(counts)
            .map(([niveau_formation, nombre_inscrits]) => ({
                niveau_formation,
                nombre_inscrits,
                pourcentage: total > 0 ? Math.round((nombre_inscrits / total) * 100) : 0,
            }));
    }, [visibleInscriptions]);

    // Fonction de rafraîchissement
    const handleRefresh = useCallback(async () => {
        setRefreshing(true);
        try {
            await refresh();
            notify.success("Tableau de bord actualisé.", { title: "Actualisation réussie" });
        } catch (error) {
            console.error("Erreur actualisation dashboard:", error);
            notify.error("Impossible d'actualiser le tableau de bord", { title: "Actualisation impossible" });
        } finally {
            setRefreshing(false);
        }
    }, [refresh]);

    const isLoading = loading || refreshing;

    return (
        <div className="p-4 md:p-8 max-w-7xl mx-auto w-full flex flex-col gap-8">
            {/* Page Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex flex-col gap-1">
                    <h1 className="text-2xl md:text-3xl font-black tracking-tight text-text-main dark:text-white">
                        Tableau de bord
                    </h1>
                    <p className="text-text-secondary dark:text-gray-400 text-sm md:text-base">
                        Bienvenue, Administrateur. Voici les dernières statistiques.
                    </p>
                </div>
                <div className="flex items-center gap-3">
                    <span className="hidden md:block text-sm text-text-secondary dark:text-gray-400 bg-white dark:bg-white/5 px-3 py-2 rounded-lg border border-border-light dark:border-border-dark">
                        {lastUpdate 
                            ? `Mise à jour : ${lastUpdate.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
                            : 'Chargement...'
                        }
                    </span>
                    <Button
                        variant="outline"
                        onClick={handleRefresh}
                        disabled={isLoading}
                        className="gap-2"
                    >
                        <RefreshCw className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} />
                        Actualiser
                    </Button>
                    <Button
                        className="gap-2"
                        onClick={() => notify.info("Export du dashboard bientôt disponible.", { title: "Fonction en préparation" })}
                    >
                        <Download className="h-4 w-4" />
                        Exporter
                    </Button>
                </div>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {isLoading ? (
                    Array.from({ length: 3 }).map((_, index) => (
                        <Card key={index} className="p-5 flex flex-col gap-4 animate-pulse">
                            <div className="flex justify-between items-start">
                                <div className="h-10 w-10 bg-gray-200 dark:bg-gray-700 rounded-lg" />
                            </div>
                            <div>
                                <div className="h-4 w-24 bg-gray-200 dark:bg-gray-700 rounded mb-2" />
                                <div className="h-8 w-16 bg-gray-200 dark:bg-gray-700 rounded" />
                            </div>
                        </Card>
                    ))
                ) : (
                    dashboardStats.map((stat, index) => (
                        <Card
                            key={index}
                            className="p-5 flex flex-col justify-between gap-4 hover:border-primary/50 transition-colors group"
                        >
                            <div className="flex justify-between items-start">
                                <div className={`p-2 rounded-lg ${stat.iconBg}`}>
                                    <stat.icon className={`h-5 w-5 ${stat.iconColor}`} />
                                </div>
                            </div>
                            <div>
                                <p className="text-text-secondary dark:text-gray-400 text-sm font-medium">
                                    {stat.title}
                                </p>
                                <p className="text-2xl font-bold text-text-main dark:text-white mt-1">
                                    {stat.value}
                                </p>
                            </div>
                        </Card>
                    ))
                )}
            </div>

            {/* Demographics Section */}
            <Card className="p-6 flex flex-col gap-6">
                <div>
                    <CardTitle>Démographiques</CardTitle>
                    <CardDescription>Répartition par genre et niveau d'étude</CardDescription>
                </div>

                {isLoading ? (
                    <div className="flex flex-col gap-4 animate-pulse">
                        <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded" />
                        <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-3/4" />
                    </div>
                ) : (
                    <>
                        {/* Gender Distribution */}
                        <div className="flex flex-col gap-2">
                            <div className="flex justify-between text-sm mb-1">
                                <span className="font-medium text-text-main dark:text-gray-300">Ratio par genre</span>
                                <span className="text-text-secondary text-xs">Total: {demographics.total}</span>
                            </div>
                            <div className="flex h-4 w-full rounded-full overflow-hidden bg-gray-100 dark:bg-white/10">
                                <div className="bg-blue-500 h-full" style={{ width: `${demographics.hommesPercent}%` }} />
                                <div className="bg-pink-400 h-full" style={{ width: `${demographics.femmesPercent}%` }} />
                            </div>
                            <div className="flex justify-between text-xs mt-1">
                                <div className="flex items-center gap-1.5">
                                    <div className="w-2 h-2 rounded-full bg-blue-500" />
                                    <span className="text-text-secondary dark:text-gray-400">
                                        Hommes : {visibleStats.hommes} ({demographics.hommesPercent}%)
                                    </span>
                                </div>
                                <div className="flex items-center gap-1.5">
                                    <div className="w-2 h-2 rounded-full bg-pink-400" />
                                    <span className="text-text-secondary dark:text-gray-400">
                                        Femmes : {visibleStats.femmes} ({demographics.femmesPercent}%)
                                    </span>
                                </div>
                            </div>
                            {visibleStats.hommes + visibleStats.femmes < demographics.total && (
                                <p className="text-xs text-text-secondary">Genre non renseigné : {demographics.total - visibleStats.hommes - visibleStats.femmes}</p>
                            )}
                        </div>

                        <div className="flex flex-col gap-3 pt-4 border-t border-border-light dark:border-border-dark">
                            <div className="flex justify-between items-center gap-2">
                                <span className="font-medium text-sm text-text-main dark:text-gray-300">Pépinières et autres participants</span>
                                <span className="text-xs text-text-secondary">Total : {demographics.total}</span>
                            </div>
                            <div className="flex h-4 w-full rounded-full overflow-hidden bg-gray-100 dark:bg-white/10" aria-hidden="true">
                                <div className="bg-emerald-500 h-full" style={{ width: `${demographics.total ? visibleStats.pepinieres / demographics.total * 100 : 0}%` }} />
                                <div className="bg-violet-500 h-full" style={{ width: `${demographics.total ? visibleStats.autresParticipants / demographics.total * 100 : 0}%` }} />
                            </div>
                            <div className="flex flex-wrap justify-between gap-2 text-xs text-text-secondary dark:text-gray-400">
                                <span>Pépinières : {visibleStats.pepinieres} ({demographics.total ? Math.round(visibleStats.pepinieres / demographics.total * 100) : 0}%)</span>
                                <span>Non-pépinières : {visibleStats.autresParticipants} ({demographics.total ? Math.round(visibleStats.autresParticipants / demographics.total * 100) : 0}%)</span>
                            </div>
                        </div>

                        {/* Education Distribution */}
                        <div className="flex flex-col gap-3 pt-4 border-t border-border-light dark:border-border-dark">
                            <span className="font-medium text-sm text-text-main dark:text-gray-300 mb-1">
                                Niveau d'étude
                            </span>
                            {[
                                { label: "Primaire", value: demographics.niveauPercent.primaire },
                                { label: "Secondaire", value: demographics.niveauPercent.secondaire },
                                { label: "Universitaire", value: demographics.niveauPercent.superieur },
                            ].map((item) => (
                                <div key={item.label} className="grid grid-cols-[auto_1fr_auto] gap-3 items-center">
                                    <span className="text-xs font-medium text-text-secondary w-20">{item.label}</span>
                                    <div className="h-2 bg-gray-100 dark:bg-white/10 rounded-full overflow-hidden">
                                        <div
                                            className="h-full bg-primary rounded-full"
                                            style={{ width: `${item.value}%` }}
                                        />
                                    </div>
                                    <span className="text-xs font-bold text-text-main dark:text-white">
                                        {item.value}%
                                    </span>
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </Card>

            {/* Statistiques Dortoirs et Niveaux de Formation */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Occupation des Dortoirs */}
                <Card className="p-6 flex flex-col gap-6">
                    <div>
                        <div className="flex items-center gap-2 mb-1">
                            <Building className="w-5 h-5 text-primary" />
                            <CardTitle>Occupation des Dortoirs</CardTitle>
                        </div>
                        <CardDescription>Répartition des participants par salle</CardDescription>
                    </div>

                    {isLoading ? (
                        <div className="flex flex-col gap-4 animate-pulse">
                            <div className="h-20 bg-gray-200 dark:bg-gray-700 rounded" />
                            <div className="h-20 bg-gray-200 dark:bg-gray-700 rounded" />
                        </div>
                    ) : dortoirStats.length > 0 ? (
                        <div className="grid grid-cols-1 gap-3">
                            {dortoirStats.map(stat => {
                                const tauxNum = parseFloat(stat.taux_remplissage);
                                return (
                                    <div key={stat.id} className="p-4 bg-gray-50 dark:bg-white/5 rounded-lg border border-border-light dark:border-border-dark">
                                        <div className="flex items-center justify-between mb-2">
                                            <span className="font-semibold text-text-main dark:text-white">{stat.nom}</span>
                                            <Badge variant={tauxNum >= 90 ? "destructive" : tauxNum >= 70 ? "warning" : "success"}>
                                                {stat.taux_remplissage}%
                                            </Badge>
                                        </div>
                                        <div className="flex items-center justify-between text-sm text-text-secondary dark:text-gray-400 mb-2">
                                            <span>{stat.nombre_inscrits} / {stat.capacite} places</span>
                                            <span className="font-medium">{stat.places_disponibles} disponibles</span>
                                        </div>
                                        <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2 overflow-hidden">
                                            <div
                                                className={`h-full rounded-full transition-all ${
                                                    tauxNum >= 90 ? 'bg-red-500' :
                                                    tauxNum >= 70 ? 'bg-orange-500' :
                                                    'bg-emerald-500'
                                                }`}
                                                style={{ width: `${Math.min(tauxNum, 100)}%` }}
                                            />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 gap-3">
                            <div className="p-4 rounded-lg border border-dashed border-border-light dark:border-border-dark text-center text-sm text-text-secondary">
                                0 dortoir configuré
                            </div>
                        </div>
                    )}
                </Card>

                {/* Niveaux de Formation */}
                <Card className="p-6 flex flex-col gap-6">
                    <div>
                        <div className="flex items-center gap-2 mb-1">
                            <BookOpen className="w-5 h-5 text-primary" />
                            <CardTitle>Niveaux de Formation</CardTitle>
                        </div>
                        <CardDescription>Répartition par niveau de connaissance</CardDescription>
                    </div>

                    {isLoading ? (
                        <div className="flex flex-col gap-4 animate-pulse">
                            <div className="h-20 bg-gray-200 dark:bg-gray-700 rounded" />
                            <div className="h-20 bg-gray-200 dark:bg-gray-700 rounded" />
                        </div>
                    ) : (
                        <div className="flex flex-col gap-4">
                            {niveauFormationStats.map(stat => {
                                const niveauLabels = {
                                    debutant: "Débutant",
                                    normal: "Normal",
                                    superieur: "Supérieur"
                                };
                                const niveauColors = {
                                    debutant: "bg-blue-500",
                                    normal: "bg-purple-500",
                                    superieur: "bg-amber-500"
                                };

                                return (
                                    <div key={stat.niveau_formation} className="flex flex-col gap-2">
                                        <div className="flex items-center justify-between">
                                            <span className="text-sm font-medium text-text-main dark:text-white">
                                                {niveauLabels[stat.niveau_formation]}
                                            </span>
                                            <div className="flex items-center gap-2">
                                                <span className="text-lg font-bold text-primary">{stat.nombre_inscrits}</span>
                                                <span className="text-xs text-text-secondary">({stat.pourcentage}%)</span>
                                            </div>
                                        </div>
                                        <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2.5 overflow-hidden">
                                            <div
                                                className={`h-full rounded-full ${niveauColors[stat.niveau_formation]}`}
                                                style={{ width: `${stat.pourcentage}%` }}
                                            />
                                        </div>
                                    </div>
                                );
                            })}

                            {/* Total */}
                            <div className="pt-4 border-t border-border-light dark:border-border-dark">
                                <div className="flex items-center justify-between">
                                    <span className="font-semibold text-text-main dark:text-white">Total Affectés</span>
                                    <span className="text-2xl font-bold text-primary">
                                        {niveauFormationStats.reduce((acc, curr) => acc + curr.nombre_inscrits, 0)}
                                    </span>
                                </div>
                            </div>
                        </div>
                    )}
                </Card>
            </div>

            {/* Neighborhood Leaders Table */}
            <Card className="overflow-hidden">
                <div className="p-6 border-b border-border-light dark:border-border-dark flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <CardTitle>Performance des présidents de section</CardTitle>
                        <CardDescription>Détails des inscriptions par zone</CardDescription>
                    </div>
                    <div className="flex gap-2">
                        <div className="relative">
                            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-text-secondary" />
                            <Input
                                placeholder="Rechercher..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="pl-9 h-10 w-full sm:w-64"
                            />
                        </div>
                        <Button variant="outline" size="icon" className="h-10 w-10">
                            <Filter className="h-4 w-4" />
                        </Button>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-gray-50 dark:bg-white/5 text-text-secondary dark:text-gray-400 font-semibold uppercase text-xs tracking-wider">
                            <tr>
                                <th className="px-6 py-4">Président de section</th>
                                <th className="px-6 py-4">Zone</th>
                                <th className="px-6 py-4 text-center">Total</th>
                                <th className="px-6 py-4 text-center">Validées</th>
                                <th className="px-6 py-4 text-center">En attente</th>
                                <th className="px-6 py-4 text-center">Progression</th>
                                <th className="px-6 py-4 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border-light dark:divide-border-dark">
                            {leadersData
                                .filter(leader => 
                                    !searchTerm || 
                                    leader.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                                    leader.zone.toLowerCase().includes(searchTerm.toLowerCase())
                                )
                                .map((leader) => (
                                <tr
                                    key={leader.id}
                                    className="hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
                                >
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-3">
                                            <div className="h-8 w-8 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold text-xs">
                                                {leader.avatar}
                                            </div>
                                            <div className="flex flex-col">
                                                <span className="font-medium text-text-main dark:text-white">
                                                    {leader.name}
                                                </span>
                                                <span className="text-xs text-text-secondary">ID: #LDR-00{leader.id}</span>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-text-secondary dark:text-gray-300">{leader.zone}</td>
                                    <td className="px-6 py-4 text-center font-bold text-text-main dark:text-white">
                                        {leader.total}
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        <Badge variant="success">{leader.validated}</Badge>
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        <Badge variant="warning">{leader.pending}</Badge>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="w-24 mx-auto h-1.5 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                                            <div
                                                className={`h-full rounded-full ${leader.progress >= 80 ? "bg-primary" : "bg-amber-500"
                                                    }`}
                                                style={{ width: `${leader.progress}%` }}
                                            />
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <button className="text-text-secondary hover:text-primary transition-colors">
                                            <MoreVertical className="h-5 w-5" />
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {/* Pagination */}
                <div className="p-4 border-t border-border-light dark:border-border-dark flex items-center justify-between">
                    <p className="text-sm text-text-secondary dark:text-gray-400">
                        Affichage de <span className="font-medium text-text-main dark:text-white">1</span> à{" "}
                        <span className="font-medium text-text-main dark:text-white">{leadersData.length}</span> sur{" "}
                        <span className="font-medium text-text-main dark:text-white">{leadersData.length}</span> résultats
                    </p>
                    <div className="flex gap-2">
                        <Button variant="outline" size="sm" disabled>
                            <ChevronLeft className="h-4 w-4 mr-1" />
                            Précédent
                        </Button>
                        <Button variant="outline" size="sm" disabled>
                            Suivant
                            <ChevronRight className="h-4 w-4 ml-1" />
                        </Button>
                    </div>
                </div>
            </Card>
        </div>
    );
}
