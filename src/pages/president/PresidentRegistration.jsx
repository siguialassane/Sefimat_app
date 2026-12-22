import { useEffect, useState } from "react";
import { Link, useNavigate, useOutletContext, useParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { PhotoCapture } from "@/components/ui/photo-capture";
import { uploadPhoto } from "@/lib/storage";
import { presidentRegistrationSchema, presidentRegistrationWithPaymentSchema, toPresidentRegistration } from "@/lib/presidentRegistration";
import { notify } from "@/components/ui/toast";

const defaults = { nom: "", prenom: "", age: "", nomParent: "", numeroParent: "", sexe: "", niveauEtude: "", telephone: "", ecole: "", prenomParent: "", lieuHabitation: "", nombreParticipations: "", numeroUrgence: "", montantPaye: "", modePaiement: "especes" };

const personalColumns = {
  nom: "nom", prenom: "prenom", age: "age", nomParent: "nom_parent", numeroParent: "numero_parent",
  sexe: "sexe", niveauEtude: "niveau_etude", telephone: "telephone", ecole: "ecole",
  prenomParent: "prenom_parent", lieuHabitation: "lieu_habitation", nombreParticipations: "nombre_participations",
  numeroUrgence: "numero_urgence",
};

export function PresidentRegistration() {
  const { inscriptionId } = useParams();
  const { supabase, president } = useOutletContext();
  const [result, setResult] = useState(null);
  const listUrl = "../inscriptions";

  useEffect(() => {
    if (!inscriptionId) return;
    const controller = new AbortController();
    async function load() {
      try {
        const { data, error } = await supabase.from("inscriptions")
          .select(`id,photo_url,${Object.values(personalColumns).join(",")}`)
          .eq("id", inscriptionId).eq("chef_quartier_id", president.id)
          .eq("created_by", "president").abortSignal(controller.signal).maybeSingle();
        if (!controller.signal.aborted) setResult({ id: inscriptionId, data, error });
      } catch (error) {
        if (!controller.signal.aborted) setResult({ id: inscriptionId, error });
      }
    }
    load();
    return () => controller.abort();
  }, [inscriptionId, president.id, supabase]);

  if (!inscriptionId) return <RegistrationForm key="new" />;
  if (result?.id !== inscriptionId) return <p className="p-6" role="status">Chargement du dossier…</p>;
  if (!result.data || result.error) return (
    <div className="space-y-4 p-6">
      <p role="alert">{result.error ? "Impossible de charger le dossier." : "Cette inscription est introuvable dans votre section."}</p>
      <Link className="underline" to={listUrl}>Retour aux inscriptions</Link>
    </div>
  );
  return <RegistrationForm key={inscriptionId} inscription={result.data} />;
}

function RegistrationForm({ inscription }) {
  const { president, supabase } = useOutletContext();
  const navigate = useNavigate();
  const editing = Boolean(inscription);
  const initialValues = editing
    ? Object.fromEntries(Object.entries(personalColumns).map(([key, column]) => [key, String(inscription[column] ?? "")]))
    : defaults;
  const resolver = editing
    ? (values, context, options) => {
        // Valider les champs modifiés pour permettre de compléter une ancienne fiche partielle.
        const keys = Object.keys(personalColumns).filter(key => values[key] !== initialValues[key]);
        const schema = presidentRegistrationSchema.pick(Object.fromEntries(keys.map(key => [key, true])));
        return zodResolver(schema)(values, context, options);
      }
    : zodResolver(presidentRegistrationWithPaymentSchema);
  const [photo, setPhoto] = useState(null);
  const [photoKey, setPhotoKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const { register, handleSubmit, reset, formState: { errors, isDirty } } = useForm({ resolver, defaultValues: initialValues });
  async function submit(data) {
    if (editing && !Object.keys(data).length && !photo) return;
    setBusy(true);
    try {
      const photoUrl = photo ? await uploadPhoto(photo, "president") : null;
      if (editing) {
        const mapped = toPresidentRegistration(data, photoUrl);
        const changes = Object.fromEntries(Object.keys(data).map(key => {
          const column = personalColumns[key];
          return [column, mapped[column]];
        }));
        if (photoUrl) changes.photo_url = photoUrl;
        const { error } = await supabase.rpc("modifier_inscription_section", {
          p_id: inscription.id, p_changements: changes,
        });
        if (error) throw error;
        notify.success("La fiche du participant a été mise à jour.");
        navigate("../inscriptions");
        return;
      }
      const { error } = await supabase.rpc("inscrire_section", { p_data: toPresidentRegistration(data, photoUrl) });
      if (error) throw error;
      notify.success("L’inscription a été enregistrée. La cellule scientifique pourra compléter le dossier.", { title: "Inscription enregistrée" });
      reset(defaults); setPhoto(null); setPhotoKey(value => value + 1);
    } catch (error) { notify.error(error.message || "Veuillez réessayer.", { title: editing ? "Modification impossible" : "Inscription impossible" }); }
    finally { setBusy(false); }
  }
  const field = (name, label, props = {}) => <div className="space-y-2"><Label htmlFor={name}>{label}{props.required && <span aria-hidden="true" className="text-red-500"> *</span>}</Label><Input id={name} {...register(name)} {...props} required={!editing && props.required} aria-invalid={!!errors[name]} aria-describedby={errors[name] ? `${name}-error` : undefined} />{errors[name] && <p id={`${name}-error`} className="text-sm text-red-600" role="alert">{errors[name].message}</p>}</div>;
  const photoField = <div className="space-y-2"><p className="text-sm font-medium">{editing ? "Ajouter ou remplacer la photo" : "Photo facultative"}</p>{editing && inscription.photo_url && <img className="h-24 w-24 rounded-lg object-cover" src={inscription.photo_url} alt="Photo actuelle du participant" />}<PhotoCapture key={photoKey} onPhotoCapture={setPhoto} required={false} /></div>;
  return <main className="h-full overflow-y-auto bg-background-light dark:bg-background-dark p-4 sm:p-8"><div className="mx-auto max-w-2xl space-y-6">
    <header><h1 className="text-2xl font-bold text-text-main dark:text-white">{editing ? "Modifier la fiche du participant" : "Inscription au séminaire"}</h1><p className="mt-2 text-sm text-text-secondary">Section : {president?.zone} · Président : {president?.nom_complet}</p><p className="mt-2 text-sm text-text-secondary">Les champs marqués d’un * sont obligatoires. La cellule scientifique pourra compléter les autres informations.</p></header>
    <Card className="p-5 sm:p-7"><form onSubmit={handleSubmit(submit)} className="space-y-8">
      <section className="space-y-4"><h2 className="text-lg font-semibold">Séminariste</h2><div className="grid gap-4 sm:grid-cols-2">{field("nom", "Nom", { required: true, autoComplete: "family-name" })}{field("prenom", "Prénom(s)", { required: true, autoComplete: "given-name" })}{field("age", "Âge", { required: true, type: "number", min: 1, max: 120, inputMode: "numeric" })}</div></section>
      <section className="space-y-4"><h2 className="text-lg font-semibold">Parent</h2><div className="grid gap-4 sm:grid-cols-2">{field("nomParent", "Nom du parent", { required: true })}{field("numeroParent", "Numéro du parent", { required: true, type: "tel", autoComplete: "tel" })}</div></section>
      <details open={editing || undefined} className="rounded-lg border border-border-light p-4 dark:border-border-dark"><summary className="cursor-pointer font-semibold">Informations complémentaires facultatives</summary><div className="mt-5 space-y-5"><div className="grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="sexe">Genre</Label><Select id="sexe" {...register("sexe")}><option value="">Non renseigné</option><option value="homme">Homme</option><option value="femme">Femme</option></Select></div><div className="space-y-2"><Label htmlFor="niveauEtude">Niveau d’étude</Label><Select id="niveauEtude" {...register("niveauEtude")}><option value="">Non renseigné</option><option value="aucun">Aucun</option><option value="primaire">Primaire</option><option value="secondaire">Secondaire</option><option value="superieur">Universitaire</option><option value="arabe">Arabe</option></Select></div>{field("telephone", "Téléphone du séminariste", { type: "tel" })}{field("ecole", "École")}{field("prenomParent", "Prénom du parent")}{field("lieuHabitation", "Lieu d’habitation")}{field("nombreParticipations", "Nombre de participations", { type: "number", min: 0 })}{field("numeroUrgence", "Numéro d’urgence", { type: "tel" })}</div>{!editing && photoField}</div></details>
      {editing && photoField}
      {!editing && <section className="space-y-4"><h2 className="text-lg font-semibold">Paiement</h2><p className="text-sm text-text-secondary">Indiquez le montant versé, entre 1 et 5 000 FCFA. Il sera transmis à la finance.</p><div className="grid gap-4 sm:grid-cols-2">{field("montantPaye", "Montant versé (FCFA)", { required: true, type: "number", min: 1, max: 5000, step: 1 })}<div className="space-y-2"><Label htmlFor="modePaiement">Mode de paiement</Label><Select id="modePaiement" {...register("modePaiement")}><option value="especes">Espèces</option><option value="mobile_money">Mobile Money</option><option value="virement">Virement</option></Select></div></div></section>}
      <div className="flex flex-wrap items-center gap-4"><Button type="submit" disabled={busy || (editing && !isDirty && !photo)}>{busy ? "Enregistrement…" : editing ? "Enregistrer les modifications" : "Enregistrer l’inscription"}</Button>{editing && <Link className="underline" to="../inscriptions">Retour aux inscriptions</Link>}</div>
    </form></Card>
  </div></main>;
}
