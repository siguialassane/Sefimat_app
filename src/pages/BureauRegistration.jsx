import { useState } from "react";
import { Link } from "react-router-dom";
import { signupClient } from "@/lib/supabase";
import { normalizePhone } from "@/lib/phone";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";

export function BureauRegistration() {
  const [form, setForm] = useState({ nom: "", prenom: "", telephone: "", fonction: "", password: "", confirmation: "" });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);
  const change = e => setForm(f => ({ ...f, [e.target.name]: e.target.value }));
  async function submit(e) {
    e.preventDefault();
    const phone = normalizePhone(form.telephone);
    if (!phone) return setMessage("Saisissez un numéro ivoirien valide à 10 chiffres.");
    if (form.password.length < 8) return setMessage("Le mot de passe doit contenir au moins 8 caractères.");
    if (form.password !== form.confirmation) return setMessage("Les mots de passe ne correspondent pas.");
    setBusy(true); setMessage("");
    try {
      const { data, error } = await signupClient.auth.signUp({ phone, password: form.password, options: { data: { type_compte: "bureau", nom: form.nom.trim(), prenom: form.prenom.trim(), fonction: form.fonction } } });
      if (error) throw error;
      if (!data.user) throw new Error("Inscription impossible. Contactez l’administrateur.");
      await signupClient.auth.signOut();
      setForm(f => ({ ...f, password: "", confirmation: "" }));
      setDone(true);
    } catch (error) { setMessage(error.message || "Inscription impossible. Réessayez."); }
    finally { setBusy(false); }
  }
  return <main className="min-h-screen bg-background-light dark:bg-background-dark px-4 py-10"><div className="max-w-xl mx-auto space-y-6">
    <header><Link to="/login" className="text-primary font-semibold">SEFIMAP</Link><h1 className="text-2xl font-bold mt-3">Demande d’accès au bureau</h1><p className="text-text-secondary mt-2">Remplissez votre fiche pour créer votre compte et accéder à votre espace.</p></header>
    <Card className="p-6">{done ? <div className="space-y-3"><h2 className="font-bold text-xl">Demande enregistrée</h2><p>Votre compte est créé. Connectez-vous avec votre numéro et votre mot de passe.</p><Link className="text-primary font-semibold" to="/login">Aller à la connexion</Link></div> :
      <form onSubmit={submit} className="space-y-4">
        {message && <p role="alert" className="p-3 rounded bg-red-50 text-red-800">{message}</p>}
        <div><Label htmlFor="nom">Nom</Label><Input id="nom" name="nom" value={form.nom} onChange={change} maxLength={100} required /></div>
        <div><Label htmlFor="prenom">Prénom(s)</Label><Input id="prenom" name="prenom" value={form.prenom} onChange={change} maxLength={150} required /></div>
        <div><Label htmlFor="telephone">Numéro WhatsApp</Label><Input id="telephone" name="telephone" type="tel" autoComplete="tel" value={form.telephone} onChange={change} placeholder="05 03 00 28 17" required /></div>
        <div><Label htmlFor="fonction">Fonction demandée</Label><select id="fonction" name="fonction" value={form.fonction} onChange={change} required className="w-full rounded border p-2 bg-transparent"><option value="">Choisir une fonction</option><option value="secretaire">Secrétariat</option><option value="financier">Finance</option><option value="scientifique">Scientifique</option><option value="president">Présidence</option><option value="manager_section">Manager des sections</option></select></div>
        <div><Label htmlFor="password">Mot de passe</Label><Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} value={form.password} onChange={change} required /></div>
        <div><Label htmlFor="confirmation">Confirmer le mot de passe</Label><Input id="confirmation" name="confirmation" type="password" autoComplete="new-password" minLength={8} value={form.confirmation} onChange={change} required /></div>
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Enregistrement…" : "Envoyer ma demande"}</Button>
      </form>}</Card>
  </div></main>;
}
