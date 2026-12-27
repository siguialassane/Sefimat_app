import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { ArrowRight, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, ClipboardList, Eye, LogOut, Pencil, Save, UserRound } from "lucide-react";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { MonitorDashboard } from "./MonitorDashboard";
import { sectionsFor, dateLabel, stamp } from "@/lib/reportDisplay";
import "./reporting.css";

const sessionKey = "sefimap-rapport-session";
const pageSize = 6;
const MIN_REPORT_DATE = "2026-12-24";
const today = () => new Date().toISOString().slice(0, 10);

function buildAvailableDays(maxDay) {
    const end = maxDay < MIN_REPORT_DATE ? MIN_REPORT_DATE : maxDay;
    const days = [];
    const cur = new Date(`${MIN_REPORT_DATE}T12:00:00Z`);
    const last = new Date(`${end}T12:00:00Z`);
    while (cur <= last && days.length < 31) {
        days.push(cur.toISOString().slice(0, 10));
        cur.setUTCDate(cur.getUTCDate() + 1);
    }
    return days;
}

function shortDayLabel(iso, todayIso) {
    if (iso === todayIso) return "Aujourd'hui";
    const [, m, d] = iso.split("-");
    const months = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
    return `${Number(d)} ${months[Number(m) - 1] || m}`;
}
async function call(name, args) {
    const { data, error } = await supabase.rpc(name, args);
    if (error || data?.erreur) throw new Error(data?.erreur || error.message);
    return data;
}

function Shell({ title, children, action, wide = false }) {
    return <main className="report-shell">
        <header className="report-header">
            <div className="report-bar">
                <Logo className="h-9 w-9" />
                <div className="mr-auto"><strong>SEFIMAP</strong><small>Rapports journaliers</small></div>
                <ThemeToggle />
                {action}
            </div>
        </header>
        <div className={wide ? "report-content wide" : "report-content"}>
            <h1>{title}</h1>
            {children}
        </div>
    </main>;
}

function AccessForm({ children, submit, error, button, busy }) {
    return <Card className="p-5 sm:p-7">
        <form onSubmit={submit} className="space-y-5">
            {children}
            {error && <p role="alert">{error}</p>}
            <Button className="w-full" disabled={busy}>{busy ? "Connexion…" : button}<ArrowRight size={18}/></Button>
        </form>
    </Card>;
}

function ExitButton({ onClick, disabled }) {
    return <Button variant="outline" size="icon" aria-label="Déconnexion" title="Déconnexion" onClick={onClick} disabled={disabled}>
        <LogOut size={18}/>
    </Button>;
}

function FormFields({ fields, values, onChange, busy }) {
    const groups = [];
    for (const field of fields) {
        if (groups.at(-1)?.name !== field.row || !groups.length) groups.push({ name: field.row, fields: [] });
        groups.at(-1).fields.push(field);
    }
    return groups.map(group => (
        <fieldset key={group.fields[0].key} className="report-fields">
            {group.name && <legend>{group.name}</legend>}
            <div className="grid gap-4 sm:grid-cols-2">
                {group.fields.map(({ key, label, long }) => (
                    <label key={key} className={long ? "sm:col-span-2" : ""}>
                        {label}
                        {long ? <textarea rows={3} value={values[key] || ""} disabled={busy} onChange={e => onChange(key, e.target.value)}/>
                            : <Input value={values[key] || ""} disabled={busy} onChange={e => onChange(key, e.target.value)}/>}
                    </label>
                ))}
            </div>
        </fieldset>
    ));
}

