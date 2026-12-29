import { useCallback, useEffect, useMemo, useState } from "react";
import { Building2, CheckCircle2, Download, RotateCcw, Search } from "lucide-react";
import { useData } from "@/contexts";
import { supabase } from "@/lib/supabase";
import { isInSecretariatScope } from "@/lib/secretariat";
import {
    formatCertificateName,
    generateCertificatesPdf,
    SOUVENIR_BODY_PARAGRAPHS,
    SOUVENIR_CLOSING_TEXT,
} from "@/lib/certificatePdf";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { notify } from "@/components/ui/toast";

const STORAGE_KEY = "sefimap_certificats_telecharges_v1";

function loadDownloadedMap() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return { participant: [], membre: [], souvenir: [] };
        const parsed = JSON.parse(raw);
        return {
            participant: Array.isArray(parsed?.participant) ? parsed.participant : [],
            membre: Array.isArray(parsed?.membre) ? parsed.membre : [],
            souvenir: Array.isArray(parsed?.souvenir) ? parsed.souvenir : [],
        };
    } catch {
        return { participant: [], membre: [], souvenir: [] };
    }
}

function slugify(value) {
    return String(value || "groupe")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-zA-Z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .toLowerCase() || "groupe";
}

export function CertificateManagement() {
    const { inscriptions, dortoirs } = useData();
    const [type, setType] = useState("participant");
    const [members, setMembers] = useState([]);
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("all");
    const [groupFilter, setGroupFilter] = useState("all");
    const [selectedId, setSelectedId] = useState(null);
    const [generating, setGenerating] = useState(false);
    const [activeGroupKey, setActiveGroupKey] = useState(null);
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

    const dortoirNameById = useMemo(() => {
        const map = new Map();
        for (const d of dortoirs || []) {
            map.set(d.id, d.nom);
        }
        return map;
    }, [dortoirs]);

    const emptyGroupLabel = type === "membre" ? "Sans commission" : "Sans dortoir";
    const groupNoun = type === "membre" ? "commission" : "dortoir";
    const groupNounPlural = type === "membre" ? "commissions" : "dortoirs";

    const getGroupName = useCallback((person) => {
        if (type === "membre") {
            return (person.commission || "").trim() || "Sans commission";
        }
        return (
            person.dortoir?.nom ||
            (person.dortoir_id ? dortoirNameById.get(person.dortoir_id) : "") ||
            "Sans dortoir"
        );
    }, [type, dortoirNameById]);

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

    const remainingCount = Math.max(0, people.length - downloadedCount);

    const groups = useMemo(() => {
        const map = new Map();
        for (const person of people) {
            const name = getGroupName(person);
            if (!map.has(name)) map.set(name, []);
            map.get(name).push(person);
        }
        return Array.from(map.entries())
            .sort(([a], [b]) => {
                if (a === emptyGroupLabel) return 1;
                if (b === emptyGroupLabel) return -1;
                return a.localeCompare(b, "fr");
            })
            .map(([name, list]) => {
                const done = list.filter((p) => downloadedSet.has(p.id)).length;
                return {
                    key: name,
                    name,
                    people: list,
                    done,
                    complete: list.length > 0 && done === list.length,
                };
            });
    }, [people, getGroupName, emptyGroupLabel, downloadedSet]);

    const nextPendingGroup = useMemo(
        () => groups.find((g) => !g.complete) || null,
        [groups]
    );

    const filtered = useMemo(() => {
        const q = search.trim().toLocaleLowerCase("fr");
        return people.filter((person) => {
            const isDone = downloadedSet.has(person.id);
            if (statusFilter === "done" && !isDone) return false;
            if (statusFilter === "todo" && isDone) return false;
            const grp = getGroupName(person);
            if (groupFilter !== "all" && grp !== groupFilter) return false;
            if (!q) return true;
            const hay = `${person.nom || ""} ${person.prenom || ""} ${person.reference_id || ""} ${grp}`.toLocaleLowerCase("fr");
            return hay.includes(q);
        });
    }, [people, downloadedSet, statusFilter, groupFilter, search, getGroupName]);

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
        const docLabel = type === "souvenir" ? "cartes souvenir" : "certificats";
        if (!window.confirm(`Réinitialiser les icônes "déjà téléchargé" (${docLabel}) pour tous les ${type === "membre" ? "membres" : "participants"} ?`)) {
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
        setGroupFilter("all");
    };

    const downloadSingle = async () => {
        if (!selected) return;
        setGenerating(true);
        setActiveGroupKey(null);
        try {
            const slug = slugify(fullName);
            const prefix = type === "souvenir" ? "carte-souvenir" : `certificat-${type}`;
            await generateCertificatesPdf({
                people: [selected],
                type,
                fileName: `${prefix}-${slug}.pdf`,
            });
            markDownloaded([selected.id]);
            notify.success(`${type === "souvenir" ? "Carte souvenir" : "Certificat"} de ${fullName} téléchargé${type === "souvenir" ? "e" : ""}.`);
        } catch (error) {
            notify.error(error.message || "Impossible de générer le certificat.");
        } finally {
            setGenerating(false);
        }
    };

    const downloadGroup = async (group) => {
        if (!group || !group.people.length) return;
        setGenerating(true);
        setActiveGroupKey(group.key);
        try {
            const batchPrefix = type === "souvenir" ? "cartes-souvenir" : "certificats";
            await generateCertificatesPdf({
                people: group.people,
                type,
                fileName: `${batchPrefix}-${groupNoun}-${slugify(group.name)}-${group.people.length}p.pdf`,
            });
            markDownloaded(group.people.map((p) => p.id));
            notify.success(`${group.name} : PDF de ${group.people.length} ${type === "souvenir" ? "carte(s) souvenir" : "certificat(s)"} A4 téléchargé.`);
        } catch (error) {
            notify.error(error.message || "Impossible de générer le PDF du groupe.");
        } finally {
            setGenerating(false);
            setActiveGroupKey(null);
        }
    };

    const progressPct = people.length > 0 ? Math.round((downloadedCount / people.length) * 100) : 0;
    const completedGroupsCount = groups.filter((g) => g.complete).length;

    return (
        <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6">
            <header>
                <h1 className="text-2xl md:text-3xl font-bold text-text-main dark:text-white">Certificats</h1>
                <p className="mt-1 text-sm text-text-secondary">
                    Téléchargez les certificats individuellement ou en PDF groupé complet par {groupNoun} (1 page A4 par personne).
                </p>
            </header>

            <div className="flex flex-wrap gap-2 border-b border-border-light dark:border-border-dark" role="tablist" aria-label="Type de certificat">
                <button type="button" role="tab" aria-selected={type === "participant"} onClick={() => changeType("participant")} className={"px-4 py-3 text-sm font-semibold border-b-2 " + (type === "participant" ? "border-primary text-primary" : "border-transparent text-text-secondary")}>Participants</button>
                <button type="button" role="tab" aria-selected={type === "membre"} onClick={() => changeType("membre")} className={"px-4 py-3 text-sm font-semibold border-b-2 " + (type === "membre" ? "border-primary text-primary" : "border-transparent text-text-secondary")}>Membres</button>
                <button type="button" role="tab" aria-selected={type === "souvenir"} onClick={() => changeType("souvenir")} className={"px-4 py-3 text-sm font-semibold border-b-2 " + (type === "souvenir" ? "border-primary text-primary" : "border-transparent text-text-secondary")}>Carte Souvenir</button>
            </div>

            {/* Téléchargement groupé par dortoir (ou commission pour les membres) */}
            <Card className="p-4 sm:p-5 space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1">
                        <div className="flex items-center gap-2">
                            <Building2 className="h-5 w-5 text-primary" />
                            <h2 className="font-semibold text-text-main dark:text-white">
                                Téléchargement groupé par {groupNoun} ({groups.length} {groupNounPlural})
                            </h2>
                        </div>
                        <p className="text-sm text-text-secondary">
                            <strong className="text-emerald-600 dark:text-emerald-400">{downloadedCount}</strong> / {people.length} téléchargé{downloadedCount > 1 ? "s" : ""} ({progressPct}%)
                            {" · "}
                            <strong>{completedGroupsCount}</strong> / {groups.length} {groupNounPlural} terminé{completedGroupsCount > 1 ? "s" : ""}
                            {remainingCount > 0 ? ` · ${remainingCount} restant${remainingCount > 1 ? "s" : ""}` : " · Tout est téléchargé !"}
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            className="gap-2"
                            onClick={() => nextPendingGroup && downloadGroup(nextPendingGroup)}
                            disabled={generating || !nextPendingGroup}
                        >
                            <Download className="h-4 w-4" />
                            {generating && activeGroupKey
                                ? "Génération..."
                                : !nextPendingGroup
                                    ? `Tous les ${groupNounPlural} faits`
                                    : `Suivant : ${nextPendingGroup.name} (${nextPendingGroup.people.length})`}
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

                {/* Grille de tous les dortoirs / commissions */}
                {groups.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 pt-1">
                        {groups.map((group) => {
                            const isBusy = generating && activeGroupKey === group.key;
                            return (
                                <button
                                    key={group.key}
                                    type="button"
                                    disabled={generating}
                                    onClick={() => downloadGroup(group)}
                                    className={
                                        "flex items-center justify-between gap-2.5 rounded-lg border px-3.5 py-2.5 text-left transition-colors " +
                                        (group.complete
                                            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15"
                                            : "border-border-light dark:border-border-dark hover:bg-primary/5 text-text-main dark:text-white")
                                    }
                                >
                                    <div className="min-w-0">
                                        <div className="font-semibold text-sm truncate" title={group.name}>
                                            {isBusy ? "Génération PDF..." : group.name}
                                        </div>
                                        <div className="text-xs opacity-75 mt-0.5">
                                            {group.people.length} page{group.people.length > 1 ? "s" : ""} A4 · {group.done}/{group.people.length} fait{group.done > 1 ? "s" : ""}
                                        </div>
                                    </div>
                                    {group.complete ? (
                                        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                    ) : (
                                        <Download className="h-4 w-4 shrink-0 opacity-70" />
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
                        <Select
                            aria-label={`Filtrer par ${groupNoun}`}
                            value={groupFilter}
                            onChange={(e) => setGroupFilter(e.target.value)}
                        >
                            <option value="all">Tous les {groupNounPlural} ({people.length})</option>
                            {groups.map((g) => (
                                <option key={g.key} value={g.key}>
                                    {g.name} ({g.people.length})
                                </option>
                            ))}
                        </Select>
                        <div className="flex flex-wrap gap-1.5">
                            {[
                                { id: "all", label: `Tous (${people.length})` },
                                { id: "todo", label: `À faire (${remainingCount})` },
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
                            const grp = getGroupName(person);
                            return (
                                <button
                                    type="button"
                                    key={person.id}
                                    onClick={() => setSelectedId(person.id)}
                                    className={"w-full p-4 text-left hover:bg-primary/5 flex items-center justify-between gap-3 " + (person.id === selectedId ? "bg-primary/10" : "")}
                                >
                                    <div className="min-w-0">
                                        <span className="block font-semibold text-text-main dark:text-white truncate">{person.nom} {person.prenom}</span>
                                        <span className="block text-xs text-text-secondary mt-1 truncate">
                                            {type === "membre" ? grp : `${person.reference_id || "Participant"} · ${grp}`}
                                        </span>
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
                            {generating && !activeGroupKey ? "Génération..." : "Télécharger le PDF"}
                        </Button>
                    </div>
                    {type === "souvenir" ? (
                        <div
                            style={{
                                width: "100%",
                                aspectRatio: "297 / 210",
                                position: "relative",
                                containerType: "inline-size",
                                background: "#fff",
                                border: "3px solid #D97706",
                                boxShadow: "inset 0 0 0 3px #fff, inset 0 0 0 4px #EA9E4A",
                                padding: "3.5% 4%",
                                display: "flex",
                                flexDirection: "column",
                                overflow: "hidden",
                            }}
                        >
                            {/* En-tête officiel SEFIMAP */}
                            <img
                                src="/images/entete-sefimap.png"
                                alt="En-tête AEEMCI SEFIMAP"
                                style={{ width: "100%", height: "auto", display: "block", flexShrink: 0 }}
                            />
                            <div
                                style={{
                                    width: "38%",
                                    height: "1.5px",
                                    background: "#166534",
                                    margin: "1% auto 2.5%",
                                    flexShrink: 0,
                                }}
                            />

                            {/* Corps : Photo à gauche + Texte et filigrane à droite */}
                            <div style={{ flex: 1, display: "grid", gridTemplateColumns: "39% 1fr", gap: "4%", minHeight: 0, alignItems: "center" }}>
                                {/* Photo entière proportionnelle */}
                                <div
                                    style={{
                                        width: "100%",
                                        height: "100%",
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        minHeight: 0,
                                    }}
                                >
                                    {selected?.photo_url ? (
                                        <img
                                            src={selected.photo_url}
                                            alt={fullName}
                                            crossOrigin="anonymous"
                                            style={{
                                                maxWidth: "100%",
                                                maxHeight: "100%",
                                                objectFit: "contain",
                                                border: "1px solid #CBD5E1",
                                                display: "block",
                                            }}
                                        />
                                    ) : (
                                        <div
                                            style={{
                                                width: "100%",
                                                height: "100%",
                                                background: "#F1F5F9",
                                                border: "1px solid #CBD5E1",
                                                display: "flex",
                                                alignItems: "center",
                                                justifyContent: "center",
                                                color: "#64748B",
                                                fontWeight: 700,
                                                fontSize: "4cqw",
                                            }}
                                        >
                                            {selected ? `${(selected.nom || "?")[0] || ""}${(selected.prenom || "")[0] || ""}`.toUpperCase() : "PHOTO"}
                                        </div>
                                    )}
                                </div>

                                {/* Colonne texte + filigrane 50enaire */}
                                <div
                                    style={{
                                        position: "relative",
                                        height: "100%",
                                        display: "flex",
                                        flexDirection: "column",
                                        justifyContent: "center",
                                        gap: "5%",
                                        padding: "0 2%",
                                    }}
                                >
                                    <img
                                        src="/images/filigrane-50enaire.png"
                                        alt=""
                                        aria-hidden="true"
                                        style={{
                                            position: "absolute",
                                            top: "52%",
                                            left: "50%",
                                            transform: "translate(-50%, -50%)",
                                            width: "75%",
                                            opacity: 0.14,
                                            pointerEvents: "none",
                                            userSelect: "none",
                                        }}
                                    />
                                    <div
                                        style={{
                                            position: "relative",
                                            textAlign: "center",
                                            color: "#000",
                                            fontFamily: "Arial, sans-serif",
                                            fontWeight: 900,
                                            lineHeight: 1.15,
                                            fontSize: `${Math.max(2.2, Math.min(3.8, 56 / Math.max((fullName || "NOM PRÉNOM").length, 10)))}cqw`,
                                        }}
                                    >
                                        {fullName || "NOM ET PRÉNOM"}
                                    </div>
                                    <div
                                        style={{
                                            position: "relative",
                                            display: "flex",
                                            flexDirection: "column",
                                            gap: "0.9cqw",
                                        }}
                                    >
                                        {SOUVENIR_BODY_PARAGRAPHS.map((paragraph, idx) => (
                                            <p
                                                key={idx}
                                                style={{
                                                    color: "#1E293B",
                                                    fontFamily: "Arial, sans-serif",
                                                    fontSize: "1.35cqw",
                                                    lineHeight: 1.45,
                                                    margin: 0,
                                                }}
                                            >
                                                {paragraph}
                                            </p>
                                        ))}
                                    </div>
                                    <p
                                        style={{
                                            position: "relative",
                                            color: "#000",
                                            fontFamily: "Arial, sans-serif",
                                            fontWeight: 700,
                                            fontSize: "1.55cqw",
                                            textAlign: "center",
                                            margin: "1.5% 0 0",
                                        }}
                                    >
                                        {SOUVENIR_CLOSING_TEXT}
                                    </p>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div style={{ width: "100%", position: "relative", containerType: "inline-size", background: "#fff" }}>
                            <img src={type === "membre" ? "/images/certificat-membre.png" : "/images/certificat-participant.png"} alt={type === "membre" ? "Certificat de remerciement" : "Certificat de participation"} style={{ display: "block", width: "100%", height: "auto" }} crossOrigin="anonymous" />
                            {type === "membre" && <div aria-hidden="true" style={{ position: "absolute", left: "12%", width: "76%", top: "45%", height: "8.8%", backgroundColor: "#fff" }} />}
                            {fullName && <div style={{ position: "absolute", left: "12%", width: "76%", top: "44.5%", height: "9%", display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", color: "#000", fontFamily: "Arial, sans-serif", fontWeight: 900, lineHeight: 1, fontSize: fontSize + "cqw", whiteSpace: "nowrap" }}>{fullName}</div>}
                        </div>
                    )}
                    {!selected && <p className="mt-3 text-sm text-text-secondary">Choisissez une personne dans la liste pour prévisualiser ou télécharger son certificat individuel.</p>}
                </Card>
            </div>
        </div>
    );
}
