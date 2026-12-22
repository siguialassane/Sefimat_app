import { useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

export function ChangePassword() {
  const { user, getDefaultRoute } = useAuth();
  const [oldPassword, setOldPassword] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault(); setError(""); setSuccess("");
    if (password.length < 8 || password !== confirmation) return setError("Les nouveaux mots de passe doivent être identiques et contenir au moins 8 caractères.");
    setBusy(true);
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({ phone: user.telephone, password: oldPassword });
      if (signInError) throw new Error("Mot de passe actuel incorrect.");
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setOldPassword(""); setPassword(""); setConfirmation(""); setSuccess("Votre mot de passe a été modifié.");
    } catch (err) { setError(err.message || "Modification impossible."); }
    finally { setBusy(false); }
  }
  return <main className="min-h-screen p-4 sm:p-8 bg-background-light dark:bg-background-dark"><div className="max-w-lg mx-auto space-y-4"><Link className="text-primary font-semibold" to={getDefaultRoute()}>Retour à mon espace</Link><h1 className="text-2xl font-bold">Changer mon mot de passe</h1><Card className="p-6"><form className="space-y-4" onSubmit={submit}>
  {error && <p role="alert" className="text-red-700">{error}</p>}<p role="status" className="text-green-700">{success}</p>
  <div><Label htmlFor="current-password">Mot de passe actuel</Label><Input id="current-password" type="password" autoComplete="current-password" value={oldPassword} onChange={e => setOldPassword(e.target.value)} required /></div>
  <div><Label htmlFor="new-password">Nouveau mot de passe</Label><Input id="new-password" type="password" autoComplete="new-password" minLength={8} value={password} onChange={e => setPassword(e.target.value)} required /></div>
  <div><Label htmlFor="confirm-password">Confirmer le nouveau mot de passe</Label><Input id="confirm-password" type="password" autoComplete="new-password" minLength={8} value={confirmation} onChange={e => setConfirmation(e.target.value)} required /></div>
  <Button type="submit" disabled={busy}>{busy ? "Enregistrement…" : "Modifier mon mot de passe"}</Button></form></Card></div></main>;
}
