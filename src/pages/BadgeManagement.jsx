import { useState, useEffect, useRef, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import {
    Search,
    Download,
    Eye,
    IdCard,
    Users,
    CheckCircle,
    RefreshCw,
    ChevronRight,
    AlertCircle,
} from "lucide-react";
import { useData } from "@/contexts";
import { notify } from "@/components/ui/toast";
import { MemberManagement } from "@/components/MemberManagement";
import { OtherBadgeManagement } from "@/components/OtherBadgeManagement";

// Mapping niveau formation
const niveauFormationMap = {
    debutant: "Débutant",
    normal: "Normal",
    superieur: "Supérieur"
};

// Composant Badge - Design avec styles inline (pas de Tailwind pour éviter oklch)
function BadgePreview({ participant, badgeRef }) {
    if (!participant) {
        // Même ratio que le badge réel (A6: 105/148)
        const placeholderWidth = 350;
        const placeholderHeight = Math.round(placeholderWidth / (105 / 148));

        return (
            <div
                style={{
                    width: `${placeholderWidth}px`,
                    height: `${placeholderHeight}px`,
                    backgroundColor: "#f3f4f6",
                    borderRadius: "12px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexDirection: "column",
                    color: "#9ca3af",
                }}
            >
                <IdCard style={{ width: "64px", height: "64px", marginBottom: "16px" }} />
                <p style={{ fontSize: "16px", fontWeight: "500" }}>Sélectionnez un participant</p>
                <p style={{ fontSize: "14px", marginTop: "8px" }}>pour prévisualiser son badge</p>
            </div>
        );
    }

    // Dimensions du badge basées sur le ratio A6 exact (105mm x 148mm)
    // Pour éviter l'étirement, on utilise le ratio A6 précis
    const badgeWidth = 350;
    const badgeHeight = Math.round(badgeWidth * (148 / 105)); // = 493px (ratio A6)

    return (
        <div
            ref={badgeRef}
            style={{
                width: `${badgeWidth}px`,
                height: `${badgeHeight}px`,
                position: "relative",
                backgroundColor: "#ffffff",
                fontFamily: "Arial, sans-serif",
                overflow: "hidden",
                borderRadius: "0px",
            }}
        >
            {/* Image de fond - remplir entièrement sans déformation */}
            <img
                src="/images/badge-seminariste-modele.png"
                alt="Badge background"
                style={{
                    position: "absolute",
                    top: "50%",
                    left: "50%",
                    transform: "translate(-50%, -50%)",
                    minWidth: "100%",
                    minHeight: "100%",
                    width: "auto",
                    height: "100%",
                    objectFit: "cover",
                    objectPosition: "center center",
                }}
                crossOrigin="anonymous"
            />

            {/* Photo du participant, ajustée à l'intérieur du cadre du modèle. */}
            <div
                style={{
                    position: "absolute",
                    top: "70px",
                    left: "94px",
                    width: "166px",
                    height: "174px",
                    borderRadius: "4px",
                    overflow: "hidden",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: "transparent",
                }}
            >
                {participant.photo_url ? (
                    <img
                        src={participant.photo_url}
                        alt={`${participant.nom} ${participant.prenom}`}
                        style={{
                            width: "100%",
                            height: "100%",
                            objectFit: "cover",
                            objectPosition: "center 20%",
                        }}
                        crossOrigin="anonymous"
                    />
                ) : (
                    <span
                        style={{
                            fontSize: "42px",
                            fontWeight: "bold",
                            color: "#9ca3af",
                        }}
                    >
                        {participant.nom?.[0]?.toUpperCase()}{participant.prenom?.[0]?.toUpperCase()}
                    </span>
                )}
            </div>

            {/* Masquer les données d'exemple du modèle avant d'afficher celles du participant. */}
            <div style={{ position: "absolute", left: "15px", right: "15px", bottom: "7px", height: "155px", backgroundColor: "#fff", borderRadius: "5px" }} />

            {/* Zone informations - Format selon format.png */}
            <div
                style={{
                    position: "absolute",
                    bottom: "12px",
                    left: "25px",
                    right: "25px",
                    height: "148px",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    padding: "12px 16px 8px 16px",
                }}
            >
                {/* Liste des infos */}
                <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                    {/* NOM */}
                    <div style={{ display: "flex", alignItems: "center" }}>
                        <span style={{ fontSize: "11px", fontWeight: "bold", color: "#111827", marginRight: "4px" }}>•</span>
                        <span style={{ fontSize: "11px", fontWeight: "600", color: "#111827", textTransform: "uppercase", letterSpacing: "1px" }}>
                            NOM :
                        </span>
                        <span style={{ fontSize: "16px", fontWeight: "700", color: "#111827", marginLeft: "6px", flex: 1, borderBottom: "1px dotted #9ca3af", paddingBottom: "3px", lineHeight: 1.1 }}>
                            {participant.nom || "..."}
                        </span>
                    </div>

                    {/* PRENOM(S) */}
                    <div style={{ display: "flex", alignItems: "center" }}>
                        <span style={{ fontSize: "11px", fontWeight: "bold", color: "#111827", marginRight: "4px" }}>•</span>
                        <span style={{ fontSize: "11px", fontWeight: "600", color: "#111827", textTransform: "uppercase", letterSpacing: "1px" }}>
                            PRENOM(S) :
                        </span>
                        <span style={{ fontSize: "16px", fontWeight: "700", color: "#111827", marginLeft: "6px", flex: 1, borderBottom: "1px dotted #9ca3af", paddingBottom: "3px", lineHeight: 1.1 }}>
                            {participant.prenom || "..."}
                        </span>
                    </div>

                    {/* DORTOIR */}
                    <div style={{ display: "flex", alignItems: "center" }}>
                        <span style={{ fontSize: "11px", fontWeight: "bold", color: "#111827", marginRight: "4px" }}>•</span>
                        <span style={{ fontSize: "11px", fontWeight: "600", color: "#111827", textTransform: "uppercase", letterSpacing: "1px" }}>
                            DORTOIR :
                        </span>
                        <span style={{ fontSize: "11px", color: "#374151", marginLeft: "4px", flex: 1, borderBottom: "1px dotted #9ca3af", paddingBottom: "4px" }}>
                            {participant.dortoir_nom || "..."}
                        </span>
                    </div>

                    {/* NUMÉRO URGENT */}
                    <div style={{ display: "flex", alignItems: "center" }}>
                        <span style={{ fontSize: "11px", fontWeight: "bold", color: "#111827", marginRight: "4px" }}>•</span>
                        <span style={{ fontSize: "11px", fontWeight: "600", color: "#111827", textTransform: "uppercase", letterSpacing: "1px" }}>
                            NUMÉRO URGENT :
                        </span>
                        <span style={{ fontSize: "11px", color: "#374151", marginLeft: "4px", flex: 1, borderBottom: "1px dotted #9ca3af", paddingBottom: "4px" }}>
                            {participant.numero_urgence || "..."}
                        </span>
                    </div>
                </div>

                {/* N° TICKET (ID) - en orange, centré */}
                <div style={{ textAlign: "center", marginTop: "8px" }}>
                    <span
                        style={{
                            fontWeight: "bold",
                            color: "#ea580c",
                            fontSize: "13px",
                            textTransform: "uppercase",
                            letterSpacing: "1px",
                        }}
                    >
                        N° TICKET : {participant.reference_id || "SEFI-00"}
                    </span>
                </div>
            </div>
        </div>
    );
}

function ParticipantBadgeManagement() {
    // Utiliser le DataContext global
    const { inscriptions: allInscriptions, dortoirs, loading, refresh } = useData();
    
    const [searchTerm, setSearchTerm] = useState("");
    const [dortoirFilter, setDortoirFilter] = useState("");
    const [selectedParticipant, setSelectedParticipant] = useState(null);
    const [generating, setGenerating] = useState(false);
    const [checkedIds, setCheckedIds] = useState(new Set());
    const badgeRef = useRef(null);

    // Filtrer les participants validés depuis le DataContext
    const participants = useMemo(() => {
        return allInscriptions
            .filter(p => p.statut === "valide")
            .map((p) => ({
                ...p,
                dortoir_nom: p.dortoir?.nom || dortoirs.find(d => d.id === p.dortoir_id)?.nom || "Non assigné",
            }));
    }, [allInscriptions, dortoirs]);

    // Filtrer les participants selon les critères de recherche
    const filteredParticipants = useMemo(() => {
        let filtered = [...participants];

        if (searchTerm) {
            const term = searchTerm.toLowerCase();
            filtered = filtered.filter(
                (p) =>
                    p.nom?.toLowerCase().includes(term) ||
                    p.prenom?.toLowerCase().includes(term) ||
                    p.reference_id?.toLowerCase().includes(term)
            );
        }

        if (dortoirFilter) {
            filtered = filtered.filter((p) => p.dortoir_id === dortoirFilter);
        }

        return filtered;
    }, [participants, searchTerm, dortoirFilter]);

    // Sélectionner automatiquement le premier participant si aucun n'est sélectionné
    useEffect(() => {
        if (filteredParticipants.length > 0 && !selectedParticipant) {
            setSelectedParticipant(filteredParticipants[0]);
        }
    }, [filteredParticipants, selectedParticipant]);

    // Participants cochés (dans la liste filtrée)
    const checkedParticipants = useMemo(
        () => filteredParticipants.filter((p) => checkedIds.has(p.id)),
        [filteredParticipants, checkedIds]
    );

    const allChecked = filteredParticipants.length > 0 &&
        filteredParticipants.every((p) => checkedIds.has(p.id));

    // Cocher / décocher un participant
    const toggleCheck = (id) => {
        setCheckedIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) {
                next.delete(id);
            } else {
                next.add(id);
            }
            return next;
        });
    };

    // Cocher / décocher tous les participants filtrés
    const toggleCheckAll = () => {
        setCheckedIds((prev) => {
            const next = new Set(prev);
            if (allChecked) {
                filteredParticipants.forEach((p) => next.delete(p.id));
            } else {
                filteredParticipants.forEach((p) => next.add(p.id));
            }
            return next;
        });
    };

    // Fonction utilitaire pour précharger une image
    const preloadImage = (src) => {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.crossOrigin = "anonymous";
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = src;
        });
    };

    // Fonction utilitaire pour attendre que toutes les images du DOM soient chargées
    const waitForImages = async (element) => {
        const images = element.querySelectorAll('img');
        const promises = Array.from(images).map(img => {
            if (img.complete) return Promise.resolve();
            return new Promise((resolve) => {
                img.onload = resolve;
                img.onerror = resolve; // Continuer même si une image échoue
            });
        });
        await Promise.all(promises);
    };

    // Générer et télécharger le badge en PDF
    const generateBadgePDF = async () => {
        if (!selectedParticipant) {
            notify.warning("Veuillez sélectionner un participant", { title: "Aucune sélection" });
            return;
        }

        setGenerating(true);

        try {
            const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([
                import("html2canvas"),
                import("jspdf"),
            ]);

            const element = badgeRef.current;
            if (!element) {
                throw new Error("Élément badge non trouvé");
            }

            // Précharger l'image de fond du badge
            await preloadImage("/images/badge-seminariste-modele.png");

            // Précharger la photo du participant si elle existe
            if (selectedParticipant.photo_url) {
                try {
                    await preloadImage(selectedParticipant.photo_url);
                } catch (e) {
                    console.warn("Impossible de précharger la photo du participant:", e);
                }
            }

            // Attendre que toutes les images du badge soient chargées
            await waitForImages(element);

            // Attendre un court délai pour le rendu complet
            await new Promise(resolve => setTimeout(resolve, 300));

            // Capturer le badge en canvas avec haute résolution
            const canvas = await html2canvas(element, {
                scale: 3, // Bon compromis qualité/performance
                useCORS: true,
                allowTaint: false, // Important : false pour éviter les problèmes CORS
                backgroundColor: "#ffffff", // Fond blanc explicite
                logging: false,
                imageTimeout: 15000, // 15 secondes pour charger les images
                onclone: (clonedDoc, clonedElement) => {
                    // S'assurer que le clone a le bon style
                    clonedElement.style.transform = 'none';
                    clonedElement.style.opacity = '1';
                }
            });

            // Format A6 : 105mm x 148mm
            const pdfWidth = 105;
            const pdfHeight = 148;

            // Créer le PDF en format A6
            const pdf = new jsPDF({
                orientation: "portrait",
                unit: "mm",
                format: [pdfWidth, pdfHeight],
                compress: false, // Pas de compression pour meilleure qualité
            });

            // Utiliser PNG pour qualité maximale (pas de compression avec perte)
            const imgData = canvas.toDataURL("image/png", 1.0);

            // Ajouter l'image au PDF - remplir exactement le format A6
            pdf.addImage(imgData, "PNG", 0, 0, pdfWidth, pdfHeight, undefined, 'FAST');

            // Télécharger le PDF
            const fileName = `badge_${selectedParticipant.reference_id || selectedParticipant.id}_${selectedParticipant.nom}_${selectedParticipant.prenom}.pdf`;
            pdf.save(fileName);

        } catch (error) {
            console.error("Erreur génération PDF:", error);
            notify.error("Erreur lors de la génération du badge: " + error.message, { title: "Export impossible" });
        } finally {
            setGenerating(false);
        }
    };

    // Générer un PDF multi-pages pour une liste de participants
    const generateBadgesPDF = async (participantsList, fileName) => {
        if (participantsList.length === 0) {
            notify.warning("Aucun participant à exporter", { title: "Export vide" });
            return;
        }

        setGenerating(true);

        try {
            const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([
                import("html2canvas"),
                import("jspdf"),
            ]);

            // Précharger l'image de fond du badge une seule fois
            await preloadImage("/images/badge-seminariste-modele.png");

            // Format A6 : 105mm x 148mm
            const pdfWidth = 105;
            const pdfHeight = 148;

            const pdf = new jsPDF({
                orientation: "portrait",
                unit: "mm",
                format: [pdfWidth, pdfHeight],
                compress: false,
            });

            for (let i = 0; i < participantsList.length; i++) {
                const participant = participantsList[i];
                setSelectedParticipant(participant);

                // Précharger la photo du participant si elle existe
                if (participant.photo_url) {
                    try {
                        await preloadImage(participant.photo_url);
                    } catch (e) {
                        console.warn(`Photo non chargée pour ${participant.nom}:`, e);
                    }
                }

                // Attendre le rendu DOM
                await new Promise((resolve) => setTimeout(resolve, 500));

                const element = badgeRef.current;
                if (!element) continue;

                // Attendre que les images soient chargées
                await waitForImages(element);

                const canvas = await html2canvas(element, {
                    scale: 3,
                    useCORS: true,
                    allowTaint: false,
                    backgroundColor: "#ffffff",
                    logging: false,
                    imageTimeout: 15000,
                    onclone: (clonedDoc, clonedElement) => {
                        clonedElement.style.transform = 'none';
                        clonedElement.style.opacity = '1';
                    }
                });

                const imgData = canvas.toDataURL("image/png", 1.0);

                if (i > 0) {
                    pdf.addPage([pdfWidth, pdfHeight]);
                }

                pdf.addImage(imgData, "PNG", 0, 0, pdfWidth, pdfHeight, undefined, 'FAST');
            }

            pdf.save(fileName);
            notify.success(`Export de ${participantsList.length} badge(s) terminé.`, { title: "Export réussi" });

        } catch (error) {
            console.error("Erreur génération badges:", error);
            notify.error("Erreur lors de la génération des badges", { title: "Export impossible" });
        } finally {
            setGenerating(false);
        }
    };

    // Générer tous les badges en PDF
    const generateAllBadges = () =>
        generateBadgesPDF(
            filteredParticipants,
            `badges_sefimap_${new Date().toISOString().split("T")[0]}.pdf`
        );

    // Générer uniquement les badges cochés
    const generateSelectedBadges = () =>
        generateBadgesPDF(
            checkedParticipants,
            `badges_selection_sefimap_${new Date().toISOString().split("T")[0]}.pdf`
        );

    return (
        <div className="h-full flex flex-col overflow-hidden">
            {/* Header */}
            <header className="bg-surface-light dark:bg-surface-dark border-b border-border-light dark:border-border-dark py-4 px-6 flex justify-between items-center z-10 flex-shrink-0">
                <div>
                    <h1 className="text-2xl font-bold text-text-main dark:text-white tracking-tight flex items-center gap-2">
                        <IdCard className="w-6 h-6 text-primary" />
                        Gestion des Badges
                    </h1>
                    <p className="text-sm text-text-secondary dark:text-gray-400 mt-1">
                        Sélectionnez un participant pour prévisualiser et télécharger son badge
                    </p>
                </div>
                <div className="flex items-center gap-3">
                    <Button
                        onClick={generateSelectedBadges}
                        disabled={generating || checkedParticipants.length === 0}
                        variant="outline"
                        className="gap-2"
                    >
                        {generating ? (
                            <RefreshCw className="h-4 w-4 animate-spin" />
                        ) : (
                            <Download className="h-4 w-4" />
                        )}
                        Exporter la sélection ({checkedParticipants.length})
                    </Button>
                    <Button
                        onClick={generateAllBadges}
                        disabled={generating || filteredParticipants.length === 0}
                        className="gap-2"
                    >
                        {generating ? (
                            <RefreshCw className="h-4 w-4 animate-spin" />
                        ) : (
                            <Download className="h-4 w-4" />
                        )}
                        Exporter tous ({filteredParticipants.length})
                    </Button>
                </div>
            </header>

            {/* Main Content - Split Layout */}
            <div className="flex-1 flex overflow-hidden">
                {/* Left Panel - Liste des participants */}
                <div className="w-1/2 border-r border-border-light dark:border-border-dark flex flex-col overflow-hidden">
                    {/* Filtres */}
                    <div className="p-4 border-b border-border-light dark:border-border-dark bg-gray-50 dark:bg-gray-800/50">
                        <div className="flex gap-3">
                            <div className="flex-1 relative">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-secondary" />
                                <Input
                                    placeholder="Rechercher par nom, prénom ou ID..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    className="pl-10"
                                />
                            </div>
                            <Select
                                value={dortoirFilter}
                                onChange={(e) => setDortoirFilter(e.target.value)}
                                className="w-40"
                            >
                                <option value="">Tous</option>
                                {(dortoirs || []).map((d) => (
                                    <option key={d.id} value={d.id}>
                                        {d.nom}
                                    </option>
                                ))}
                            </Select>
                        </div>
                        <div className="mt-2 flex items-center justify-between text-sm text-text-secondary">
                            <span>{filteredParticipants.length} participants validés</span>
                            <label className="flex items-center gap-2 cursor-pointer select-none">
                                <input
                                    type="checkbox"
                                    checked={allChecked}
                                    onChange={toggleCheckAll}
                                    disabled={filteredParticipants.length === 0}
                                    className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer accent-[var(--color-primary,#2563eb)]"
                                />
                                <span>
                                    Tout cocher
                                    {checkedParticipants.length > 0 && (
                                        <span className="ml-1 font-medium text-primary">
                                            ({checkedParticipants.length} coché{checkedParticipants.length > 1 ? "s" : ""})
                                        </span>
                                    )}
                                </span>
                            </label>
                        </div>
                    </div>

                    {/* Liste */}
                    <div className="flex-1 overflow-y-auto">
                        {loading && !participants.length ? (
                            <div className="flex flex-col items-center justify-center h-full">
                                <div className="h-10 w-10 border-4 border-primary border-t-transparent rounded-full animate-spin mb-3" />
                                <p className="text-text-secondary">Chargement...</p>
                            </div>
                        ) : filteredParticipants.length === 0 ? (
                            <div className="flex flex-col items-center justify-center h-full text-text-secondary">
                                <Users className="w-12 h-12 mb-3 opacity-50" />
                                <p>Aucun participant trouvé</p>
                                <p className="text-sm mt-2">({participants.length} validés au total)</p>
                                <Button
                                    onClick={refresh}
                                    variant="outline"
                                    className="gap-2 mt-4"
                                >
                                    <RefreshCw className="h-4 w-4" />
                                    Actualiser
                                </Button>
                            </div>
                        ) : (
                            <div className="divide-y divide-border-light dark:divide-border-dark">
                                {filteredParticipants.map((participant) => (
                                    <div
                                        key={participant.id}
                                        onClick={() => setSelectedParticipant(participant)}
                                        className={`p-4 cursor-pointer transition-all hover:bg-gray-50 dark:hover:bg-white/5 flex items-center gap-4 ${selectedParticipant?.id === participant.id
                                            ? "bg-primary/5 border-l-4 border-primary"
                                            : ""
                                            }`}
                                    >
                                        {/* Checkbox de sélection */}
                                        <input
                                            type="checkbox"
                                            checked={checkedIds.has(participant.id)}
                                            onChange={() => toggleCheck(participant.id)}
                                            onClick={(e) => e.stopPropagation()}
                                            className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer flex-shrink-0 accent-[var(--color-primary,#2563eb)]"
                                        />

                                        {/* Photo */}
                                        <div className="w-12 h-12 rounded-full overflow-hidden bg-gray-200 dark:bg-gray-700 flex-shrink-0 flex items-center justify-center">
                                            {participant.photo_url ? (
                                                <img
                                                    src={participant.photo_url}
                                                    alt={participant.nom}
                                                    className="w-full h-full object-cover"
                                                />
                                            ) : (
                                                <span className="text-xl font-bold text-gray-400">
                                                    {participant.nom?.[0]?.toUpperCase()}
                                                </span>
                                            )}
                                        </div>

                                        {/* Infos */}
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2">
                                                <span className="font-semibold text-text-main dark:text-white truncate">
                                                    {participant.nom} {participant.prenom}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-2 mt-1">
                                                <span className="text-xs font-mono text-primary font-bold">
                                                    {participant.reference_id || "-"}
                                                </span>
                                                <span className="text-xs text-text-secondary">•</span>
                                                <span className="text-xs text-text-secondary truncate">
                                                    {participant.dortoir_nom}
                                                </span>
                                            </div>
                                        </div>

                                        {/* Indicateur sélection */}
                                        {selectedParticipant?.id === participant.id && (
                                            <ChevronRight className="w-5 h-5 text-primary flex-shrink-0" />
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* Right Panel - Preview du badge */}
                <div className="w-1/2 flex flex-col overflow-hidden bg-gray-100 dark:bg-gray-900">
                    {/* Preview Header */}
                    <div className="p-4 border-b border-border-light dark:border-border-dark bg-white dark:bg-surface-dark">
                        <h2 className="font-semibold text-text-main dark:text-white flex items-center gap-2">
                            <Eye className="w-5 h-5 text-primary" />
                            Prévisualisation du Badge
                        </h2>
                        {selectedParticipant && (
                            <p className="text-sm text-text-secondary mt-1">
                                {selectedParticipant.nom} {selectedParticipant.prenom} - {selectedParticipant.reference_id}
                            </p>
                        )}
                    </div>

                    {/* Preview Content */}
                    <div className="flex-1 flex items-center justify-center p-8 overflow-auto">
                        <div className="shadow-2xl rounded-lg overflow-hidden">
                            <BadgePreview
                                participant={selectedParticipant}
                                badgeRef={badgeRef}
                            />
                        </div>
                    </div>

                    {/* Preview Footer - Actions */}
                    <div className="p-4 border-t border-border-light dark:border-border-dark bg-white dark:bg-surface-dark">
                        {selectedParticipant ? (
                            <div className="flex flex-col gap-3">
                                {/* Infos résumé */}
                                <div className="grid grid-cols-2 gap-4 text-sm">
                                    <div>
                                        <span className="text-text-secondary">Dortoir:</span>
                                        <span className="ml-2 font-medium text-text-main dark:text-white">
                                            {selectedParticipant.dortoir_nom}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-text-secondary">Niveau:</span>
                                        <span className="ml-2 font-medium text-text-main dark:text-white">
                                            {niveauFormationMap[selectedParticipant.niveau_formation] || "Non défini"}
                                        </span>
                                    </div>
                                </div>

                                {/* Bouton télécharger */}
                                <Button
                                    onClick={generateBadgePDF}
                                    disabled={generating}
                                    className="w-full h-12 text-base gap-2"
                                >
                                    {generating ? (
                                        <>
                                            <RefreshCw className="h-5 w-5 animate-spin" />
                                            Génération en cours...
                                        </>
                                    ) : (
                                        <>
                                            <Download className="h-5 w-5" />
                                            Télécharger le Badge (PDF A6)
                                        </>
                                    )}
                                </Button>
                            </div>
                        ) : (
                            <p className="text-center text-text-secondary py-4">
                                Sélectionnez un participant dans la liste pour télécharger son badge
                            </p>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

export function BadgeManagement() {
    const [tab, setTab] = useState("participants");
    return (
        <div className="h-full flex flex-col">
            <div className="px-4 md:px-8 pt-5 flex flex-wrap gap-2 border-b border-border-light dark:border-border-dark" role="tablist" aria-label="Type de badge">
                <button type="button" role="tab" aria-selected={tab === "participants"} onClick={() => setTab("participants")} className={`px-4 py-3 text-sm font-semibold border-b-2 ${tab === "participants" ? "border-primary text-primary" : "border-transparent text-text-secondary"}`}>Séminaristes</button>
                <button type="button" role="tab" aria-selected={tab === "membres"} onClick={() => setTab("membres")} className={`px-4 py-3 text-sm font-semibold border-b-2 ${tab === "membres" ? "border-primary text-primary" : "border-transparent text-text-secondary"}`}>Membres</button>
                <button type="button" role="tab" aria-selected={tab === "invites"} onClick={() => setTab("invites")} className={`px-4 py-3 text-sm font-semibold border-b-2 ${tab === "invites" ? "border-primary text-primary" : "border-transparent text-text-secondary"}`}>Invités</button>
                <button type="button" role="tab" aria-selected={tab === "autres"} onClick={() => setTab("autres")} className={`px-4 py-3 text-sm font-semibold border-b-2 ${tab === "autres" ? "border-primary text-primary" : "border-transparent text-text-secondary"}`}>Autres</button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto">{tab === "participants" ? <ParticipantBadgeManagement /> : tab === "membres" ? <MemberManagement /> : tab === "invites" ? <MemberManagement key="invites" guests /> : <OtherBadgeManagement />}</div>
        </div>
    );
}
