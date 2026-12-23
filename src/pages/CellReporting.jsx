import { Link } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import forms from "@/lib/reportForms.json";
import "./reporting.css";

const sessionKey = "sefimap-rapport-session";
const pageSize = 6;
const today = () => new Date().toISOString().slice(0, 10);
const stamp = value => value ? new Date(value).toLocaleString("fr-FR", { timeZone: "Africa/Abidjan", dateStyle: "short", timeStyle: "short" }) : "—";

async function call(name, args) {
    const { data, error } = await supabase.rpc(name, args);
    if (error || data?.erreur) throw new Error(data?.erreur || error.message);
    return data;
}

function Shell({ title, children }) {
    return <main className="report-shell"><header><span>SEFIMAP · Rapports journaliers</span><h1>{title}</h1></header>{children}</main>;
}

export function CellReport() {
    const invite = new URLSearchParams(location.hash.slice(1)).get("invitation");
    const [token, setToken] = useState(() => invite ? "" : sessionStorage.getItem(sessionKey) || "");
    const [phone, setPhone] = useState("");
    const [name, setName] = useState("");
    const [password, setPassword] = useState("");
    const [report, setReport] = useState(null);
    const [values, setValues] = useState({});
    const [section, setSection] = useState(0);
    const [page, setPage] = useState(0);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [retry, setRetry] = useState(0);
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
        call("rapport_journal", { action: "lire", token }).then(data => {
            if (active) { setReport(data); setValues(data.champs); setError(""); }
        }).catch(e => {
            if (!active) return;
            setError(e.message);
            if (e.message.includes("Session expirée")) { sessionStorage.removeItem(sessionKey); setToken(""); }
        });
        return () => { active = false; };
    }, [token, retry]);
    async function login(event) {
        event.preventDefault();
        setBusy(true); setError("");
        try {
            const numero = phone.replace(/[^0-9]/g, "").replace(/^(?:00225|225)(?=\d{10}$)/, "");
            const action = invite ? name ? "activer" : "identifier" : "connexion";
            const data = await call("rapport_acces", { action, numero, secret: password, invitation_id: invite });
            if (action === "identifier") { setName(data.nom); return; }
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
        sessionStorage.removeItem(sessionKey); setToken(""); setReport(null); setSection(0); setPage(0);
    }
    if (!token) return <Shell title={invite ? "Premier accès" : "Connexion cellule"}><form onSubmit={login}>
        <label>Numéro de téléphone<input type="tel" autoComplete="tel" required value={phone} readOnly={!!name} onChange={e => setPhone(e.target.value)} /></label>
        {name && <strong>{name}</strong>}
        {(!invite || name) && <label>{invite ? "Créez votre mot de passe" : "Mot de passe"}<input required type="password" minLength={invite ? 8 : 1} autoComplete={invite ? "new-password" : "current-password"} value={password} onChange={e => setPassword(e.target.value)} /></label>}
        <button disabled={busy}>{invite ? name ? "Créer mon accès" : "Continuer" : "Se connecter"}</button>{error && <p role="alert">{error}</p>}
    </form>{invite && <Link to="/rapport-cellule" onClick={() => {setName("");setPassword("");setError("");}}>J’ai déjà créé mon accès</Link>}</Shell>;
    if (!report) return <Shell title="Mon rapport">{error ? <><p role="alert">{error}</p><button onClick={() => setRetry(retry+1)}>Réessayer</button></> : "Chargement…"}</Shell>;
    const sections = forms[report.id], current = sections[section], pages = Math.ceil(current.fields.length / pageSize);
    return <Shell title={report.cellule}><div className="report-tools"><strong>{report.nom}</strong><button onClick={logout}>Déconnexion</button></div>
        <p>Rapport du {report.jour.split("-").reverse().join("/")} · Heure d’Abidjan</p>
        {report.jour !== today() && <button onClick={() => { if (!dirty || confirm("Ouvrir le nouveau jour sans enregistrer ?")) setRetry(retry+1); }}>Ouvrir le rapport du jour</button>}
        <nav aria-label="Rubriques du canevas">{sections.map((s,i) => <button key={i} aria-pressed={i===section} onClick={() => {setSection(i);setPage(0);}}>{s.title}</button>)}</nav>
        <form onSubmit={save}><h2>{current.title}</h2>{current.notes?.map((n,i) => <small key={i}>{n}</small>)}
        {current.fields.slice(page*pageSize,(page+1)*pageSize).map((label,i) => {
            const key = section+"-"+(page*pageSize+i);
            return <label key={key}>{label}<textarea disabled={busy} value={values[key] || ""} onChange={e => {
                const next={...values}; if(e.target.value.trim()) next[key]=e.target.value; else delete next[key]; setValues(next);
            }} /></label>;
        })}
        <div className="report-tools"><button type="button" disabled={!page} onClick={() => setPage(page-1)}>Précédent</button><span>{page+1} / {pages}</span><button type="button" disabled={page+1>=pages} onClick={() => setPage(page+1)}>Suivant</button></div>
        <button disabled={busy || !dirty}>{busy ? "Enregistrement…" : "Enregistrer le rapport"}</button>
        <small role="status">{dirty ? "Modifications en attente" : report.modification ? "Enregistré le "+stamp(report.modification) : ""}</small>{error && <p role="alert">{error}</p>}</form></Shell>;
}

