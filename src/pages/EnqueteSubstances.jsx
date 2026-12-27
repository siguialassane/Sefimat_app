import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    BarChart3,
    Check,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    ClipboardList,
    RefreshCw,
    RotateCcw,
    Save,
    Search,
    ShieldCheck,
    UserCheck,
    UserRound,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { notify } from "@/components/ui/toast";
import {
    ALL_QUESTIONS,
    ENQUETE_SECTIONS,
    sexeLabelFromInscription,
    trancheAgeFromNumber,
} from "@/lib/enqueteQuestions";
import "./reporting.css";

const ENQUETEUR_STORAGE_KEY = "sefimap_enqueteur_nom_v1";
const pct = (pos, val) => (val > 0 ? `${((pos / val) * 100).toFixed(1).replace(".", ",")} %` : "—");

function QuestionField({ question, answers, onSingle, onMulti, onOther, onText, disabled }) {
    const val = answers[question.key];
    const otherKey = `${question.key}_autre`;

    if (question.type === "text") {
        return (
            <div className="space-y-2 pt-3 border-t border-border-light dark:border-border-dark first:border-t-0 first:pt-0">
                <p className="font-semibold text-sm sm:text-base text-text-main dark:text-white leading-snug">
                    <span className="text-emerald-600 dark:text-emerald-400 mr-1.5">{question.number}.</span>
                    {question.label}
                </p>
                {question.hint && <p className="text-xs text-text-secondary">{question.hint}</p>}
                <textarea
                    rows={4}
                    disabled={disabled}
                    value={val || ""}
                    onChange={(e) => onText(question.key, e.target.value)}
                    placeholder={question.placeholder || "Votre réponse…"}
                    className="w-full"
                />
            </div>
        );
    }

    const isMulti = question.type === "multi";
    const selectedList = isMulti ? (Array.isArray(val) ? val : []) : [];
    const showOtherInput = question.otherOption && (isMulti ? selectedList.includes(question.otherOption) : val === question.otherOption);

    return (
        <div className="space-y-2.5 pt-4 border-t border-border-light dark:border-border-dark first:border-t-0 first:pt-0">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-semibold text-sm sm:text-base text-text-main dark:text-white leading-snug">
                    <span className="text-emerald-600 dark:text-emerald-400 mr-1.5">{question.number}.</span>
                    {question.label}
                </p>
                <span className="text-[11px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-text-secondary shrink-0">
                    {isMulti ? "Plusieurs choix" : "1 seul choix"}
                </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {question.options.map((opt) => {
                    const checked = isMulti ? selectedList.includes(opt) : val === opt;
                    return (
                        <button
                            key={opt}
                            type="button"
                            disabled={disabled}
                            onClick={() => (isMulti ? onMulti(question, opt) : onSingle(question.key, opt))}
                            aria-pressed={checked}
                            className={`min-h-[44px] w-full text-left px-3.5 py-2.5 rounded-xl border text-sm transition-all flex items-center gap-3 cursor-pointer ${
                                checked
                                    ? "border-emerald-600 bg-emerald-50 text-emerald-900 dark:bg-emerald-900/30 dark:text-emerald-100 dark:border-emerald-500 font-semibold"
                                    : "border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark text-text-main dark:text-gray-200 hover:border-emerald-400"
                            }`}
                        >
                            <span
                                className={`h-5 w-5 shrink-0 flex items-center justify-center border transition-colors ${
                                    isMulti ? "rounded-md" : "rounded-full"
                                } ${
                                    checked
                                        ? "bg-emerald-600 border-emerald-600 text-white"
                                        : "border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900"
                                }`}
                            >
                                {checked && (isMulti ? <Check className="h-3.5 w-3.5" /> : <span className="h-2 w-2 rounded-full bg-white" />)}
                            </span>
                            <span className="leading-snug">{opt}</span>
                        </button>
                    );
                })}
            </div>

            {showOtherInput && (
                <div className="pt-1">
                    <Input
                        value={answers[otherKey] || ""}
                        disabled={disabled}
                        onChange={(e) => onOther(otherKey, e.target.value)}
                        placeholder={question.otherPlaceholder || "Préciser…"}
                        maxLength={180}
                    />
                </div>
            )}
        </div>
    );
}