export function CellReport() {
    const [token, setToken] = useState(() => sessionStorage.getItem(sessionKey) || "");
    const [phone, setPhone] = useState("");
    const [name, setName] = useState("");
    const [cell, setCell] = useState("");
    const [active, setActive] = useState(false);
    const [password, setPassword] = useState("");
    const [report, setReport] = useState(null);
    const [selectedDate, setSelectedDate] = useState(() => {
        const t = today();
        return t < MIN_REPORT_DATE ? MIN_REPORT_DATE : t;
    });
    const [values, setValues] = useState({});
    const [viewMode, setViewMode] = useState("edit"); // edit | summary
    const [section, setSection] = useState(0);
    const [page, setPage] = useState(0);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [retry, setRetry] = useState(0);
    const tabsRef = useRef(null);
    useEffect(() => {
        const tabs = tabsRef.current;
        const active = tabs?.querySelector("[aria-pressed=true]");
        if (active) {
            const left = active.offsetLeft - tabs.offsetLeft;
            const right = left + active.clientWidth;
            if (left < tabs.scrollLeft) tabs.scrollLeft = left;
            else if (right > tabs.scrollLeft + tabs.clientWidth) tabs.scrollLeft = right - tabs.clientWidth;
        }
    }, [report, section]);
    const dirty = report && JSON.stringify(report.champs) !== JSON.stringify(values);
    useEffect(() => {
        if (!dirty) return;
        const warn = event => { event.preventDefault(); event.returnValue = ""; };
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, [dirty]);
    useEffect(() => {
        if (!token) return;
        let active = true;
        call("rapport_journal", { action: "lire", token, date_rapport: selectedDate }).then(data => {
            if (active) { setReport(data); setValues(data.champs); setSection(0); setPage(0); setError(""); }
        }).catch(e => {
            if (!active) return;
            setError(e.message);
            if (e.message.includes("Session expirée")) { sessionStorage.removeItem(sessionKey); setToken(""); }
        });
        return () => { active = false; };
    }, [token, selectedDate, retry]);
    async function login(event) {
        event.preventDefault();
        setBusy(true); setError("");
        try {
            const numero = phone.replace(/[^0-9]/g, "").replace(/^(?:00225|225)(?=\d{10}$)/, "");
            const action = name ? (active ? "connexion" : "activer") : "identifier";
            const data = await call("rapport_acces", { action, numero, secret: password });
            if (action === "identifier") { setName(data.nom); setCell(data.cellule); setActive(data.active); return; }
            history.replaceState(null, "", location.pathname);
            sessionStorage.setItem(sessionKey, data.jeton); setToken(data.jeton); setPassword(""); setName("");
        } catch (e) { setError(e.message); } finally { setBusy(false); }
    }
    async function save(event) {
        event.preventDefault(); setBusy(true); setError("");
        try {
            const data = await call("rapport_journal", { action: "enregistrer", token, date_rapport: report.jour, valeurs: values, version: report.version });
            setReport(data); setValues(data.champs);
        } catch (e) { setError(e.message); } finally { setBusy(false); }
    }
    async function logout() {
        if (dirty && !confirm("Quitter et perdre les modifications non enregistrées ?")) return;
        try { await call("rapport_journal", { action: "sortir", token }); }
        catch (e) { setError(e.message); return; }
        sessionStorage.removeItem(sessionKey); setToken(""); setReport(null); setValues({}); setError(""); setSection(0); setPage(0);
    }
    if (!token) return <Shell title="Connexion à ma cellule">
        <AccessForm submit={login} error={error} busy={busy} button={!name ? "Continuer" : active ? "Se connecter" : "Créer mon accès"}>
            <label>Numéro de téléphone
                <Input type="tel" autoComplete="tel" placeholder="Ex. 05 00 00 00 00" required value={phone} readOnly={!!name} onChange={e => setPhone(e.target.value)} />
            </label>
            {name && <div className="report-identity"><UserRound size={20}/><div><strong>{name}</strong><small>{cell}</small></div></div>}
            {name && <label>{active ? "Mot de passe" : "Créez votre mot de passe (4 caractères min.)"}
                <Input required type="password" minLength={active ? 1 : 4} placeholder={active ? "" : "Ex. 1234"} autoComplete={active ? "current-password" : "new-password"} value={password} onChange={e => setPassword(e.target.value)} />
            </label>}
        </AccessForm>
        {name && <button type="button" className="report-link" onClick={() => {setName("");setPassword("");setError("");}}>Modifier le numéro</button>}
    </Shell>;
    if (!report) return <Shell title="Mon rapport">{error ? <><p role="alert">{error}</p><Button onClick={() => setRetry(retry+1)}>Réessayer</Button></> : "Chargement…"}</Shell>;

    const sections = sectionsFor(report.id);
    const current = sections[section];
    const pages = Math.ceil(current.fields.length / pageSize);
    const filled = Object.keys(values).length;
    const total = sections.reduce((sum, s) => sum + s.fields.length, 0);
    const tabs = sections.map((s, index) => ({ ...s, index, count: s.fields.filter(f => values[f.key]).length }));
    function goTo(index, nextPage = 0) {
        setSection(index);
        setPage(nextPage);
        document.getElementById("report-fields")?.scrollIntoView({ block: "start" });
    }
    function update(key, value) {
        const next = { ...values };
        if (value.trim()) next[key] = value;
        else delete next[key];
        setValues(next);
    }
    function changeDate(nextDate) {
        if (!nextDate || nextDate === selectedDate) return;
        const maxDate = today();
        if (nextDate < MIN_REPORT_DATE || nextDate > maxDate) return;
        if (dirty && !confirm("Changer de journée sans enregistrer vos modifications en cours ?")) return;
        setSelectedDate(nextDate);
    }
    const todayIso = today();
    const availableDays = buildAvailableDays(todayIso);
    const dayCounts = new Map((report.jours_remplis || []).map(item => [item.jour, item.nb]));
    const filledSections = sections
        .map((s, idx) => ({
            index: idx,
            title: s.title,
            fields: s.fields.filter(f => Boolean(values[f.key])),
        }))
        .filter(s => s.fields.length > 0);

    return <Shell title={report.cellule} action={<ExitButton onClick={logout} disabled={busy}/>}>
        <div className="report-meta"><span><UserRound size={16}/>{report.nom}</span><span><CalendarDays size={16}/>{dateLabel(report.jour)}</span></div>
        <Card className="p-4 space-y-3">
            <div className="report-between flex-wrap gap-2">
                <strong className="text-sm">Journée du rapport (à partir du 24 déc.)</strong>
                <Input
                    type="date"
                    aria-label="Choisir la date du rapport"
                    min={MIN_REPORT_DATE}
                    max={todayIso}
                    value={selectedDate}
                    disabled={busy}
                    onChange={e => changeDate(e.target.value)}
                    className="w-auto max-w-[11rem]"
                />
            </div>
            <div className="report-filters flex-wrap" role="group" aria-label="Accès rapide aux journées">
                {availableDays.map(day => {
                    const savedCount = day === report.jour ? filled : (dayCounts.get(day) || 0);
                    return (
                        <button
                            key={day}
                            type="button"
                            disabled={busy}
                            aria-pressed={selectedDate === day}
                            onClick={() => changeDate(day)}
                        >
                            {shortDayLabel(day, todayIso)}
                            {savedCount > 0 && <span className="text-xs opacity-80">({savedCount})</span>}
                        </button>
                    );
                })}
            </div>
            {report.jour !== todayIso && (
                <p className="report-muted text-xs">
                    Vous consultez / modifiez le rapport du <strong>{dateLabel(report.jour)}</strong>. Toute modification peut être enregistrée à tout moment.
                </p>
            )}
        </Card>
        <nav className="report-tabs monitor-tabs" aria-label="Mode d'affichage du rapport">
            <button type="button" aria-pressed={viewMode === "edit"} onClick={() => setViewMode("edit")}>
                <Pencil size={16}/>Saisir / Modifier
            </button>
            <button type="button" aria-pressed={viewMode === "summary"} onClick={() => setViewMode("summary")}>
                <Eye size={16}/>Consulter mes saisies {filled > 0 && <span>{filled}</span>}
            </button>
        </nav>
        {viewMode === "summary" ? (
            <div className="space-y-4">
                <Card className="p-4 sm:p-5 space-y-2">
                    <div className="report-between flex-wrap gap-2">
                        <div>
                            <h2>Résumé de mes saisies — {dateLabel(report.jour)}</h2>
                            <p className="report-muted text-sm">
                                {filled} / {total} champs renseignés{report.modification ? ` · Dernier enregistrement le ${stamp(report.modification)}` : ""}
                            </p>
                        </div>
                        <Button type="button" variant="outline" onClick={() => setViewMode("edit")}>
                            <Pencil size={15}/>Modifier ce rapport
                        </Button>
                    </div>
                </Card>
                {filledSections.length === 0 ? (
                    <Card className="p-5 space-y-3">
                        <p className="report-muted">Aucune information saisie pour le {dateLabel(report.jour)} pour le moment.</p>
                        <Button type="button" onClick={() => setViewMode("edit")}>
                            <Pencil size={15}/>Commencer la saisie
                        </Button>
                    </Card>
                ) : filledSections.map(sec => (
                    <Card key={sec.index} className="p-4 sm:p-5 space-y-3">
                        <div className="report-between flex-wrap gap-2">
                            <h2>{sec.title}</h2>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                    setViewMode("edit");
                                    goTo(sec.index, 0);
                                }}
                            >
                                <Pencil size={14}/>Modifier
                            </Button>
                        </div>
                        <dl className="report-answers">
                            {sec.fields.map(field => (
                                <div key={field.key}>
                                    <dt>{field.row && <small>{field.row}</small>}{field.label}</dt>
                                    <dd>{values[field.key]}</dd>
                                </div>
                            ))}
                        </dl>
                    </Card>
                ))}
            </div>
        ) : (
            <>
        <Card className="p-4 sm:p-5">
            <div className="report-between"><strong>Mon rapport</strong><span className="report-muted">{filled} / {total} champs saisis</span></div>
            <progress value={filled} max={total} aria-label="Champs saisis dans le rapport"/>
            <div className="mt-3 sm:hidden">
                <Select aria-label="Choisir une rubrique" value={section} onChange={e => goTo(Number(e.target.value))}>
                    {tabs.map(s => <option key={s.index} value={s.index}>{s.index + 1}. {s.title}{s.count ? " · " + s.count + " saisis" : ""}</option>)}
                </Select>
            </div>
            <nav ref={tabsRef} aria-label="Rubriques du canevas" className="report-tabs hidden sm:flex">
                {tabs.map(s => <button type="button" key={s.index} aria-pressed={s.index === section} onClick={() => goTo(s.index)}>
                    {s.title}{s.count > 0 && <span>{s.count}</span>}
                </button>)}
            </nav>
        </Card>
        <form onSubmit={save} id="report-fields">
            <Card className="p-5 sm:p-7 space-y-5">
                <div className="report-between">
                    <h2><ClipboardList size={20}/>{current.title}</h2>
                    <span className="report-muted shrink-0">{section+1} / {sections.length}</span>
                </div>
                {current.notes.length > 0 && <details className="report-notes">
                    <summary>Consignes du canevas</summary>
                    {current.notes.map((n,i) => <p key={i}>{n}</p>)}
                </details>}
                <FormFields fields={current.fields.slice(page*pageSize,(page+1)*pageSize)} values={values} onChange={update} busy={busy}/>
                <div className="report-pagination">
                    <Button type="button" variant="outline" disabled={!section && !page} onClick={() => {
                        if (page) goTo(section, page-1);
                        else goTo(section-1, Math.ceil(sections[section-1].fields.length/pageSize)-1);
                    }}><ChevronLeft size={16}/>Précédent</Button>
                    <span>Page {page+1}/{pages}</span>
                    <Button type="button" variant="outline" disabled={section+1===sections.length && page+1===pages}
                        onClick={() => page+1 < pages ? goTo(section, page+1) : goTo(section+1)}>Suivant<ChevronRight size={16}/></Button>
                </div>
            </Card>
            <div className="report-save">
                {error && <p role="alert">{error}</p>}
                <div className="report-between">
                    <small role="status">{dirty ? "Modifications en attente" : report.modification ? <><CheckCircle2 size={15}/>Enregistré le {stamp(report.modification)}</> : "Rapport du jour"}</small>
                    <Button disabled={busy || !dirty}><Save size={17}/>{busy ? "Enregistrement…" : "Enregistrer"}</Button>
                </div>
            </div>
        </form>
            </>
        )}
    </Shell>;
}

export function ReportMonitor() {
    const [id, setId] = useState("");
    const [password, setPassword] = useState("");
    const [data, setData] = useState(null);
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    async function load(date) {
        if (busy) return;
        setBusy(true);
        setError("");
        try {
            const args = { identifiant: id, secret: password, date_rapport: date };
            const result = await call("rapport_monitor_connexion", args);
            setData(result);
        } catch (e) {
            setError(e.message);
        } finally { setBusy(false); }
    }
    function exit() {
        setData(null);
        setPassword("");
        setError("");
    }
    return <Shell title={data ? "Suivi des cellules" : "Connexion au monitoring"} wide={!!data}
        action={data && <ExitButton onClick={exit} disabled={busy}/>}>
        {data ? <MonitorDashboard data={data} busy={busy} load={load} error={error}/> :
            <AccessForm submit={e => {e.preventDefault(); load(today());}} error={error} busy={busy} button="Ouvrir le monitoring">
                <label>Identifiant<Input required autoComplete="username" value={id} onChange={e => setId(e.target.value)}/></label>
                <label>Mot de passe<Input required type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)}/></label>
            </AccessForm>}
    </Shell>;
}
