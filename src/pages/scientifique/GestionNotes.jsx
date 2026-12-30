import { useState, useMemo, useCallback } from "react";
import { Search, Save, User, Filter, CheckCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import { TablePagination, usePagination } from "@/components/ui/table-pagination";
import { useData } from "@/contexts";
import { supabase } from "@/lib/supabase";
import { determinerNiveau, choisirClasseDisponible, NIVEAU_LABELS } from "@/lib/niveaux";
import { isExcluScientifique } from "@/lib/scientifique";
import { notify } from "@/components/ui/toast";

const NOTE_FIELDS = ['note_entree', 'note_cahiers', 'note_conduite', 'note_sortie'];

function countFilledNotes(note) {
    if (!note) return 0;
    let count = 0;
    for (const field of NOTE_FIELDS) {
        const val = note[field];
        if (val !== null && val !== undefined && val !== '' && !Number.isNaN(Number(val))) {
            count += 1;
        }
    }
    return count;
}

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

export function GestionNotes() {
    const {
        notesExamens,
        classes,
        configCapaciteClasses,
        configSeuilsNiveaux,
        dortoirs,
        updateNoteLocal,
        addClasseLocal,
    } = useData();

    const [searchTerm, setSearchTerm] = useState("");
    const [filterNiveau, setFilterNiveau] = useState("all");
    const [filterClasse, setFilterClasse] = useState("all");
    const [filterNbNotes, setFilterNbNotes] = useState("all");
    const [filterRang, setFilterRang] = useState("");
    const [editingNotes, setEditingNotes] = useState({});
    const [savingIds, setSavingIds] = useState(new Set());
    const [successIds, setSuccessIds] = useState(new Set());
    // pagination déclarée après notesFiltrees

    // Précalculer le rang de chaque participant dans sa classe (Map note.id -> rang numérique)
    const rangParNoteId = useMemo(() => {
        const parClasse = new Map();
        for (const n of notesExamens || []) {
            if (!n.classe_id || n.moyenne === null || n.moyenne === undefined) continue;
            if (isExcluScientifique(n.inscription)) continue;
            if (!parClasse.has(n.classe_id)) parClasse.set(n.classe_id, []);
            parClasse.get(n.classe_id).push(n);
        }
        const map = new Map();
        for (const list of parClasse.values()) {
            list.sort((a, b) => parseFloat(b.moyenne) - parseFloat(a.moyenne));
            list.forEach((n, idx) => map.set(n.id, idx + 1));
        }
        return map;
    }, [notesExamens]);

    // Base filtrée (hors filtre nombre de notes) pour afficher les compteurs exacts dans le sélecteur
    const notesBase = useMemo(() => {
        return notesExamens.filter(note => {
            // Pépinière : exclu de la cellule scientifique
            if (isExcluScientifique(note.inscription)) return false;
            // Filtre recherche
            if (searchTerm) {
                const search = searchTerm.toLowerCase();
                const nom = note.inscription?.nom?.toLowerCase() || '';
                const prenom = note.inscription?.prenom?.toLowerCase() || '';
                if (!nom.includes(search) && !prenom.includes(search)) {
                    return false;
                }
            }
            // Filtre niveau
            if (filterNiveau !== 'all' && note.niveau_attribue !== filterNiveau) {
                return false;
            }
            // Filtre classe
            if (filterClasse !== 'all' && String(note.classe_id) !== filterClasse) {
                return false;
            }
            return true;
        });
    }, [notesExamens, searchTerm, filterNiveau, filterClasse]);

    const nbNotesStats = useMemo(() => {
        const byCount = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 };
        let incomplete = 0;
        for (const note of notesBase) {
            const c = countFilledNotes(note);
            byCount[c] = (byCount[c] || 0) + 1;
            if (c < 4) incomplete += 1;
        }
        return { total: notesBase.length, incomplete, byCount };
    }, [notesBase]);

    // Filtrer les notes (y compris par nombre de notes saisies et par rang dans la classe)
    const notesFiltrees = useMemo(() => {
        const hasRangFilter = filterRang.trim() !== '';
        return notesBase
            .filter(note => {
                if (filterNbNotes !== 'all') {
                    const nb = countFilledNotes(note);
                    if (filterNbNotes === 'incomplete' && nb >= 4) return false;
                    if (filterNbNotes !== 'incomplete' && nb !== Number(filterNbNotes)) return false;
                }
                if (hasRangFilter) {
                    const rang = rangParNoteId.get(note.id) || null;
                    if (!matchesRankFilter(rang, filterRang)) return false;
                }
                return true;
            })
            .sort((a, b) => {
                // Trier par classe puis par rang (si filtre rang actif) ou par nom
                if (a.classe?.nom !== b.classe?.nom) {
                    return (a.classe?.nom || '').localeCompare(b.classe?.nom || '');
                }
                if (hasRangFilter) {
                    const rA = rangParNoteId.get(a.id) ?? 9999;
                    const rB = rangParNoteId.get(b.id) ?? 9999;
                    if (rA !== rB) return rA - rB;
                }
                return (a.inscription?.nom || '').localeCompare(b.inscription?.nom || '');
            });
    }, [notesBase, filterNbNotes, filterRang, rangParNoteId]);

    const pagination = usePagination(notesFiltrees, 15);

    // Obtenir le nom du dortoir
    const getDortoirNom = useCallback((dortoirId) => {
        const dortoir = dortoirs.find(d => d.id === dortoirId);
        return dortoir?.nom || '-';
    }, [dortoirs]);

    // Validation de la note (0-20)
    const validateNote = useCallback((value) => {
        if (value === '' || value === undefined) return '';
        const num = parseFloat(value);
        if (isNaN(num)) return '';
        if (num < 0) return '0';
        if (num > 20) return '20';
        return value;
    }, []);

    // Suivre si l'utilisateur a manuellement modifié la conduite
    const [conduiteModifieeManuel, setConduiteModifieeManuel] = useState(new Set());

    // Gérer les changements de notes avec validation
    // Si on modifie la note cahiers, dupliquer automatiquement vers conduite
    const handleNoteChange = useCallback((noteId, field, value) => {
        const validatedValue = validateNote(value);
        
        setEditingNotes(prev => {
            const newEdits = {
                ...prev,
                [noteId]: {
                    ...prev[noteId],
                    [field]: validatedValue
                }
            };
            
            // Si c'est la note cahiers, dupliquer vers conduite (sauf si modifiée manuellement)
            if (field === 'note_cahiers' && !conduiteModifieeManuel.has(noteId)) {
                newEdits[noteId].note_conduite = validatedValue;
            }
            
            // Si l'utilisateur modifie manuellement la conduite, marquer comme modifié
            if (field === 'note_conduite') {
                setConduiteModifieeManuel(prev => new Set([...prev, noteId]));
            }
            
            return newEdits;
        });
    }, [validateNote, conduiteModifieeManuel]);

    // Calculer la moyenne en temps réel pour une note
    const calculatePreviewMoyenne = useCallback((note) => {
        const noteEntree = editingNotes[note.id]?.note_entree !== undefined
            ? parseFloat(editingNotes[note.id].note_entree)
            : note.note_entree;
        const noteCahiers = editingNotes[note.id]?.note_cahiers !== undefined
            ? parseFloat(editingNotes[note.id].note_cahiers)
            : note.note_cahiers;
        const noteConduite = editingNotes[note.id]?.note_conduite !== undefined
            ? parseFloat(editingNotes[note.id].note_conduite)
            : note.note_conduite;
        const noteSortie = editingNotes[note.id]?.note_sortie !== undefined
            ? parseFloat(editingNotes[note.id].note_sortie)
            : note.note_sortie;

        // Si toutes les notes sont présentes, calculer la moyenne
        if (noteEntree != null && !isNaN(noteEntree) && !isNaN(noteCahiers) && !isNaN(noteConduite) && !isNaN(noteSortie)) {
            return ((noteEntree + noteCahiers + noteConduite + noteSortie) / 4).toFixed(2);
        }
        return null;
    }, [editingNotes]);

    // Trouver (ou créer si pleine) la salle la moins remplie pour un niveau donné
    const trouverOuCreerClassePourReaffectation = useCallback(async (niveau, excludeNoteId) => {
        const config = (configCapaciteClasses || []).find(c => c.niveau === niveau);
        const capacite = config?.capacite || 50;

        const classesDuNiveau = (classes || [])
            .filter(c => c.niveau === niveau)
            .sort((a, b) => a.numero - b.numero);

        // Effectifs actuels (hors pépinières et hors la note en cours de déplacement)
        const effectifs = {};
        for (const n of notesExamens || []) {
            if (n.id === excludeNoteId) continue;
            if (isExcluScientifique(n.inscription)) continue;
            if (n.classe_id) effectifs[n.classe_id] = (effectifs[n.classe_id] || 0) + 1;
        }

        const disponible = choisirClasseDisponible(classesDuNiveau, effectifs);
        if (disponible) return disponible;

        const nouveauNumero = classesDuNiveau.length > 0
            ? Math.max(...classesDuNiveau.map(c => c.numero)) + 1
            : 1;

        const { data: nouvelleClasse, error } = await supabase
            .from('classes')
            .insert({
                niveau,
                numero: nouveauNumero,
                capacite,
            })
            .select()
            .single();

        if (error) throw new Error(`Erreur création classe: ${error.message}`);
        addClasseLocal(nouvelleClasse);
        return nouvelleClasse;
    }, [classes, notesExamens, configCapaciteClasses, addClasseLocal]);

    // Sauvegarder les notes (avec réaffectation automatique de salle si la note d'entrée change de niveau)
    const handleSaveNotes = useCallback(async (noteId) => {
        const edits = editingNotes[noteId];
        if (!edits || Object.keys(edits).length === 0) return;

        const currentNote = notesExamens.find(n => n.id === noteId);
        if (!currentNote) return;

        setSavingIds(prev => new Set([...prev, noteId]));

        try {
            // Préparer les mises à jour
            const updates = {};
            let reassignedClasse = null;

            if (edits.note_entree !== undefined && edits.note_entree !== '') {
                const val = parseFloat(edits.note_entree);
                if (!isNaN(val) && val >= 0 && val <= 20) {
                    updates.note_entree = val;
                    const nouveauNiveau = determinerNiveau(val, configSeuilsNiveaux);
                    if (nouveauNiveau) {
                        const niveauChange = nouveauNiveau !== currentNote.niveau_attribue;
                        const sansClasse = !currentNote.classe_id;
                        if (niveauChange || sansClasse) {
                            const cible = await trouverOuCreerClassePourReaffectation(nouveauNiveau, noteId);
                            updates.niveau_attribue = nouveauNiveau;
                            updates.classe_id = cible.id;
                            reassignedClasse = cible;
                        }
                    }
                }
            }
            if (edits.note_cahiers !== undefined) {
                const val = parseFloat(edits.note_cahiers);
                if (!isNaN(val) && val >= 0 && val <= 20) {
                    updates.note_cahiers = val;
                }
            }
            if (edits.note_conduite !== undefined) {
                const val = parseFloat(edits.note_conduite);
                if (!isNaN(val) && val >= 0 && val <= 20) {
                    updates.note_conduite = val;
                }
            }
            if (edits.note_sortie !== undefined) {
                const val = parseFloat(edits.note_sortie);
                if (!isNaN(val) && val >= 0 && val <= 20) {
                    updates.note_sortie = val;
                }
            }

            if (Object.keys(updates).length === 0) return;

            updates.updated_at = new Date().toISOString();

            const { data, error } = await supabase
                .from('notes_examens')
                .update(updates)
                .eq('id', noteId)
                .select(`
                    *,
                    inscription:inscriptions(id, nom, prenom, photo_url, sexe, age, dortoir_id),
                    classe:classes(id, nom, niveau, numero)
                `)
                .maybeSingle();

            if (error) throw error;

            // Mettre à jour localement (si le select ne renvoie rien, fallback sur les updates)
            updateNoteLocal(noteId, data || {
                ...updates,
                ...(reassignedClasse ? { classe: reassignedClasse } : {}),
            });

            if (reassignedClasse) {
                const nomComplet = `${currentNote.inscription?.nom || ''} ${currentNote.inscription?.prenom || ''}`.trim();
                notify.success(
                    `${nomComplet || 'Participant'} réaffecté(e) dans ${reassignedClasse.nom} (${NIVEAU_LABELS[reassignedClasse.niveau] || reassignedClasse.niveau}).`,
                    { title: "Note et salle mises à jour" }
                );
            }

            // Nettoyer les éditions
            setEditingNotes(prev => {
                const newEdits = { ...prev };
                delete newEdits[noteId];
                return newEdits;
            });

            // Marquer succès
            setSuccessIds(prev => new Set([...prev, noteId]));
            setTimeout(() => {
                setSuccessIds(prev => {
                    const newSet = new Set(prev);
                    newSet.delete(noteId);
                    return newSet;
                });
            }, 2000);

        } catch (err) {
            console.error('Erreur sauvegarde notes:', err);
            notify.error(err.message || "Erreur de sauvegarde des notes", { title: "Enregistrement impossible" });
        } finally {
            setSavingIds(prev => {
                const newSet = new Set(prev);
                newSet.delete(noteId);
                return newSet;
            });
        }
    }, [editingNotes, notesExamens, configSeuilsNiveaux, trouverOuCreerClassePourReaffectation, updateNoteLocal]);

    // Obtenir la valeur actuelle d'une note (édition ou originale)
    const getNoteValue = useCallback((note, field) => {
        if (editingNotes[note.id]?.[field] !== undefined) {
            return editingNotes[note.id][field];
        }
        return note[field] ?? '';
    }, [editingNotes]);

    // Badge couleur pour la moyenne (supporte preview en temps réel)
    const getMoyenneBadge = useCallback((moyenne, previewMoyenne = null) => {
        const displayMoyenne = previewMoyenne !== null ? previewMoyenne : moyenne;
        if (displayMoyenne === null || displayMoyenne === undefined) {
            return <span className="text-text-secondary">-</span>;
        }
        const moy = parseFloat(displayMoyenne);
        let variant = 'destructive';
        if (moy >= 15) variant = 'success';
        else if (moy >= 10) variant = 'warning';

        // Indiquer si c'est une prévisualisation
        const isPreview = previewMoyenne !== null && previewMoyenne !== moyenne;
        return (
            <Badge variant={variant} className={isPreview ? "ring-2 ring-blue-400" : ""}>
                {moy.toFixed(2)}
                {isPreview && <span className="ml-1 text-xs">*</span>}
            </Badge>
        );
    }, []);

    const niveauLabels = {
        niveau_1: { label: 'Niveau 1', color: 'destructive' },
        niveau_2: { label: 'Niveau 2', color: 'warning' },
        niveau_3: { label: 'Niveau 3', color: 'default' },
        niveau_superieur: { label: 'Niveau Supérieur', color: 'success' },
    };

    // Calculer le rang d'un participant dans sa classe (via le cache précalculé)
    const calculerRang = useCallback((note) => {
        const rang = rangParNoteId.get(note.id);
        if (!rang) return '-';
        if (rang === 1) return '1er';
        return `${rang}ème`;
    }, [rangParNoteId]);

    return (
        <div className="p-4 lg:p-6 space-y-6">
            {/* Header */}
            <div>
                <h1 className="text-2xl font-bold text-text-main dark:text-white">
                    Gestion des notes
                </h1>
                <p className="text-text-secondary mt-1">
                    Saisir ou modifier les notes d'entrée (avec réaffectation automatique de salle), cahiers, conduite et examen de sortie
                </p>
            </div>

            {/* Filtres */}
            <div className="flex flex-col sm:flex-row gap-4">
                <div className="relative flex-1 max-w-md">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-secondary" />
                    <Input
                        placeholder="Rechercher un participant..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-10"
                    />
                </div>
                <div className="flex flex-wrap gap-2">
                    <Select
                        value={filterNiveau}
                        onValueChange={setFilterNiveau}
                    >
                        <option value="all">Tous les niveaux</option>
                        <option value="niveau_1">Niveau 1</option>
                        <option value="niveau_2">Niveau 2</option>
                        <option value="niveau_superieur">Niveau Supérieur</option>
                    </Select>
                    <Select
                        value={filterClasse}
                        onValueChange={setFilterClasse}
                    >
                        <option value="all">Toutes les classes</option>
                        {classes.map(classe => (
                            <option key={classe.id} value={classe.id}>
                                {classe.nom}
                            </option>
                        ))}
                    </Select>
                    <Select
                        value={filterNbNotes}
                        onValueChange={setFilterNbNotes}
                    >
                        <option value="all">Toutes les notes ({nbNotesStats.total})</option>
                        <option value="incomplete">Incomplets (&lt; 4 notes) ({nbNotesStats.incomplete})</option>
                        {nbNotesStats.byCount[0] > 0 && (
                            <option value="0">0 note ({nbNotesStats.byCount[0]})</option>
                        )}
                        <option value="1">1 note uniquement ({nbNotesStats.byCount[1]})</option>
                        <option value="2">2 notes ({nbNotesStats.byCount[2]})</option>
                        <option value="3">3 notes ({nbNotesStats.byCount[3]})</option>
                        <option value="4">4 notes — Complet ({nbNotesStats.byCount[4]})</option>
                    </Select>
                    <Input
                        type="text"
                        inputMode="numeric"
                        placeholder="Rang (ex: 1 ou 1-3)"
                        title="Rechercher un rang précis (ex: 1) ou une plage (ex: 1-3) dans la classe sélectionnée"
                        value={filterRang}
                        onChange={(e) => setFilterRang(e.target.value)}
                        className="w-40"
                    />
                </div>
            </div>

            {/* Tableau des notes */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center justify-between">
                        <span>Participants ({notesFiltrees.length})</span>
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    {notesFiltrees.length === 0 ? (
                        <div className="text-center py-12">
                            <Filter className="h-12 w-12 text-text-secondary mx-auto mb-4" />
                            <p className="text-text-secondary">
                                {filterNbNotes !== 'all' || filterNiveau !== 'all' || filterClasse !== 'all' || searchTerm || filterRang.trim()
                                    ? "Aucun participant ne correspond aux filtres sélectionnés"
                                    : "Aucun participant avec une note d'entrée"}
                            </p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full">
                                <thead>
                                    <tr className="border-b border-border-light dark:border-border-dark">
                                        <th className="text-left py-3 px-2 text-sm font-medium text-text-secondary">Participant</th>
                                        <th className="text-left py-3 px-2 text-sm font-medium text-text-secondary">Classe</th>
                                        <th className="text-center py-3 px-2 text-sm font-medium text-text-secondary">Entrée</th>
                                        <th className="text-center py-3 px-2 text-sm font-medium text-text-secondary">Cahiers</th>
                                        <th className="text-center py-3 px-2 text-sm font-medium text-text-secondary">Conduite</th>
                                        <th className="text-center py-3 px-2 text-sm font-medium text-text-secondary">Sortie</th>
                                        <th className="text-center py-3 px-2 text-sm font-medium text-text-secondary">Moyenne</th>
                                        <th className="text-center py-3 px-2 text-sm font-medium text-text-secondary">Rang</th>
                                        <th className="text-center py-3 px-2 text-sm font-medium text-text-secondary">Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {pagination.pageItems.map((note) => {
                                        const isSaving = savingIds.has(note.id);
                                        const isSuccess = successIds.has(note.id);
                                        const hasEdits = editingNotes[note.id] && Object.keys(editingNotes[note.id]).length > 0;
                                        const nbNotes = countFilledNotes(note);
                                        const nbBadgeClass = nbNotes === 4
                                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                            : nbNotes >= 2
                                                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                                : "bg-red-500/15 text-red-700 dark:text-red-300";

                                        return (
                                            <tr
                                                key={note.id}
                                                className="border-b border-border-light dark:border-border-dark last:border-0 hover:bg-gray-50 dark:hover:bg-white/5"
                                            >
                                                <td className="py-3 px-2">
                                                    <div className="flex items-center gap-2">
                                                        {note.inscription?.photo_url ? (
                                                            <img
                                                                src={note.inscription.photo_url}
                                                                alt=""
                                                                loading="lazy"
                                                                className="h-8 w-8 rounded-full object-cover"
                                                            />
                                                        ) : (
                                                            <div className="h-8 w-8 rounded-full bg-blue-500/10 flex items-center justify-center">
                                                                <User className="h-4 w-4 text-blue-600" />
                                                            </div>
                                                        )}
                                                        <div>
                                                            <p className="font-medium text-sm text-text-main dark:text-white">
                                                                {note.inscription?.nom} {note.inscription?.prenom}
                                                            </p>
                                                            <div className="flex items-center gap-1.5 mt-0.5">
                                                                <p className="text-xs text-text-secondary">
                                                                    {getDortoirNom(note.inscription?.dortoir_id)}
                                                                </p>
                                                                <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${nbBadgeClass}`}>
                                                                    {nbNotes}/4
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="py-3 px-2">
                                                    <Badge variant={niveauLabels[note.niveau_attribue]?.color || 'default'}>
                                                        {note.classe?.nom || '-'}
                                                    </Badge>
                                                    {(() => {
                                                        const editedEntree = editingNotes[note.id]?.note_entree;
                                                        if (editedEntree === undefined || editedEntree === '') return null;
                                                        const nextNiveau = determinerNiveau(editedEntree, configSeuilsNiveaux);
                                                        if (!nextNiveau || nextNiveau === note.niveau_attribue) return null;
                                                        return (
                                                            <p className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 mt-1">
                                                                → {NIVEAU_LABELS[nextNiveau] || nextNiveau}
                                                            </p>
                                                        );
                                                    })()}
                                                </td>
                                                <td className="py-3 px-2 text-center">
                                                    <Input
                                                        type="number"
                                                        min="0"
                                                        max="20"
                                                        step="0.5"
                                                        placeholder="-"
                                                        value={getNoteValue(note, 'note_entree')}
                                                        onChange={(e) => handleNoteChange(note.id, 'note_entree', e.target.value)}
                                                        className="w-16 text-center mx-auto"
                                                        disabled={isSaving}
                                                    />
                                                </td>
                                                <td className="py-3 px-2">
                                                    <Input
                                                        type="number"
                                                        min="0"
                                                        max="20"
                                                        step="0.5"
                                                        placeholder="-"
                                                        value={getNoteValue(note, 'note_cahiers')}
                                                        onChange={(e) => handleNoteChange(note.id, 'note_cahiers', e.target.value)}
                                                        className="w-16 text-center"
                                                        disabled={isSaving}
                                                    />
                                                </td>
                                                <td className="py-3 px-2">
                                                    <Input
                                                        type="number"
                                                        min="0"
                                                        max="20"
                                                        step="0.5"
                                                        placeholder="-"
                                                        value={getNoteValue(note, 'note_conduite')}
                                                        onChange={(e) => handleNoteChange(note.id, 'note_conduite', e.target.value)}
                                                        className="w-16 text-center"
                                                        disabled={isSaving}
                                                    />
                                                </td>
                                                <td className="py-3 px-2">
                                                    <Input
                                                        type="number"
                                                        min="0"
                                                        max="20"
                                                        step="0.5"
                                                        placeholder="-"
                                                        value={getNoteValue(note, 'note_sortie')}
                                                        onChange={(e) => handleNoteChange(note.id, 'note_sortie', e.target.value)}
                                                        className="w-16 text-center"
                                                        disabled={isSaving}
                                                    />
                                                </td>
                                                <td className="py-3 px-2 text-center">
                                                    {getMoyenneBadge(note.moyenne, calculatePreviewMoyenne(note))}
                                                </td>
                                                <td className="py-3 px-2 text-center">
                                                    <span className="font-medium text-text-main dark:text-white">
                                                        {calculerRang(note)}
                                                    </span>
                                                </td>
                                                <td className="py-3 px-2 text-center">
                                                    <Button
                                                        size="sm"
                                                        onClick={() => handleSaveNotes(note.id)}
                                                        disabled={isSaving || !hasEdits}
                                                        variant={isSuccess ? "default" : "outline"}
                                                        className={isSuccess ? "bg-green-600 hover:bg-green-600" : ""}
                                                    >
                                                        {isSaving ? (
                                                            <span className="animate-spin">⏳</span>
                                                        ) : isSuccess ? (
                                                            <CheckCircle className="h-4 w-4" />
                                                        ) : (
                                                            <Save className="h-4 w-4" />
                                                        )}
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