export function EnqueteSubstances() {
    const [mode, setMode] = useState("form"); // form | stats
    const [searchTerm, setSearchTerm] = useState("");
    const [candidates, setCandidates] = useState([]);
    const [searching, setSearching] = useState(false);
    const [selected, setSelected] = useState(null);

    const [sectionIdx, setSectionIdx] = useState(0);
    const [answers, setAnswers] = useState({});
    const [saving, setSaving] = useState(false);
    const [submitted, setSubmitted] = useState(null);
    const [agentModalOpen, setAgentModalOpen] = useState(false);
    const [agentName, setAgentName] = useState(() => {
        try {
            return localStorage.getItem(ENQUETEUR_STORAGE_KEY) || "";
        } catch {
            return "";
        }
    });

    const [stats, setStats] = useState(null);
    const [loadingStats, setLoadingStats] = useState(false);
    const tabsRef = useRef(null);

    // Recherche debouncée des séminaristes >= 10 ans
    useEffect(() => {
        if (selected || mode !== "form") return;
        let active = true;
        const timer = setTimeout(async () => {
            setSearching(true);
            try {
                const { data, error } = await supabase.rpc("rechercher_seminaristes_enquete", {
                    p_terme: searchTerm.trim(),
                });
                if (error) throw error;
                if (active) setCandidates(data || []);
            } catch (err) {
                console.error("Erreur recherche séminaristes:", err);
                if (active) notify.error("Impossible de charger la liste des séminaristes.");
            } finally {
                if (active) setSearching(false);
            }
        }, searchTerm ? 250 : 0);
        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [searchTerm, selected, mode]);

    // Scroll doux de l'onglet actif sur mobile (identique à CellReporting)
    useEffect(() => {
        const tabs = tabsRef.current;
        const activeBtn = tabs?.querySelector("[aria-pressed=true]");
        if (activeBtn && tabs) {
            const left = activeBtn.offsetLeft - tabs.offsetLeft;
            const right = left + activeBtn.clientWidth;
            if (left < tabs.scrollLeft) tabs.scrollLeft = left;
            else if (right > tabs.scrollLeft + tabs.clientWidth) tabs.scrollLeft = right - tabs.clientWidth;
        }
    }, [sectionIdx]);

    const loadStats = useCallback(async () => {
        setLoadingStats(true);
        try {
            const { data, error } = await supabase.rpc("stats_enquete_substances");
            if (error) throw error;
            setStats(data);
        } catch (err) {
            console.error("Erreur stats enquête:", err);
            notify.error("Impossible de charger les indicateurs.");
        } finally {
            setLoadingStats(false);
        }
    }, []);

    const openStatsMode = useCallback(() => {
        setMode("stats");
        loadStats();
    }, [loadStats]);

    const handleSelectSeminariste = (person) => {
        if (person.deja_repondu) {
            notify.warning(`${person.nom} ${person.prenom} (${person.reference_id}) a déjà rempli ce questionnaire.`, {
                title: "Déjà enregistré",
            });
            return;
        }
        setSelected(person);
        setSubmitted(null);
        setSectionIdx(0);
        setAnswers({
            q1: sexeLabelFromInscription(person.sexe),
            q2: trancheAgeFromNumber(person.age),
        });
    };

    const handleSingle = (key, option) => {
        setAnswers((prev) => ({ ...prev, [key]: option }));
    };

    const handleMulti = (question, option) => {
        setAnswers((prev) => {
            const current = Array.isArray(prev[question.key]) ? prev[question.key] : [];
            const exclusives = question.exclusiveOptions || [];
            if (current.includes(option)) {
                return { ...prev, [question.key]: current.filter((item) => item !== option) };
            }
            if (exclusives.includes(option)) {
                return { ...prev, [question.key]: [option] };
            }
            return {
                ...prev,
                [question.key]: [...current.filter((item) => !exclusives.includes(item)), option],
            };
        });
    };

    const handleOther = (otherKey, value) => {
        setAnswers((prev) => ({ ...prev, [otherKey]: value }));
    };

    const handleText = (key, value) => {
        setAnswers((prev) => ({ ...prev, [key]: value }));
    };

    const answeredCount = useMemo(() => {
        return ALL_QUESTIONS.filter((q) => {
            const v = answers[q.key];
            if (q.type === "multi") return Array.isArray(v) && v.length > 0;
            return Boolean(String(v || "").trim());
        }).length;
    }, [answers]);

    const sectionAnswered = (sec) =>
        sec.questions.filter((q) => {
            const v = answers[q.key];
            if (q.type === "multi") return Array.isArray(v) && v.length > 0;
            return Boolean(String(v || "").trim());
        }).length;

    const handleRequestSubmit = () => {
        if (!selected) return;
        const missingRequired = ["q1", "q2", "q3", "q4", "q5"].filter((k) => !answers[k]);
        if (missingRequired.length > 0) {
            notify.warning("Veuillez compléter les questions de base (Section I et Q5) avant d'enregistrer.", {
                title: "Questionnaire incomplet",
            });
            setSectionIdx(0);
            return;
        }
        setAgentModalOpen(true);
    };

    const handleConfirmSubmit = async (e) => {
        e.preventDefault();
        if (!selected) return;
        const cleanAgent = agentName.trim();
        if (cleanAgent.length < 3) {
            notify.warning("Veuillez saisir votre nom complet (3 caractères minimum).", {
                title: "Nom requis",
            });
            return;
        }
        try {
            localStorage.setItem(ENQUETEUR_STORAGE_KEY, cleanAgent);
        } catch {
            // ignore storage errors
        }
        setSaving(true);
        try {
            const { error } = await supabase.from("enquete_substances").insert({
                inscription_id: selected.id,
                sexe_declare: answers.q1 || null,
                tranche_age: answers.q2 || null,
                classe: answers.q3 || null,
                classe_autre: answers.q3 === "Autre" ? (answers.q3_autre || "").trim() || null : null,
                reponses: answers,
                saisi_par: cleanAgent,
            });
            if (error) {
                if (error.code === "23505") {
                    throw new Error("Ce séminariste a déjà un questionnaire enregistré.");
                }
                throw error;
            }
            const finishedId = selected.id;
            setCandidates((prev) => prev.filter((p) => p.id !== finishedId));
            setSubmitted({
                reference_id: selected.reference_id,
                nom: selected.nom,
                prenom: selected.prenom,
                answeredCount,
                saisiPar: cleanAgent,
            });
            setAgentModalOpen(false);
            setSelected(null);
            setAnswers({});
            setSectionIdx(0);
            notify.success("Questionnaire enregistré avec succès.", { title: "Enregistrement réussi" });
        } catch (err) {
            console.error("Erreur enregistrement enquête:", err);
            notify.error(err.message || "Impossible d'enregistrer le questionnaire.", { title: "Erreur" });
        } finally {
            setSaving(false);
        }
    };

    const currentSection = ENQUETE_SECTIONS[sectionIdx];

    return (
        <main className="report-shell">
            <header className="report-header">
                <div className="report-bar">
                    <Logo className="h-9 w-9" />
                    <div className="mr-auto">
                        <strong>SEFIMAP</strong>
                        <small>Enquête Prévention (10 ans et +)</small>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <Button
                            variant={mode === "form" ? "default" : "outline"}
                            size="sm"
                            className="gap-1.5"
                            onClick={() => setMode("form")}
                        >
                            <ClipboardList className="h-4 w-4" />
                            <span className="hidden sm:inline">Questionnaire</span>
                        </Button>
                        <Button
                            variant={mode === "stats" ? "default" : "outline"}
                            size="sm"
                            className="gap-1.5"
                            onClick={openStatsMode}
                        >
                            <BarChart3 className="h-4 w-4" />
                            <span className="hidden sm:inline">Indicateurs</span>
                        </Button>
                        <ThemeToggle />
                    </div>
                </div>
            </header>

            <div className={mode === "stats" ? "report-content wide" : "report-content"}>
                {mode === "stats" ? (
                    <>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h1>Indicateurs collectifs — Guide d'exploitation</h1>
                                <p className="report-muted mt-1">
                                    Données agrégées uniquement (aucun score individuel, aucune identification).
                                </p>
                            </div>
                            <Button variant="outline" size="sm" className="gap-2" onClick={loadStats} disabled={loadingStats}>
                                <RefreshCw className={`h-4 w-4 ${loadingStats ? "animate-spin" : ""}`} />
                                Actualiser
                            </Button>
                        </div>

                        {loadingStats && !stats ? (
                            <Card className="p-8 text-center text-sm text-text-secondary">Chargement des indicateurs…</Card>
                        ) : stats ? (
                            <>
                                <div className="report-stats">
                                    <Card>
                                        <small>Questionnaires saisis</small>
                                        <strong>
                                            {stats.total_repondants}
                                            <span> / {stats.total_eligibles}</span>
                                        </strong>
                                    </Card>
                                    <Card>
                                        <small>Taux de participation (10+ ans)</small>
                                        <strong>{pct(stats.total_repondants, stats.total_eligibles)}</strong>
                                    </Card>
                                    <Card>
                                        <small>Expérimentation (Q12)</small>
                                        <strong>{pct(stats.q12_positifs, stats.q12_valides)}</strong>
                                    </Card>
                                </div>

                                <Card className="overflow-hidden">
                                    <table className="report-table">
                                        <thead>
                                            <tr>
                                                <th>Indicateur</th>
                                                <th>Réponses positives</th>
                                                <th>Réponses valides</th>
                                                <th>Pourcentage</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {[
                                                ["Q12 — Expérimentation déclarée", stats.q12_positifs, stats.q12_valides],
                                                ["Q15 — Usage au cours des 30 derniers jours", stats.q15_recent_positifs, stats.q15_valides],
                                                ["Q15 — Usage fréquent (plusieurs fois/sem. ou tous les jours)", stats.q15_frequent_positifs, stats.q15_valides],
                                                ["Q8/Q9 — Exposition en milieu scolaire", stats.q8_q9_positifs, stats.q8_q9_valides],
                                                ["Q10 — Sollicitation / pression", stats.q10_positifs, stats.q10_valides],
                                                ["Q16 — Besoin ressenti", stats.q16_positifs, stats.q16_valides],
                                            ].map(([label, pos, val]) => (
                                                <tr key={label}>
                                                    <td className="font-medium">{label}</td>
                                                    <td data-label="Positives">{pos}</td>
                                                    <td data-label="Valides">{val}</td>
                                                    <td data-label="Pourcentage" className="font-bold text-emerald-600 dark:text-emerald-400">
                                                        {pct(pos, val)}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </Card>
                            </>
                        ) : null}
                    </>
                ) : submitted ? (
                    <Card className="p-6 sm:p-8 text-center space-y-4">
                        <div className="h-14 w-14 rounded-full bg-emerald-500/15 flex items-center justify-center mx-auto">
                            <CheckCircle2 className="h-8 w-8 text-emerald-600" />
                        </div>
                        <h1>Questionnaire enregistré !</h1>
                        <p className="report-muted">
                            Réponses sauvegardées pour <strong>{submitted.nom} {submitted.prenom}</strong> ({submitted.reference_id}) —{" "}
                            {submitted.answeredCount} / {ALL_QUESTIONS.length} questions complétées.
                        </p>
                        <div className="flex flex-wrap justify-center gap-3 pt-2">
                            <Button className="gap-2" onClick={() => setSubmitted(null)}>
                                <RotateCcw className="h-4 w-4" />
                                Nouveau questionnaire
                            </Button>
                            <Button variant="outline" className="gap-2" onClick={openStatsMode}>
                                <BarChart3 className="h-4 w-4" />
                                Voir les indicateurs collectifs
                            </Button>
                        </div>
                    </Card>
                ) : !selected ? (
                    <>
                        <div>
                            <h1>Questionnaire d'enquête</h1>
                            <p className="report-muted mt-1">
                                Usage des drogues et substances psychoactives en milieu scolaire — réservé aux séminaristes de <strong>10 ans et plus</strong>.
                            </p>
                        </div>

                        <Card className="p-4 sm:p-5 space-y-4">
                            <div className="flex items-start gap-2.5 text-xs sm:text-sm text-text-secondary bg-emerald-50/70 dark:bg-emerald-900/20 p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800">
                                <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                                <p>
                                    Identifiez d'abord le séminariste (<strong>10 ans et +</strong>) par son <strong>nom</strong> ou son <strong>code SEFI</strong>. Ses informations générales seront pré-remplies automatiquement. Pour les questions sensibles, l'option <em>« Je préfère ne pas répondre »</em> est toujours disponible.
                                </p>
                            </div>

                            <div className="report-search">
                                <Search className="h-4 w-4" />
                                <Input
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    placeholder="Saisir un nom, prénom ou code SEFI-..."
                                />
                            </div>

                            {searching ? (
                                <p className="text-sm text-text-secondary py-6 text-center">Recherche en cours…</p>
                            ) : candidates.length === 0 ? (
                                <p className="text-sm text-text-secondary py-6 text-center">
                                    Aucun séminariste de 10 ans et plus trouvé pour cette recherche.
                                </p>
                            ) : (
                                <div className="divide-y divide-border-light dark:divide-border-dark max-h-[420px] overflow-y-auto rounded-xl border border-border-light dark:border-border-dark">
                                    {candidates.map((person) => (
                                        <button
                                            key={person.id}
                                            type="button"
                                            onClick={() => handleSelectSeminariste(person)}
                                            className={`w-full px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors ${
                                                person.deja_repondu
                                                    ? "opacity-60 bg-gray-50/60 dark:bg-gray-900/40 cursor-not-allowed"
                                                    : "hover:bg-emerald-50/60 dark:hover:bg-emerald-900/20 cursor-pointer"
                                            }`}
                                        >
                                            <div className="min-w-0">
                                                <p className="font-semibold text-sm text-text-main dark:text-white truncate">
                                                    {person.nom} {person.prenom}
                                                </p>
                                                <p className="text-xs text-text-secondary mt-0.5">
                                                    <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                                                        {person.reference_id}
                                                    </span>{" "}
                                                    • {person.age} ans • {person.sexe === "homme" ? "Masculin" : person.sexe === "femme" ? "Féminin" : "—"}
                                                </p>
                                            </div>
                                            {person.deja_repondu ? (
                                                <Badge variant="secondary" className="shrink-0">Déjà répondu</Badge>
                                            ) : (
                                                <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                                                    Sélectionner →
                                                </span>
                                            )}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </Card>
                    </>
                ) : (
                    <>
                        {/* Carte identité pré-remplie (style CellReporting .report-identity) */}
                        <div className="report-identity justify-between flex-wrap">
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="h-10 w-10 rounded-full bg-emerald-600/15 flex items-center justify-center shrink-0">
                                    <UserCheck className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
                                </div>
                                <div className="min-w-0">
                                    <p className="font-bold text-sm sm:text-base text-text-main dark:text-white truncate">
                                        {selected.nom} {selected.prenom}
                                    </p>
                                    <p className="text-xs text-text-secondary">
                                        <span className="font-mono font-semibold">{selected.reference_id}</span> • {selected.age} ans •{" "}
                                        {selected.sexe === "homme" ? "Masculin" : selected.sexe === "femme" ? "Féminin" : "—"}
                                        {selected.ecole ? ` • ${selected.ecole}` : ""}
                                    </p>
                                </div>
                            </div>
                            <Button
                                variant="outline"
                                size="sm"
                                className="gap-1.5"
                                onClick={() => {
                                    setSelected(null);
                                    setAnswers({});
                                    setSectionIdx(0);
                                }}
                            >
                                <UserRound className="h-3.5 w-3.5" />
                                Changer
                            </Button>
                        </div>

                        {/* Progression + Onglets de sections (identique à CellReporting) */}
                        <Card className="p-4">
                            <div className="report-between text-sm">
                                <span className="font-semibold text-text-main dark:text-white">
                                    Progression : {answeredCount} / {ALL_QUESTIONS.length} questions
                                </span>
                                <span className="report-muted">
                                    Section {sectionIdx + 1} / {ENQUETE_SECTIONS.length}
                                </span>
                            </div>
                            <progress value={answeredCount} max={ALL_QUESTIONS.length} />

                            <div className="report-tabs" ref={tabsRef}>
                                {ENQUETE_SECTIONS.map((sec, idx) => (
                                    <button
                                        key={sec.id}
                                        type="button"
                                        aria-pressed={sectionIdx === idx}
                                        onClick={() => setSectionIdx(idx)}
                                    >
                                        {sec.short}
                                        <span>
                                            {sectionAnswered(sec)}/{sec.questions.length}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        </Card>

                        {/* Questions de la section active */}
                        <Card className="p-4 sm:p-6 space-y-5">
                            <h2 className="text-emerald-700 dark:text-emerald-400">{currentSection.title}</h2>
                            <div className="space-y-4">
                                {currentSection.questions.map((q) => (
                                    <QuestionField
                                        key={q.key}
                                        question={q}
                                        answers={answers}
                                        onSingle={handleSingle}
                                        onMulti={handleMulti}
                                        onOther={handleOther}
                                        onText={handleText}
                                        disabled={saving}
                                    />
                                ))}
                            </div>
                        </Card>

                        {/* Barre sticky en bas (identique à CellReporting .report-save) */}
                        <div className="report-save">
                            <div className="report-pagination">
                                <Button
                                    type="button"
                                    variant="outline"
                                    disabled={sectionIdx === 0 || saving}
                                    onClick={() => {
                                        setSectionIdx((i) => Math.max(0, i - 1));
                                        window.scrollTo({ top: 0, behavior: "smooth" });
                                    }}
                                    className="gap-1"
                                >
                                    <ChevronLeft className="h-4 w-4" />
                                    Précédent
                                </Button>

                                {sectionIdx < ENQUETE_SECTIONS.length - 1 ? (
                                    <Button
                                        type="button"
                                        onClick={() => {
                                            setSectionIdx((i) => Math.min(ENQUETE_SECTIONS.length - 1, i + 1));
                                            window.scrollTo({ top: 0, behavior: "smooth" });
                                        }}
                                        className="gap-1"
                                    >
                                        Suivant
                                        <ChevronRight className="h-4 w-4" />
                                    </Button>
                                ) : (
                                    <Button
                                        type="button"
                                        disabled={saving}
                                        onClick={handleRequestSubmit}
                                        className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white"
                                    >
                                        <Save className="h-4 w-4" />
                                        {saving ? "Enregistrement…" : "Enregistrer le questionnaire"}
                                    </Button>
                                )}
                            </div>
                        </div>
                    </>
                )}
            </div>

            {/* Modal simple de récupération du nom complet de l'enquêteur avant enregistrement */}
            {agentModalOpen && selected && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
                    onClick={() => !saving && setAgentModalOpen(false)}
                >
                    <Card
                        className="w-full max-w-md p-5 sm:p-6 space-y-4 shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="space-y-1">
                            <h2 className="text-lg font-bold text-text-main dark:text-white">
                                Qui a saisi ce questionnaire ?
                            </h2>
                            <p className="text-xs text-text-secondary">
                                Participant : <strong>{selected.nom} {selected.prenom}</strong> ({selected.reference_id})
                            </p>
                        </div>
                        <form onSubmit={handleConfirmSubmit} className="space-y-4">
                            <label className="block space-y-1.5">
                                <span className="text-sm font-semibold text-text-main dark:text-white">
                                    Votre nom complet
                                </span>
                                <Input
                                    autoFocus
                                    required
                                    minLength={3}
                                    maxLength={120}
                                    disabled={saving}
                                    value={agentName}
                                    onChange={(e) => setAgentName(e.target.value)}
                                    placeholder="Ex. Koné Moussa"
                                />
                            </label>
                            <div className="flex justify-end gap-2 pt-1">
                                <Button
                                    type="button"
                                    variant="outline"
                                    disabled={saving}
                                    onClick={() => setAgentModalOpen(false)}
                                >
                                    Annuler
                                </Button>
                                <Button
                                    type="submit"
                                    disabled={saving}
                                    className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2"
                                >
                                    <Save className="h-4 w-4" />
                                    {saving ? "Enregistrement…" : "Confirmer et enregistrer"}
                                </Button>
                            </div>
                        </form>
                    </Card>
                </div>
            )}
        </main>
    );
}
