import { useState } from "react";
import { ArrowLeft, BarChart3, Check, ChevronRight, ClipboardCheck, ClipboardList, Copy, Link2, Presentation, RefreshCw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { sectionsFor, stamp, dateLabel } from "@/lib/reportDisplay";
import { ReunionStatsPanel } from "@/pages/ReunionStatsPanel";
import { MonitoringEnquetePanel } from "@/pages/MonitoringEnquetePanel";

const tabs = [
    { id: "reunion", label: "Synthèse Réunion", icon: Presentation },
    { id: "enquete", label: "Enquête", icon: ClipboardCheck },
    { id: "reports", label: "Rapports", icon: ClipboardList },
    { id: "stats", label: "Statistiques", icon: BarChart3 },
    { id: "links", label: "Invitations", icon: Link2 },
];

function CellDetails({ cell, day, close }) {
    const entries = sectionsFor(cell.id).map(section => ({
        ...section, fields: section.fields.filter(field => cell.champs[field.key]),
    })).filter(section => section.fields.length);
    return <div className="space-y-4">
        <Button variant="outline" onClick={close}><ArrowLeft size={16}/>Retour aux cellules</Button>
        <Card className="p-5 space-y-3">
            <h2>{cell.cellule}</h2>
            <p className="report-muted">{cell.nom} · {dateLabel(day)}</p>
            <div className="report-meta"><span>Reçu le {stamp(cell.arrivee)}</span><span>Modifié le {stamp(cell.modification)}</span></div>
        </Card>
        {entries.length === 0 && <Card className="p-5">Aucun champ renseigné pour cette journée.</Card>}
        {entries.map(section => <Card key={section.title} className="p-5">
            <h2>{section.title}</h2>
            <dl className="report-answers">
                {section.fields.map(field => <div key={field.key}>
                    <dt>{field.row && <small>{field.row}</small>}{field.label}</dt>
                    <dd>{cell.champs[field.key]}</dd>
                </div>)}
            </dl>
        </Card>)}
    </div>;
}

function ReportsTable({ cells, select }) {
    return <Card className="overflow-hidden">
        <table className="report-table">
            <thead><tr><th>Cellule</th><th>État</th><th>Champs</th><th>Réception</th><th>Dernière modification</th><th>Rapport</th></tr></thead>
            <tbody>{cells.map(cell => <tr key={cell.id}>
                <td><strong>{cell.cellule}</strong><small>{cell.nom}</small></td>
                <td><span className={cell.arrivee ? "report-state received" : "report-state"}>{cell.arrivee ? "Reçu" : "En attente"}</span></td>
                <td data-label="Champs saisis">{cell.count} / {cell.total}</td>
                <td data-label="Réception">{stamp(cell.arrivee)}</td>
                <td data-label="Dernière modification">{stamp(cell.modification)}</td>
                <td><Button variant="outline" onClick={() => select(cell.id)} aria-label={"Voir le rapport de " + cell.cellule}>Détails<ChevronRight size={16}/></Button></td>
            </tr>)}</tbody>
        </table>
    </Card>;
}

function CellLinks({ cells }) {
    const [copied, setCopied] = useState(false);
    const [fallback, setFallback] = useState(false);
    const url = location.origin + "/rapport-cellule";
    async function copy() {
        setCopied(false);
        setFallback(false);
        try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
        } catch { setFallback(true); }
    }
    return <div className="space-y-4">
        <Card className="p-5 space-y-3">
            <h2>Lien unique des cellules</h2>
            <p>Partagez ce lien avec les responsables. Chacun saisira son numéro pour accéder à sa cellule.</p>
            <Button variant="outline" onClick={copy}>
                {copied ? <><Check size={17}/>Lien copié</> : <><Copy size={17}/>Copier le lien</>}
            </Button>
            {fallback && <Input aria-label="Lien à copier" readOnly onFocus={e => e.target.select()} value={url}/>}
        </Card>
        <div className="grid gap-3 md:grid-cols-2">
            {cells.map(cell => <Card key={cell.id} className="p-5 space-y-3">
                <h2>{cell.cellule}</h2>
                <p>{cell.nom}<small>{cell.telephone}</small></p>
                <span className={cell.invitation ? "report-state" : "report-state received"}>{cell.invitation ? "Premier accès" : "Compte activé"}</span>
            </Card>)}
        </div>
    </div>;
}

