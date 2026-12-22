import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

const roles = { secretaire: "Secrétariat", financier: "Finance", scientifique: "Scientifique", president: "Présidence", manager: "Administrateur", manager_section: "Manager des sections" };
const statuses = {
  en_attente: { label: "Nouvelle demande", style: "bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-200" },
  actif: { label: "Compte validé", style: "bg-emerald-100 text-emerald-900 dark:bg-emerald-400/15 dark:text-emerald-200" },
  desactive: { label: "Désactivé", style: "bg-gray-100 text-gray-700 dark:bg-white/10 dark:text-gray-200" },
  refuse: { label: "Refusé", style: "bg-red-100 text-red-800 dark:bg-red-400/15 dark:text-red-200" },
};
export function BureauAccounts() {
  const [accounts, setAccounts] = useState([]);
  const [accountsLoaded, setAccountsLoaded] = useState(false);
  const [choices, setChoices] = useState({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [passwords, setPasswords] = useState({});
  const link = `${window.location.origin}/inscription-bureau`;
  const load = useCallback(async () => {
    const pageSize = 1000;
    const rows = [];
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await supabase.from("comptes_bureau").select("*").order("created_at", { ascending: false }).order("user_id").range(offset, offset + pageSize - 1);
      if (error) { setAccountsLoaded(false); setError(error.message); return; }
      rows.push(...data);
      if (data.length < pageSize) break;
    }
    setAccounts(rows);
    setAccountsLoaded(true);
  }, []);
  useEffect(() => {
    // Le chargement réseau synchronise cet écran avec la base.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);
  async function act(account, status) {
    setBusy(true); setError(""); setNotice("");
    const role = choices[account.user_id] || account.role || account.fonction_demandee;
    const { error } = await supabase.rpc("gerer_compte_bureau", { cible: account.user_id, nouveau_statut: status, nouveau_role: status === "actif" ? role : null });
    if (error) setError(error.message); else { setNotice("Compte mis à jour."); await load(); }
    setBusy(false);
  }
  async function reset(account) {
    const password = passwords[account.user_id] || "";
    if (password.length < 8) return setError("Le nouveau mot de passe doit contenir au moins 8 caractères.");
    setBusy(true); setError(""); setNotice("");
    const { data, error } = await supabase.functions.invoke("gerer-comptes", { body: { action: "reset_password", user_id: account.user_id, password } });
    if (error || data?.error) setError(data?.error || error.message); else { setPasswords(p => ({ ...p, [account.user_id]: "" })); setNotice("Mot de passe réinitialisé. Communiquez-le personnellement au membre."); }
    setBusy(false);
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); setNotice("Lien copié."); } catch { setError("Copiez le lien affiché manuellement."); }
  }
  const roleCounts = Object.fromEntries(Object.keys(roles).map(role => [role, 0]));
  for (const account of accounts) {
    const role = account.role || account.fonction_demandee;
    if (Object.hasOwn(roleCounts, role)) roleCounts[role]++;
  }
  const unassigned = accounts.length - Object.values(roleCounts).reduce((sum, count) => sum + count, 0);
  return <div className="p-4 sm:p-8 space-y-6 overflow-y-auto"><header><h1 className="text-2xl font-bold">Comptes du bureau</h1><p className="text-text-secondary mt-1">Consultez les comptes et gérez leurs accès.</p></header>
    <section aria-labelledby="bureau-stats" className="rounded-xl border border-border-light bg-surface-light p-5 dark:border-border-dark dark:bg-surface-dark sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><h2 id="bureau-stats" className="text-lg font-bold">Inscriptions du bureau</h2><p className="mt-1 text-sm text-text-secondary">Tous les comptes inscrits, y compris l’administrateur et les comptes désactivés.</p></div>
        <div className="text-left sm:text-right"><p className="text-3xl font-bold tabular-nums">{accountsLoaded ? accounts.length : "—"}</p><p className="text-sm text-text-secondary">Total inscrit{accounts.length > 1 ? "s" : ""}</p></div>
      </div>
      <div className="mt-5 border-t border-border-light pt-4 dark:border-border-dark">
        <h3 className="text-sm font-semibold">Répartition par fonction</h3>
        <p className="mt-1 text-xs text-text-secondary">Fonction attribuée ou demandée si elle n’a pas encore été attribuée.</p>
        <dl className="mt-3 grid grid-cols-1 gap-x-6 sm:grid-cols-2 xl:grid-cols-3">{Object.entries(roles).map(([role, label]) => <div key={role} className="flex items-center justify-between gap-4 border-b border-border-light py-3 last:border-0 dark:border-border-dark"><dt className="text-sm">{label}</dt><dd className="font-semibold tabular-nums">{accountsLoaded ? roleCounts[role] : "—"}</dd></div>)}{accountsLoaded && unassigned > 0 && <div className="flex items-center justify-between gap-4 py-3"><dt className="text-sm">Fonction non renseignée</dt><dd className="font-semibold tabular-nums">{unassigned}</dd></div>}</dl>
      </div>
    </section>
    <Card className="p-4 space-y-3"><p className="font-semibold">Lien de la fiche à envoyer</p><div className="flex flex-wrap gap-2"><input aria-label="Lien d’inscription" className="flex-1 min-w-0 rounded border bg-transparent p-2" value={link} readOnly /><Button type="button" onClick={copy}>Copier le lien</Button></div></Card>
    {error && <p role="alert" className="text-red-700">{error}</p>}{notice && <p role="status" className="text-green-700">{notice}</p>}
    {accountsLoaded && accounts.length === 0 && <p>Aucune demande pour le moment.</p>}
    <div className="space-y-4">{accounts.map(a => {
      const status = statuses[a.statut] || { label: a.statut, style: "bg-gray-100 text-gray-700" };
      return <Card key={a.user_id} className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0"><h2 className="font-semibold break-words">{a.prenom} {a.nom}</h2><p className="mt-1 text-sm text-text-secondary break-words">{a.telephone} · Demande : {roles[a.fonction_demandee]}</p></div>
          <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${status.style}`}>{status.label}</span>
        </div>
        {a.role !== "manager" && <div className="mt-5 space-y-4 border-t border-border-light pt-4 dark:border-border-dark">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
            <div className="min-w-0 flex-1"><label htmlFor={`role-${a.user_id}`} className="mb-1.5 block text-sm font-medium">Fonction</label><select id={`role-${a.user_id}`} value={choices[a.user_id] || a.role || a.fonction_demandee} onChange={e => setChoices(c => ({ ...c, [a.user_id]: e.target.value }))} className="h-11 w-full rounded-lg border border-border-light bg-transparent px-3 text-sm dark:border-border-dark">{Object.entries(roles).filter(([key]) => key !== "manager").map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></div>
            <div className="flex flex-wrap gap-2"><Button disabled={busy} onClick={() => act(a, "actif")}>{a.statut === "actif" ? "Enregistrer" : a.statut === "en_attente" ? "Valider" : "Réactiver"}</Button>{a.statut === "actif" && <Button variant="outline" disabled={busy} onClick={() => act(a, "desactive")}>Désactiver</Button>}{a.statut === "en_attente" && <Button variant="outline" disabled={busy} onClick={() => act(a, "refuse")}>Refuser</Button>}</div>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end"><div className="min-w-0 flex-1"><label htmlFor={`password-${a.user_id}`} className="mb-1.5 block text-sm font-medium">Réinitialiser le mot de passe</label><input id={`password-${a.user_id}`} type="password" autoComplete="new-password" placeholder="Nouveau mot de passe" value={passwords[a.user_id] || ""} onChange={e => setPasswords(p => ({ ...p, [a.user_id]: e.target.value }))} className="h-11 w-full rounded-lg border border-border-light bg-transparent px-3 text-sm dark:border-border-dark" /></div><Button variant="outline" disabled={busy} onClick={() => reset(a)}>Réinitialiser</Button></div>
        </div>}
      </Card>;
    })}</div>
  </div>;
}