export function ReportMonitor() {
    const [id,setId]=useState(""), [password,setPassword]=useState(""), [day,setDay]=useState(today);
    const [data,setData]=useState(null), [detail,setDetail]=useState(""), [error,setError]=useState(""), [notice,setNotice]=useState("");
    const seq=useRef(0);
    const [accessKey] = useState(() => new URLSearchParams(location.hash.slice(1)).get("acces") || localStorage.getItem("sefimap-monitor-acces"));
    useEffect(() => {
        if (location.hash.startsWith("#acces=")) history.replaceState(null, "", location.pathname);
    }, []);
    async function load(date) {
        const n=++seq.current;
        try {
            const args = { identifiant: id, secret: password, date_rapport: date };
            const result = accessKey
                ? await call("rapport_suivi_direct", { ...args, acces: accessKey })
                : await call("rapport_suivi", args);
            if (seq.current === n) {
                if (accessKey) localStorage.setItem("sefimap-monitor-acces", accessKey);
                setData(result); setError("");
            }
        }
        catch(e){if(seq.current===n)setError(accessKey ? e.message : "Accès refusé. Sur un nouvel appareil, ouvrez d’abord votre lien privé de monitoring.");}
    }
    const selected=data?.cellules.find(c=>c.id===detail);
    return <Shell title="Monitoring des cellules">{error && <p role="alert">{error}</p>}
        {!data ? <form onSubmit={e=>{e.preventDefault();load(day);}}><label>Identifiant<input required value={id} onChange={e=>setId(e.target.value)}/></label><label>Mot de passe<input required type="password" value={password} onChange={e=>setPassword(e.target.value)}/></label><button>Ouvrir le monitoring</button></form> :
        <><div className="report-tools"><label>Journée<input type="date" value={day} onChange={e=>{setDay(e.target.value);if(e.target.value)load(e.target.value);}}/></label><button onClick={()=>load(day)}>Actualiser</button><button onClick={()=>{seq.current++;setData(null);setPassword("");setDetail("");setNotice("");}}>Fermer</button></div>
        <h2>{data.cellules.filter(c=>c.arrivee).length} / {data.cellules.length} rapports reçus · {data.jour}</h2>
        <div className="report-table"><table><thead><tr>{["Cellule","Champs saisis","Première réception","Dernière mise à jour","Accès"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{data.cellules.map(c=><tr key={c.id}><td><button onClick={()=>setDetail(c.id)}>{c.cellule}</button><small>{c.nom} · {c.telephone}</small></td><td>{Object.keys(c.champs).length}</td><td>{stamp(c.arrivee)}</td><td>{stamp(c.modification)}</td><td><button onClick={async()=>{
            const url=location.origin+"/rapport-cellule"+(c.invitation?"#invitation="+c.invitation:"");
            try{await navigator.clipboard.writeText(url);setNotice("Lien copié pour "+c.nom);}catch{setNotice(url);}
        }}>{c.invitation?"Copier l’invitation":"Copier le lien de connexion"}</button></td></tr>)}</tbody></table></div><p role="status">{notice}</p>
        {selected && <section><h2>{selected.cellule}</h2>{Object.entries(selected.champs).length===0?<p>Aucun champ saisi.</p>:Object.entries(selected.champs).map(([key,value])=>{const [s,f]=key.split("-");return <p key={key}><strong>{forms[selected.id][s]?.title} · {forms[selected.id][s]?.fields[f]}</strong><br/>{value}</p>;})}</section>}
        <section><h2>Champs renseignés par cellule</h2>{data.cellules.map(c=>{const total=forms[c.id].reduce((n,s)=>n+s.fields.length,0), count=Object.keys(c.champs).length;return <label key={c.id}>{c.cellule} · {count} / {total}<progress max={total} value={count}/></label>;})}</section></>}
    </Shell>;
}