export function MonitorDashboard({ data, load, busy, error }) {
    const [tab, setTab] = useState("reunion");
    const [detail, setDetail] = useState("");
    const [search, setSearch] = useState("");
    const [filter, setFilter] = useState("all");
    const [refreshKey, setRefreshKey] = useState(0);
    const cells = data.cellules.map(cell => ({
        ...cell, count: Object.keys(cell.champs).length,
        total: sectionsFor(cell.id).reduce((sum, s) => sum + s.fields.length, 0),
    }));
    const received = cells.filter(c => c.arrivee).length;
    const santeCell = cells.find(c => c.id === "sante");
    const selected = cells.find(c => c.id === detail);
    const visible = cells.filter(c => (tab !== "reports" || filter === "all" || (filter === "received") === !!c.arrivee)
        && [c.cellule, c.nom, c.telephone].join(" ").toLowerCase().includes(search.trim().toLowerCase()));
    function select(id) {
        setDetail(id);
        window.scrollTo(0, 0);
    }
    function handleRefresh() {
        setRefreshKey(k => k + 1);
        load(data.jour);
    }
    if (selected) return <CellDetails cell={selected} day={data.jour} close={() => select("")}/>;
    return <>
        <div className="report-date">
            <label>Journée<Input type="date" disabled={busy} value={data.jour} onChange={e => {if (e.target.value) load(e.target.value);}}/></label>
            <Button variant="outline" disabled={busy} onClick={handleRefresh}><RefreshCw size={16} className={busy ? "animate-spin" : ""}/>Actualiser</Button>
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="report-stats">
            <Card><small>Rapports reçus</small><strong>{received}<span> / {cells.length}</span></strong></Card>
            <Card><small>En attente</small><strong>{cells.length - received}</strong></Card>
            <Card><small>Champs saisis</small><strong>{cells.reduce((sum, c) => sum + c.count, 0)}</strong></Card>
        </div>
        <nav className="report-tabs monitor-tabs" aria-label="Vues du monitoring">
            {tabs.map(view => <button key={view.id} aria-pressed={tab === view.id} onClick={() => setTab(view.id)}>
                <view.icon size={17}/>{view.label}
            </button>)}
        </nav>
        {tab === "reunion" ? (
            <ReunionStatsPanel jour={data.jour} refreshKey={refreshKey} santeCell={santeCell} />
        ) : tab === "enquete" ? (
            <MonitoringEnquetePanel refreshKey={refreshKey} />
        ) : (
            <>
                <div className="report-search"><Search size={18}/><Input aria-label="Rechercher une cellule" placeholder="Cellule, responsable ou numéro" value={search} onChange={e => setSearch(e.target.value)}/></div>
                {tab === "reports" && <div className="report-filters">
                    {[["all","Toutes"],["received","Reçues"],["pending","En attente"]].map(([id, label]) => <button key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>)}
                </div>}
                {!visible.length ? <Card className="p-5">Aucune cellule trouvée.</Card> :
                    tab === "reports" ? <ReportsTable cells={visible} select={select}/> :
                    tab === "links" ? <CellLinks cells={visible}/> :
                    <Card className="p-5 space-y-5">
                        <h2>Champs saisis par cellule</h2>
                        {visible.map(c => <button key={c.id} className="report-chart" onClick={() => select(c.id)}>
                            <span className="report-between"><strong>{c.cellule}</strong><span className="shrink-0">{c.count} / {c.total}</span></span>
                            <progress value={c.count} max={c.total} aria-label={c.cellule}/>
                        </button>)}
                    </Card>}
            </>
        )}
    </>;
}
