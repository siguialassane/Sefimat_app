import React, { useState, useCallback, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { LazyImage } from '@/components/ui/lazy-image';
import { TablePagination, usePagination } from '@/components/ui/table-pagination';
import { notify } from '@/components/ui/toast';
import { useData } from '@/contexts';
import { sansPepiniereNotes } from "@/lib/scientifique";
import {
    Download,
    FileText,
    Search,
    Users,
    Filter,
    GraduationCap,
    Loader2,
    AlertCircle,
    CheckCircle,
    User,
    RefreshCw,
    FileStack
} from 'lucide-react';

const CLASS_DL_STORAGE_KEY = 'sefimap-bulletins-classes-dl-v1';

function readDownloadedClasses() {
    try {
        const raw = localStorage.getItem(CLASS_DL_STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
    } catch {
        return new Set();
    }
}

function saveDownloadedClasses(set) {
    try {
        localStorage.setItem(CLASS_DL_STORAGE_KEY, JSON.stringify([...set]));
    } catch {
        // ignore storage quota errors
    }
}

function sanitizeFilePart(value) {
    return String(value || 'classe')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'classe';
}

const NIVEAU_ORDER = {
    niveau_1: 1,
    niveau_2: 2,
    niveau_3: 3,
    niveau_superieur: 4,
};

const NIVEAU_TEXT = {
    niveau_1: 'Niveau 1',
    niveau_2: 'Niveau 2',
    niveau_3: 'Niveau 3',
    niveau_superieur: 'Niveau Supérieur',
};

function matchesRankFilter(rank, rawQuery) {
    const q = String(rawQuery || '').trim();
    if (!q) return true;
    if (!rank) return false;
    const rangeMatch = q.match(/^(\d+)\s*[-àa]\s*(\d+)$/i);
    if (rangeMatch) {
        const min = Math.min(Number(rangeMatch[1]), Number(rangeMatch[2]));
        const max = Math.max(Number(rangeMatch[1]), Number(rangeMatch[2]));
        return rank >= min && rank <= max;
    }
    const exact = Number(q);
    if (!Number.isNaN(exact) && exact > 0) {
        return rank === exact;
    }
    return true;
}

export default function GestionBulletins() {
    // Utiliser le DataContext global au lieu de charger localement
    const { 
        notesExamens, 
        loading: dataLoading,
        lastUpdate,
        refresh 
    } = useData();
    
    const [exporting, setExporting] = useState(false);
    const [exportingKey, setExportingKey] = useState(null);
    const [exportProgress, setExportProgress] = useState({ current: 0, total: 0 });
    const [downloadedClasses, setDownloadedClasses] = useState(() => readDownloadedClasses());
    const [searchTerm, setSearchTerm] = useState('');
    const [filtreNiveau, setFiltreNiveau] = useState('');
    const [filtreClasse, setFiltreClasse] = useState('');
    const [filtreRang, setFiltreRang] = useState('');
    const [selectedIds, setSelectedIds] = useState(() => new Set());
    const [refreshing, setRefreshing] = useState(false);

    // Fonction de rafraîchissement
    const handleRefresh = useCallback(async () => {
        setRefreshing(true);
        try {
            await refresh();
            notify.success("Données des bulletins actualisées.", { title: "Actualisation réussie" });
        } catch (error) {
            console.error("Erreur actualisation bulletins:", error);
            notify.error("Impossible d'actualiser les bulletins", { title: "Actualisation impossible" });
        } finally {
            setRefreshing(false);
        }
    }, [refresh]);

    const loading = dataLoading || refreshing;

    // Filtrer les notes avec classe_id assignée
    const notesAvecClasse = useMemo(() => {
        return sansPepiniereNotes(notesExamens).filter(note => note.classe_id !== null);
    }, [notesExamens]);

    // Filtrer les participants avec moyenne calculée (notes complètes)
    const participantsAvecNotes = useMemo(() => {
        return notesAvecClasse.filter(note => note.moyenne !== null);
    }, [notesAvecClasse]);

    // Participants sans notes complètes
    const participantsSansNotes = useMemo(() => {
        return notesAvecClasse.filter(note => note.moyenne === null);
    }, [notesAvecClasse]);

    // Précalculer le rang de chaque participant dans sa classe (Map note.id -> rang numérique)
    const rangParNoteId = useMemo(() => {
        const parClasse = new Map();
        for (const n of participantsAvecNotes) {
            if (!n.classe_id) continue;
            if (!parClasse.has(n.classe_id)) parClasse.set(n.classe_id, []);
            parClasse.get(n.classe_id).push(n);
        }
        const map = new Map();
        for (const list of parClasse.values()) {
            list.sort((a, b) => parseFloat(b.moyenne) - parseFloat(a.moyenne));
            list.forEach((n, idx) => map.set(n.id, idx + 1));
        }
        return map;
    }, [participantsAvecNotes]);

    // Appliquer les filtres (y compris par rang dans la classe)
    const participantsFiltres = useMemo(() => {
        const hasRang = filtreRang.trim() !== '';
        const list = participantsAvecNotes.filter(note => {
            const fullName = `${note.inscription?.nom || ''} ${note.inscription?.prenom || ''}`.toLowerCase();
            const matchSearch = fullName.includes(searchTerm.toLowerCase());
            const matchNiveau = !filtreNiveau || note.classe?.niveau === filtreNiveau;
            const matchClasse = !filtreClasse || String(note.classe_id) === filtreClasse;
            const matchRang = !hasRang || matchesRankFilter(rangParNoteId.get(note.id) || null, filtreRang);
            return matchSearch && matchNiveau && matchClasse && matchRang;
        });
        if (hasRang) {
            return [...list].sort((a, b) => {
                const cA = a.classe?.nom || '';
                const cB = b.classe?.nom || '';
                if (cA !== cB) return cA.localeCompare(cB, 'fr');
                return (rangParNoteId.get(a.id) ?? 9999) - (rangParNoteId.get(b.id) ?? 9999);
            });
        }
        return list;
    }, [participantsAvecNotes, searchTerm, filtreNiveau, filtreClasse, filtreRang, rangParNoteId]);

    // Obtenir l'appréciation selon la moyenne
    const getAppreciation = (moyenne) => {
        if (moyenne >= 18) return { text: 'Excellent', color: '#22C55E' };
        if (moyenne >= 16) return { text: 'Très Bien', color: '#22C55E' };
        if (moyenne >= 14) return { text: 'Bien', color: '#3B82F6' };
        if (moyenne >= 12) return { text: 'Assez Bien', color: '#3B82F6' };
        if (moyenne >= 10) return { text: 'Passable', color: '#F97316' };
        return { text: 'Insuffisant', color: '#EF4444' };
    };

    // Calculer le rang d'un participant dans sa classe
    const calculerRang = useCallback((note, participantsAvecNotes) => {
        // Filtrer les participants de la même classe
        const memeClasse = participantsAvecNotes.filter(n => n.classe_id === note.classe_id);
        // Trier par moyenne décroissante
        const triee = [...memeClasse].sort((a, b) => parseFloat(b.moyenne) - parseFloat(a.moyenne));
        // Trouver le rang
        const rang = triee.findIndex(n => n.id === note.id) + 1;
        // Formater le rang
        if (rang === 1) return '1er/ère';
        return `${rang}ème`;
    }, []);

    // Générer le bulletin depuis le modèle fourni.
    const genererBulletin = useCallback(async (note, allParticipants) => {
        setExporting(true);
        try {
            const { createBulletinPdf } = await import("@/lib/bulletinPdf");
            const rank = calculerRang(note, allParticipants || participantsAvecNotes);
            const appreciation = getAppreciation(Number(note.moyenne)).text;
            const { pdf, photoError } = await createBulletinPdf(note, rank, appreciation);
            const fileName = ("bulletin_" + (note.inscription?.nom || "") + "_" + (note.inscription?.prenom || "") + ".pdf").replace(/\s+/g, "_");
            pdf.save(fileName);
            if (photoError) notify.warning("Le bulletin a été généré, mais la photo n'a pas pu être chargée.");
        } catch (err) {
            console.error("Erreur génération bulletin:", err);
            notify.error("Erreur lors de la génération du bulletin", { title: "Export bulletin impossible" });
        } finally {
            setExporting(false);
        }
    }, [participantsAvecNotes, calculerRang]);
    const pagination = usePagination(participantsFiltres, 15);

    // Sélection manuelle (case à cocher par ligne + téléchargement groupé en 1 PDF)
    const toggleSelect = useCallback((noteId) => {
        setSelectedIds((prev) => {
            const next = new Set(prev);
            if (next.has(noteId)) next.delete(noteId);
            else next.add(noteId);
            return next;
        });
    }, []);

    const pageAllSelected = pagination.pageItems.length > 0 && pagination.pageItems.every((n) => selectedIds.has(n.id));

    const toggleSelectPage = useCallback(() => {
        setSelectedIds((prev) => {
            const next = new Set(prev);
            const allOnPage = pagination.pageItems.every((n) => next.has(n.id));
            if (allOnPage) {
                pagination.pageItems.forEach((n) => next.delete(n.id));
            } else {
                pagination.pageItems.forEach((n) => next.add(n.id));
            }
            return next;
        });
    }, [pagination.pageItems]);

    const selectAllFiltered = useCallback(() => {
        setSelectedIds((prev) => {
            const next = new Set(prev);
            participantsFiltres.forEach((n) => next.add(n.id));
            return next;
        });
    }, [participantsFiltres]);

    const clearSelection = useCallback(() => {
        setSelectedIds(new Set());
    }, []);

    const selectedNotes = useMemo(
        () => participantsAvecNotes.filter((n) => selectedIds.has(n.id)),
        [participantsAvecNotes, selectedIds]
    );

    // Générer un SEUL fichier PDF multi-pages pour un lot de bulletins
    const genererLotBulletinsPdf = useCallback(async (notesList, fileBaseName, key = 'batch', classIdToMark = null) => {
        if (!notesList || notesList.length === 0) {
            notify.warning('Aucun participant avec des notes complètes à exporter', { title: 'Export vide' });
            return;
        }

        setExporting(true);
        setExportingKey(key);
        setExportProgress({ current: 0, total: notesList.length });
        try {
            const { createBulletinsBatchPdf } = await import("@/lib/bulletinPdf");
            // Trier proprement par classe puis par nom et prénom
            const sorted = [...notesList].sort((a, b) => {
                const cA = a.classe?.nom || '';
                const cB = b.classe?.nom || '';
                if (cA !== cB) return cA.localeCompare(cB, 'fr');
                const nA = `${a.inscription?.nom || ''} ${a.inscription?.prenom || ''}`.trim();
                const nB = `${b.inscription?.nom || ''} ${b.inscription?.prenom || ''}`.trim();
                return nA.localeCompare(nB, 'fr');
            });

            const items = sorted.map((note) => ({
                note,
                rank: calculerRang(note, participantsAvecNotes),
                appreciation: getAppreciation(Number(note.moyenne)).text,
            }));

            const { pdf, pageCount, photoErrors } = await createBulletinsBatchPdf(items, (current, total) => {
                setExportProgress({ current, total });
            });

            const fileName = `bulletins_${sanitizeFilePart(fileBaseName)}.pdf`;
            pdf.save(fileName);

            if (classIdToMark !== null) {
                setDownloadedClasses((prev) => {
                    const next = new Set(prev);
                    next.add(String(classIdToMark));
                    saveDownloadedClasses(next);
                    return next;
                });
            }

            if (photoErrors > 0) {
                notify.warning(
                    `PDF généré (${pageCount} pages), mais ${photoErrors} photo(s) n'ont pas pu être chargées.`,
                    { title: 'Export terminé' }
                );
            } else {
                notify.success(
                    `1 fichier PDF contenant ${pageCount} bulletin(s) a été téléchargé.`,
                    { title: 'Export PDF terminé' }
                );
            }
        } catch (err) {
            console.error("Erreur génération lot bulletins:", err);
            notify.error("Erreur lors de la génération du PDF groupé", { title: "Export bulletin impossible" });
        } finally {
            setExporting(false);
            setExportingKey(null);
            setExportProgress({ current: 0, total: 0 });
        }
    }, [participantsAvecNotes, calculerRang]);

    // Liste des participants
    // (section header + barre d'action sélection groupée)
    const genererSelectionBulletins = useCallback(async () => {
        if (selectedNotes.length === 0) {
            notify.warning('Cochez au moins un participant pour télécharger la sélection.', { title: 'Aucune sélection' });
            return;
        }
        await genererLotBulletinsPdf(
            selectedNotes,
            `selection_${selectedNotes.length}_bulletins`,
            'selection'
        );
    }, [selectedNotes, genererLotBulletinsPdf]);

    // Classes uniques pour le filtre et le téléchargement groupé par classe
    const classesUniques = useMemo(() => {
        const byId = new Map();
        notesAvecClasse.forEach(note => {
            if (!note.classe || !note.classe_id) return;
            const idKey = String(note.classe_id);
            if (!byId.has(idKey)) {
                byId.set(idKey, {
                    ...note.classe,
                    total: 0,
                    prets: [],
                    incomplets: 0,
                });
            }
            const entry = byId.get(idKey);
            entry.total += 1;
            if (note.moyenne !== null) {
                entry.prets.push(note);
            } else {
                entry.incomplets += 1;
            }
        });
        return [...byId.values()].sort((a, b) => {
            const oA = NIVEAU_ORDER[a.niveau] || 99;
            const oB = NIVEAU_ORDER[b.niveau] || 99;
            if (oA !== oB) return oA - oB;
            return (a.nom || '').localeCompare(b.nom || '', 'fr');
        });
    }, [notesAvecClasse]);

    // Générer les bulletins du niveau / de la classe sélectionné(e) dans UN SEUL PDF multi-pages.
    const genererTousBulletins = useCallback(async () => {
        if (!filtreNiveau && !filtreClasse) {
            notify.warning('Sélectionnez un niveau ou une classe pour exporter.', { title: 'Filtre requis' });
            return;
        }
        const selectedClasse = filtreClasse
            ? classesUniques.find((c) => String(c.id) === String(filtreClasse))
            : null;
        const label = selectedClasse?.nom || NIVEAU_TEXT[filtreNiveau] || filtreNiveau;
        await genererLotBulletinsPdf(
            participantsFiltres,
            label,
            'header',
            selectedClasse ? selectedClasse.id : null
        );
    }, [filtreNiveau, filtreClasse, classesUniques, participantsFiltres, genererLotBulletinsPdf]);

    if (loading) {
        return (
            <div className="p-4 lg:p-6 flex items-center justify-center min-h-[400px]">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        );
    }

    return (
        <div className="p-4 lg:p-6 space-y-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-text-main dark:text-white">
                        Gestion des Bulletins
                    </h1>
                    <p className="text-text-secondary mt-1">
                        Générer les bulletins de notes des participants
                        {lastUpdate && (
                            <span className="ml-2 text-xs">
                                • Mis à jour: {lastUpdate.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                        )}
                    </p>
                </div>
                <div className="flex gap-2">
                    <Button 
                        variant="outline"
                        onClick={handleRefresh}
                        disabled={refreshing}
                        className="gap-2"
                    >
                        <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
                        Actualiser
                    </Button>
                    <Button 
                        onClick={genererTousBulletins}
                        disabled={exporting || participantsFiltres.length === 0 || (!filtreNiveau && !filtreClasse)}
                        className="gap-2"
                    >
                        {exporting && exportingKey === 'header' ? (
                            <>
                                <Loader2 className="h-4 w-4 animate-spin" />
                                PDF ({exportProgress.current}/{exportProgress.total})
                            </>
                        ) : (
                            <>
                                <Download className="h-4 w-4" />
                                {filtreClasse
                                    ? `PDF Classe (${participantsFiltres.length} p.)`
                                    : filtreNiveau
                                        ? `PDF Niveau (${participantsFiltres.length} p.)`
                                        : 'Exporter PDF (choisir classe/niveau)'}
                            </>
                        )}
                    </Button>
                </div>
            </div>

            {/* Statistiques */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card>
                    <CardContent className="p-4">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-900/30">
                                <Users className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                            </div>
                            <div>
                                <p className="text-sm text-text-secondary">Total participants</p>
                                <p className="text-2xl font-bold text-text-main dark:text-white">
                                    {notesAvecClasse.length}
                                </p>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardContent className="p-4">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-green-100 dark:bg-green-900/30">
                                <CheckCircle className="h-5 w-5 text-green-600 dark:text-green-400" />
                            </div>
                            <div>
                                <p className="text-sm text-text-secondary">Notes complètes</p>
                                <p className="text-2xl font-bold text-text-main dark:text-white">
                                    {participantsAvecNotes.length}
                                </p>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardContent className="p-4">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-orange-100 dark:bg-orange-900/30">
                                <AlertCircle className="h-5 w-5 text-orange-600 dark:text-orange-400" />
                            </div>
                            <div>
                                <p className="text-sm text-text-secondary">Notes incomplètes</p>
                                <p className="text-2xl font-bold text-text-main dark:text-white">
                                    {participantsSansNotes.length}
                                </p>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardContent className="p-4">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-purple-100 dark:bg-purple-900/30">
                                <FileText className="h-5 w-5 text-purple-600 dark:text-purple-400" />
                            </div>
                            <div>
                                <p className="text-sm text-text-secondary">Bulletins à générer</p>
                                <p className="text-2xl font-bold text-text-main dark:text-white">
                                    {participantsFiltres.length}
                                </p>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Téléchargement groupé par classe (1 seul PDF multi-pages par classe) */}
            {classesUniques.length > 0 && (
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                            <FileStack className="h-5 w-5 text-primary" />
                            Téléchargement groupé par classe (1 PDF multi-pages)
                        </CardTitle>
                        <p className="text-xs sm:text-sm text-text-secondary">
                            Cliquez sur une classe pour télécharger un seul fichier PDF contenant tous les bulletins prêts de cette classe (1 bulletin par page).
                        </p>
                    </CardHeader>
                    <CardContent>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            {classesUniques.map((classe) => {
                                const isThisExporting = exporting && exportingKey === `classe-${classe.id}`;
                                const isDownloaded = downloadedClasses.has(String(classe.id));
                                const readyCount = classe.prets.length;
                                const badgeVariant =
                                    classe.niveau === 'niveau_superieur' ? 'success' :
                                    classe.niveau === 'niveau_3' ? 'default' :
                                    classe.niveau === 'niveau_2' ? 'warning' :
                                    'destructive';

                                return (
                                    <div
                                        key={classe.id}
                                        className="flex flex-col justify-between gap-3 p-3.5 rounded-xl border border-border-light dark:border-border-dark bg-background-light/50 dark:bg-background-dark/40"
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div>
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span className="font-semibold text-sm text-text-main dark:text-white">
                                                        {classe.nom}
                                                    </span>
                                                    <Badge variant={badgeVariant} className="text-[11px]">
                                                        {NIVEAU_TEXT[classe.niveau] || classe.niveau}
                                                    </Badge>
                                                </div>
                                                <p className="text-xs text-text-secondary mt-1">
                                                    <span className="font-semibold text-text-main dark:text-white">{readyCount}</span> prêt{readyCount > 1 ? 's' : ''}
                                                    {classe.incomplets > 0 && (
                                                        <span className="text-orange-600 dark:text-orange-400">
                                                            {' '}• {classe.incomplets} incomplet{classe.incomplets > 1 ? 's' : ''}
                                                        </span>
                                                    )}
                                                </p>
                                            </div>
                                            {isDownloaded && (
                                                <span
                                                    className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shrink-0"
                                                    title="PDF déjà téléchargé sur cet appareil"
                                                >
                                                    <CheckCircle className="h-3 w-3" />
                                                    Fait
                                                </span>
                                            )}
                                        </div>

                                        <Button
                                            size="sm"
                                            variant={isDownloaded ? "outline" : "default"}
                                            disabled={exporting || readyCount === 0}
                                            onClick={() => genererLotBulletinsPdf(classe.prets, classe.nom, `classe-${classe.id}`, classe.id)}
                                            className="w-full gap-2"
                                        >
                                            {isThisExporting ? (
                                                <>
                                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                    Génération {exportProgress.current}/{exportProgress.total}...
                                                </>
                                            ) : (
                                                <>
                                                    <Download className="h-3.5 w-3.5" />
                                                    {readyCount === 0
                                                        ? 'Aucun bulletin prêt'
                                                        : `Télécharger PDF (${readyCount} page${readyCount > 1 ? 's' : ''})`}
                                                </>
                                            )}
                                        </Button>
                                    </div>
                                );
                            })}
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Filtres */}
            <Card>
                <CardContent className="p-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
                            <Input
                                placeholder="Rechercher un participant..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="pl-9"
                            />
                        </div>

                        <select
                            value={filtreNiveau}
                            onChange={(e) => setFiltreNiveau(e.target.value)}
                            className="px-3 py-2 border rounded-lg bg-white dark:bg-slate-800 dark:border-slate-700"
                        >
                            <option value="">Tous les niveaux</option>
                            <option value="niveau_1">Niveau 1</option>
                            <option value="niveau_2">Niveau 2</option>
                            <option value="niveau_superieur">Niveau Supérieur</option>
                        </select>

                        <select
                            value={filtreClasse}
                            onChange={(e) => setFiltreClasse(e.target.value)}
                            className="px-3 py-2 border rounded-lg bg-white dark:bg-slate-800 dark:border-slate-700"
                        >
                            <option value="">Toutes les classes</option>
                            {classesUniques.map(classe => (
                                <option key={classe.id} value={classe.id}>
                                    {classe.nom}
                                </option>
                            ))}
                        </select>

                        <Input
                            type="text"
                            inputMode="numeric"
                            placeholder="Rang (ex: 1 ou 1-3)"
                            title="Rechercher un rang précis (ex: 1) ou une plage (ex: 1-3) dans la classe sélectionnée"
                            value={filtreRang}
                            onChange={(e) => setFiltreRang(e.target.value)}
                        />

                        <Button
                            variant="outline"
                            onClick={() => {
                                setSearchTerm('');
                                setFiltreNiveau('');
                                setFiltreClasse('');
                                setFiltreRang('');
                            }}
                            className="gap-2"
                        >
                            <Filter className="h-4 w-4" />
                            Réinitialiser
                        </Button>
                    </div>
                </CardContent>
            </Card>

            {/* Liste des participants */}
            <Card>
                <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <CardTitle className="flex items-center gap-2">
                        <GraduationCap className="h-5 w-5" />
                        Participants avec notes complètes ({participantsFiltres.length})
                    </CardTitle>
                    <div className="flex flex-wrap items-center gap-2">
                        {selectedNotes.length > 0 ? (
                            <>
                                <Badge variant="default" className="px-2.5 py-1 text-xs">
                                    {selectedNotes.length} sélectionné{selectedNotes.length > 1 ? 's' : ''}
                                </Badge>
                                <Button
                                    size="sm"
                                    onClick={genererSelectionBulletins}
                                    disabled={exporting}
                                    className="gap-1.5"
                                >
                                    {exporting && exportingKey === 'selection' ? (
                                        <>
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                            PDF ({exportProgress.current}/{exportProgress.total})
                                        </>
                                    ) : (
                                        <>
                                            <Download className="h-3.5 w-3.5" />
                                            Télécharger la sélection ({selectedNotes.length} p.)
                                        </>
                                    )}
                                </Button>
                                {participantsFiltres.length > pagination.pageItems.length && selectedNotes.length < participantsFiltres.length && (
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={selectAllFiltered}
                                        disabled={exporting}
                                    >
                                        Tout cocher ({participantsFiltres.length})
                                    </Button>
                                )}
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={clearSelection}
                                    disabled={exporting}
                                >
                                    Tout décocher
                                </Button>
                            </>
                        ) : participantsFiltres.length > 0 ? (
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={selectAllFiltered}
                                disabled={exporting}
                            >
                                Tout cocher ({participantsFiltres.length})
                            </Button>
                        ) : null}
                    </div>
                </CardHeader>
                <CardContent>
                    {participantsFiltres.length === 0 ? (
                        <div className="text-center py-12">
                            <FileText className="h-12 w-12 mx-auto text-gray-300 dark:text-gray-600 mb-4" />
                            <p className="text-text-secondary">
                                {participantsAvecNotes.length === 0 
                                    ? 'Aucun participant n\'a encore toutes ses notes (cahiers, conduite, sortie)'
                                    : 'Aucun résultat pour ces filtres'}
                            </p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full">
                                <thead>
                                    <tr className="border-b dark:border-slate-700">
                                        <th className="p-3 w-10 text-center">
                                            <input
                                                type="checkbox"
                                                checked={pageAllSelected}
                                                onChange={toggleSelectPage}
                                                aria-label="Sélectionner toute la page"
                                                title="Sélectionner / désélectionner cette page"
                                                className="h-4 w-4 rounded border-gray-300 text-primary accent-primary cursor-pointer"
                                            />
                                        </th>
                                        <th className="text-left p-3 text-text-secondary font-medium">Photo</th>
                                        <th className="text-left p-3 text-text-secondary font-medium">Nom & Prénom</th>
                                        <th className="text-left p-3 text-text-secondary font-medium">Classe</th>
                                        <th className="text-left p-3 text-text-secondary font-medium">Entrée</th>
                                        <th className="text-left p-3 text-text-secondary font-medium">Cahiers</th>
                                        <th className="text-left p-3 text-text-secondary font-medium">Conduite</th>
                                        <th className="text-left p-3 text-text-secondary font-medium">Sortie</th>
                                        <th className="text-left p-3 text-text-secondary font-medium">Moyenne</th>
                                        <th className="text-left p-3 text-text-secondary font-medium">Rang</th>
                                        <th className="text-left p-3 text-text-secondary font-medium">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {pagination.pageItems.map((note) => {
                                        const moyenne = parseFloat(note.moyenne);
                                        const appreciation = getAppreciation(moyenne);
                                        const isSelected = selectedIds.has(note.id);
                                        
                                        return (
                                            <tr 
                                                key={note.id}
                                                className={`border-b dark:border-slate-700/50 transition-colors ${
                                                    isSelected
                                                        ? 'bg-primary/10 dark:bg-primary/15'
                                                        : 'hover:bg-gray-50 dark:hover:bg-slate-800/50'
                                                }`}
                                            >
                                                <td className="p-3 text-center">
                                                    <input
                                                        type="checkbox"
                                                        checked={isSelected}
                                                        onChange={() => toggleSelect(note.id)}
                                                        aria-label={`Sélectionner ${note.inscription?.nom || ''} ${note.inscription?.prenom || ''}`}
                                                        className="h-4 w-4 rounded border-gray-300 text-primary accent-primary cursor-pointer"
                                                    />
                                                </td>
                                                <td className="p-3">
                                                    {note.inscription?.photo_url ? (
                                                        <LazyImage
                                                            src={note.inscription.photo_url}
                                                            alt={note.inscription?.nom}
                                                            className="w-10 h-10 rounded-full object-cover"
                                                        />
                                                    ) : (
                                                        <div className="w-10 h-10 rounded-full bg-gray-200 dark:bg-slate-700 flex items-center justify-center">
                                                            <User className="h-5 w-5 text-gray-400" />
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="p-3">
                                                    <div className="font-medium text-text-main dark:text-white">
                                                        {note.inscription?.nom} {note.inscription?.prenom}
                                                    </div>
                                                </td>
                                                <td className="p-3">
                                                    <Badge variant={
                                                        note.classe?.niveau === 'niveau_superieur' ? 'success' :
                                                        note.classe?.niveau === 'niveau_3' ? 'default' :
                                                        note.classe?.niveau === 'niveau_2' ? 'warning' :
                                                        'destructive'
                                                    }>
                                                        {note.classe?.nom || '-'}
                                                    </Badge>
                                                </td>
                                                <td className="p-3 text-text-main dark:text-white">
                                                    {parseFloat(note.note_entree)?.toFixed(1) || '-'}
                                                </td>
                                                <td className="p-3 text-text-main dark:text-white">
                                                    {parseFloat(note.note_cahiers)?.toFixed(1) || '-'}
                                                </td>
                                                <td className="p-3 text-text-main dark:text-white">
                                                    {parseFloat(note.note_conduite)?.toFixed(1) || '-'}
                                                </td>
                                                <td className="p-3 text-text-main dark:text-white">
                                                    {parseFloat(note.note_sortie)?.toFixed(1) || '-'}
                                                </td>
                                                <td className="p-3">
                                                    <span 
                                                        className="font-bold"
                                                        style={{ color: appreciation.color }}
                                                    >
                                                        {moyenne.toFixed(2)}
                                                    </span>
                                                </td>
                                                <td className="p-3 font-medium text-text-main dark:text-white">
                                                    {(() => {
                                                        const r = rangParNoteId.get(note.id);
                                                        if (!r) return '-';
                                                        return r === 1 ? '1er/ère' : `${r}ème`;
                                                    })()}
                                                </td>
                                                <td className="p-3">
                                                    <Button
                                                        size="sm"
                                                        onClick={() => genererBulletin(note, participantsAvecNotes)}
                                                        disabled={exporting}
                                                        className="gap-1"
                                                    >
                                                        <Download className="h-3 w-3" />
                                                        Bulletin
                                                    </Button>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                            <TablePagination
                                page={pagination.page}
                                totalPages={pagination.totalPages}
                                totalItems={pagination.totalItems}
                                startIndex={pagination.startIndex}
                                endIndex={pagination.endIndex}
                                onPageChange={pagination.setPage}
                            />
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
