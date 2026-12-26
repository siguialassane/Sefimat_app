import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, ChevronDown, ChevronUp, Download, Files, RotateCcw, Search } from "lucide-react";
import { useData } from "@/contexts";
import { supabase } from "@/lib/supabase";
import { isInSecretariatScope } from "@/lib/secretariat";
import {
    CERTIFICATE_BATCH_SIZE,
    formatCertificateName,
    generateCertificatesPdf,
} from "@/lib/certificatePdf";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { notify } from "@/components/ui/toast";

const STORAGE_KEY = "sefimap_certificats_telecharges_v1";

function loadDownloadedMap() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return { participant: [], membre: [] };
        const parsed = JSON.parse(raw);
        return {
            participant: Array.isArray(parsed?.participant) ? parsed.participant : [],
            membre: Array.isArray(parsed?.membre) ? parsed.membre : [],
        };
    } catch {
        return { participant: [], membre: [] };
    }
}

export function CertificateManagement() {
    const { inscriptions } = useData();
    const [type, setType] = useState("participant");
    const [members, setMembers] = useState([]);
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("all");
    const [selectedId, setSelectedId] = useState(null);
    const [generating, setGenerating] = useState(false);
    const [activeBatchIndex, setActiveBatchIndex] = useState(null);
    const [showBatches, setShowBatches] = useState(false);
    const [downloadedMap, setDownloadedMap] = useState(loadDownloadedMap);

    useEffect(() => {
        let active = true;
        supabase.from("membres_organisation").select("id,nom,prenom,commission").order("nom").then(({ data, error }) => {
            if (!active) return;
            if (error) notify.error("Impossible de charger les membres.");
            else setMembers(data || []);
        });
        return () => { active = false; };
    }, []);

    const people = useMemo(() => {
        const base = type === "membre"
            ? members
            : inscriptions.filter((item) => item.statut === "valide" && isInSecretariatScope(item));
        return [...base].sort((a, b) => formatCertificateName(a).localeCompare(formatCertificateName(b), "fr"));
    }, [type, members, inscriptions]);

    const downloadedSet = useMemo(
        () => new Set(downloadedMap[type] || []),
        [downloadedMap, type]
    );

    const downloadedCount = useMemo(
        () => people.reduce((acc, p) => acc + (downloadedSet.has(p.id) ? 1 : 0), 0),
        [people, downloadedSet]
    );

    const remainingPeople = useMemo(
        () => people.filter((p) => !downloadedSet.has(p.id)),
        [people, downloadedSet]
    );

    const batches = useMemo(() => {
        const list = [];
        for (let i = 0; i < people.length; i += CERTIFICATE_BATCH_SIZE) {
            const slice = people.slice(i, i + CERTIFICATE_BATCH_SIZE);
            const done = slice.filter((p) => downloadedSet.has(p.id)).length;
            list.push({
                index: list.length,
                start: i + 1,
                end: i + slice.length,
                people: slice,
                done,
                complete: slice.length > 0 && done === slice.length,
            });
        }
        return list;
    }, [people, downloadedSet]);

    const filtered = useMemo(() => {
        const q = search.trim().toLocaleLowerCase("fr");
        return people.filter((person) => {
            const isDone = downloadedSet.has(person.id);
            if (statusFilter === "done" && !isDone) return false;
            if (statusFilter === "todo" && isDone) return false;
            if (!q) return true;
            const hay = `${person.nom || ""} ${person.prenom || ""} ${person.reference_id || ""} ${person.commission || ""}`.toLocaleLowerCase("fr");
            return hay.includes(q);
        });
    }, [people, downloadedSet, statusFilter, search]);

    const selected = people.find((person) => person.id === selectedId);
    const fullName = formatCertificateName(selected);
    const fontSize = Math.max(0.25, Math.min(5.7, 105 / Math.max(fullName.length, 1)));

    const markDownloaded = (ids) => {
        setDownloadedMap((prev) => {
            const current = new Set(prev[type] || []);
            ids.forEach((id) => current.add(id));
            const next = { ...prev, [type]: Array.from(current) };
            try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
            } catch {
                // ignore storage quota errors
            }
            return next;
        });
    };

    const resetDownloaded = () => {
        if (downloadedCount === 0) return;
        if (!window.confirm(`Réinitialiser les icônes "déjà téléchargé" pour tous les ${type === "membre" ? "membres" : "participants"} ?`)) {
            return;
        }
        setDownloadedMap((prev) => {
            const next = { ...prev, [type]: [] };
            try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
            } catch {
                // ignore
            }
            return next;
        });
        notify.success("Suivi des téléchargements réinitialisé.");
    };

    const changeType = (next) => {
        setType(next);
        setSelectedId(null);
        setSearch("");
        setStatusFilter("all");
    };

    const downloadSingle = async () => {
        if (!selected) return;
        setGenerating(true);
        try {
            const slug = fullName.replace(/[^\p{L}\p{N}]+/gu, "-");
            await generateCertificatesPdf({
                people: [selected],
                type,
                fileName: `certificat-${type}-${slug}.pdf`,
            });
            markDownloaded([selected.id]);
            notify.success(`Certificat de ${fullName} téléchargé.`);
        } catch (error) {
            notify.error(error.message || "Impossible de générer le certificat.");
        } finally {
            setGenerating(false);
        }
    };

    const downloadBatch = async (batchPeople, label, batchIdx = null) => {
        if (!batchPeople.length) return;
        setGenerating(true);
        setActiveBatchIndex(batchIdx);
        try {
            await generateCertificatesPdf({
                people: batchPeople,
                type,
                fileName: `certificats-${type}-${label}.pdf`,
            });
            markDownloaded(batchPeople.map((p) => p.id));
            notify.success(`PDF de ${batchPeople.length} certificat(s) A4 téléchargé.`);
        } catch (error) {
            notify.error(error.message || "Impossible de générer le PDF groupé.");
        } finally {
            setGenerating(false);
            setActiveBatchIndex(null);
        }
    };

    const downloadNextBatch = () => {
        const nextSlice = remainingPeople.slice(0, CERTIFICATE_BATCH_SIZE);
        if (!nextSlice.length) return;
        const startNum = downloadedCount + 1;
        const endNum = downloadedCount + nextSlice.length;
        downloadBatch(nextSlice, `lot-${startNum}-a-${endNum}`, -1);
    };

    const progressPct = people.length > 0 ? Math.round((downloadedCount / people.length) * 100) : 0;

    return (
        <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6">
            <header>
                <h1 className="text-2xl md:text-3xl font-bold text-text-main dark:text-white">Certificats</h1>
                <p className="mt-1 text-sm text-text-secondary">
                    Téléchargez les certificats individuellement ou par lots groupés de {CERTIFICATE_BATCH_SIZE} pages A4.
                </p>
            </header>

            <div className="flex gap-2 border-b border-border-light dark:border-border-dark" role="tablist" aria-label="Type de certificat">
                <button type="button" role="tab" aria-selected={type === "participant"} onClick={() => changeType("participant")} className={"px-4 py-3 text-sm font-semibold border-b-2 " + (type === "participant" ? "border-primary text-primary" : "border-transparent text-text-secondary")}>Participants</button>
                <button type="button" role="tab" aria-selected={type === "membre"} onClick={() => changeType("membre")} className={"px-4 py-3 text-sm font-semibold border-b-2 " + (type === "membre" ? "border-primary text-primary" : "border-transparent text-text-secondary")}>Membres</button>
            </div>

            {/* Barre de téléchargement groupé par lots de 20 */}
            <Card className="p-4 sm:p-5 space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1">
                        <div className="flex items-center gap-2">
                            <Files className="h-5 w-5 text-primary" />
                            <h2 className="font-semibold text-text-main dark:text-white">
                                Téléchargement groupé ({CERTIFICATE_BATCH_SIZE} certificats / PDF A4)
                            </h2>
                        </div>
                        <p className="text-sm text-text-secondary">
                            <strong className="text-emerald-600 dark:text-emerald-400">{downloadedCount}</strong> / {people.length} téléchargé{downloadedCount > 1 ? "s" : ""} ({progressPct}%)
                            {remainingPeople.length > 0 ? ` · ${remainingPeople.length} restant${remainingPeople.length > 1 ? "s" : ""}` : " · Tout est téléchargé !"}
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            className="gap-2"
                            onClick={downloadNextBatch}
                            disabled={generating || remainingPeople.length === 0}
                        >
                            <Download className="h-4 w-4" />
                            {generating && activeBatchIndex === -1
                                ? "Génération..."
                                : remainingPeople.length === 0
                                    ? "Tous téléchargés"
                                    : `Télécharger les ${Math.min(CERTIFICATE_BATCH_SIZE, remainingPeople.length)} suivants`}
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            className="gap-1.5"
                            onClick={() => setShowBatches((v) => !v)}
                            disabled={batches.length === 0}
                        >
                            Lots ({batches.length})
                            {showBatches ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                        </Button>
                        {downloadedCount > 0 && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="gap-1.5 text-text-secondary"
                                onClick={resetDownloaded}
                                disabled={generating}
                                title="Réinitialiser le suivi des certificats téléchargés"
                            >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Réinitialiser
                            </Button>
                        )}
                    </div>
                </div>

                {/* Barre de progression */}
                <div className="h-2 w-full rounded-full bg-border-light dark:bg-border-dark overflow-hidden">
                    <div
                        className="h-full bg-emerald-500 transition-all duration-300"
                        style={{ width: `${progressPct}%` }}
                    />
                </div>

                {/* Grille détaillée des lots de 20 */}
                {showBatches && batches.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2 pt-1">
                        {batches.map((batch) => {
                            const isBusy = generating && activeBatchIndex === batch.index;
                            return (
                                <button
                                    key={batch.index}
                                    type="button"
                                    disabled={generating}
                                    onClick={() => downloadBatch(
                                        batch.people,
                                        `lot-${String(batch.index + 1).padStart(2, "0")}-${batch.start}-a-${batch.end}`,
                                        batch.index
                                    )}
                                    className={
                                        "flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors " +
                                        (batch.complete
                                            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15"
                                            : "border-border-light dark:border-border-dark hover:bg-primary/5 text-text-main dark:text-white")
                                    }
                                >
                                    <div className="min-w-0">
                                        <div className="font-semibold truncate">
                                            {isBusy ? "Génération..." : `Lot ${batch.index + 1}`}
                                        </div>
                                        <div className="text-[11px] opacity-75">
                                            #{batch.start}–{batch.end} ({batch.done}/{batch.people.length})
                                        </div>
                                    </div>
                                    {batch.complete ? (
                                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                    ) : (
                                        <Download className="h-3.5 w-3.5 shrink-0 opacity-60" />
                                    )}
                                </button>
                            );
                        })}
                    </div>
                )}
            </Card>

            <div className="grid lg:grid-cols-[minmax(260px,1fr)_minmax(0,2fr)] gap-6">
                <Card className="overflow-hidden">
                    <div className="p-4 border-b border-border-light dark:border-border-dark space-y-3">
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-secondary" />
                            <Input className="pl-10" placeholder="Rechercher un nom ou code..." value={search} onChange={(event) => setSearch(event.target.value)} />
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            {[
                                { id: "all", label: `Tous (${people.length})` },
                                { id: "todo", label: `À faire (${remainingPeople.length})` },
                                { id: "done", label: `Faits (${downloadedCount})` },
                            ].map((opt) => (
                                <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => setStatusFilter(opt.id)}
                                    className={
                                        "px-2.5 py-1 rounded-full text-xs font-medium transition-colors " +
                                        (statusFilter === opt.id
                                            ? "bg-primary text-white"
                                            : "bg-border-light/60 dark:bg-border-dark text-text-secondary hover:text-text-main dark:hover:text-white")
                                    }
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                        <p className="text-xs text-text-secondary">{filtered.length} personne{filtered.length !== 1 ? "s" : ""} affichée{filtered.length !== 1 ? "s" : ""}</p>
                    </div>
                    <div className="max-h-[600px] overflow-y-auto divide-y divide-border-light dark:divide-border-dark">
                        {filtered.length === 0 ? (
                            <p className="p-5 text-sm text-text-secondary">Aucune personne trouvée.</p>
                        ) : filtered.map((person) => {
                            const isDone = downloadedSet.has(person.id);
                            return (
                                <button
                                    type="button"
                                    key={person.id}
                                    onClick={() => setSelectedId(person.id)}
                                    className={"w-full p-4 text-left hover:bg-primary/5 flex items-center justify-between gap-3 " + (person.id === selectedId ? "bg-primary/10" : "")}
                                >
                                    <div className="min-w-0">
                                        <span className="block font-semibold text-text-main dark:text-white truncate">{person.nom} {person.prenom}</span>
                                        <span className="block text-xs text-text-secondary mt-1 truncate">{type === "membre" ? person.commission : person.reference_id || "Participant"}</span>
                                    </div>
                                    {isDone && (
                                        <span
                                            className="shrink-0 inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400"
                                            title="Certificat déjà téléchargé"
                                            aria-label="Certificat déjà téléchargé"
                                        >
                                            <CheckCircle2 className="h-5 w-5" />
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </Card>

                <Card className="p-4 sm:p-5 min-w-0">
                    <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
                        <div className="flex items-center gap-2">
                            <h2 className="font-semibold">Prévisualisation</h2>
                            {selected && downloadedSet.has(selected.id) && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Déjà téléchargé
                                </span>
                            )}
                        </div>
                        <Button className="gap-2" onClick={downloadSingle} disabled={!selected || generating}>
                            <Download className="h-4 w-4" />
                            {generating && activeBatchIndex === null ? "Génération..." : "Télécharger le PDF"}
                        </Button>
                    </div>
                    <div style={{ width: "100%", position: "relative", containerType: "inline-size", background: "#fff" }}>
                        <img src={type === "membre" ? "/images/certificat-membre.png" : "/images/certificat-participant.png"} alt={type === "membre" ? "Certificat de remerciement" : "Certificat de participation"} style={{ display: "block", width: "100%", height: "auto" }} crossOrigin="anonymous" />
                        {type === "membre" && <div aria-hidden="true" style={{ position: "absolute", left: "12%", width: "76%", top: "45%", height: "8.8%", backgroundColor: "#fff" }} />}
                        {fullName && <div style={{ position: "absolute", left: "12%", width: "76%", top: "44.5%", height: "9%", display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", color: "#000", fontFamily: "Arial, sans-serif", fontWeight: 900, lineHeight: 1, fontSize: fontSize + "cqw", whiteSpace: "nowrap" }}>{fullName}</div>}
                    </div>
                    {!selected && <p className="mt-3 text-sm text-text-secondary">Choisissez une personne dans la liste pour prévisualiser ou télécharger son certificat individuel.</p>}
                </Card>
            </div>
        </div>
    );
}
