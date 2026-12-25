import { useState, useMemo } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useData } from "@/contexts";
import { supabase } from "@/lib/supabase";
import { uploadPhoto } from "@/lib/storage";
import { presidentRegistrationSchema, toPresidentRegistration } from "@/lib/presidentRegistration";
import { notify } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Card } from "@/components/ui/card";
import { PhotoCapture } from "@/components/ui/photo-capture";
import { TablePagination, usePagination } from "@/components/ui/table-pagination";
import { isExcluScientifique } from "@/lib/scientifique";

function valuesFor(item) { return { nom: item.nom || "", prenom: item.prenom || "", age: item.age ?? "", nomParent: item.nom_parent || "", numeroParent: item.numero_parent || "", sexe: item.sexe || "", niveauEtude: item.niveau_etude || "", telephone: item.telephone || "", ecole: item.ecole || "", prenomParent: item.prenom_parent || "", lieuHabitation: item.lieu_habitation || "", nombreParticipations: item.nombre_participations ?? "", numeroUrgence: item.numero_urgence || "", montantPaye: "", modePaiement: "especes" }; }

function EditDossier({ dossier, onSaved, onClose }) {
  const [photo, setPhoto] = useState(null);
  const [busy, setBusy] = useState(false);
  const [complete, setComplete] = useState(dossier.a_completer_scientifique === false);
  const { register, handleSubmit, formState: { errors } } = useForm({ resolver: zodResolver(presidentRegistrationSchema), defaultValues: valuesFor(dossier) });
  const field = (name, label, props = {}) => <div className="space-y-2"><Label htmlFor={`edit-${name}`}>{label}{props.required && <span aria-hidden="true" className="text-red-500"> *</span>}</Label><Input id={`edit-${name}`} {...register(name)} {...props} aria-invalid={!!errors[name]} aria-describedby={errors[name] ? `edit-${name}-error` : undefined} />{errors[name] && <p id={`edit-${name}-error`} className="text-sm text-red-600" role="alert">{errors[name].message}</p>}</div>;
  async function submit(data) {
    setBusy(true);
    try {
      const url = photo ? await uploadPhoto(photo, "scientifique") : dossier.photo_url || null;
      const payload = toPresidentRegistration(data, url);
      delete payload.montant_paye; delete payload.mode_paiement;
      payload.completion_scientifique = complete;
      const { data: result, error } = await supabase.rpc("completer_dossier_scientifique", { p_id: dossier.id, p_data: payload });
      if (error) throw error;
      notify.success(result?.completion_scientifique ? "Le dossier est marqué comme complété." : "Les modifications sont enregistrées. Le dossier reste à compléter.");
      await onSaved();
      onClose();
    } catch (error) { notify.error(error.message || "Veuillez réessayer.", { title: "Enregistrement impossible" }); }
    finally { setBusy(false); }
  }
  return <Card className="p-5 sm:p-7"><form onSubmit={handleSubmit(submit)} className="space-y-6"><div><h2 className="text-lg font-semibold">Compléter le dossier de {dossier.prenom} {dossier.nom}</h2><p className="mt-1 text-sm text-text-secondary">Les champs marqués d’un * sont obligatoires. Les autres informations, y compris la photo, sont facultatives.</p></div>
    <div className="grid gap-4 sm:grid-cols-2">{field("nom", "Nom", { required: true })}{field("prenom", "Prénom(s)", { required: true })}{field("age", "Âge", { required: true, type: "number", min: 1, max: 120 })}{field("nomParent", "Nom du parent", { required: true })}{field("numeroParent", "Numéro du parent", { required: true, type: "tel" })}{field("prenomParent", "Prénom du parent")}
      <div className="space-y-2"><Label htmlFor="edit-sexe">Genre</Label><Select id="edit-sexe" {...register("sexe")}><option value="">Non renseigné</option><option value="homme">Homme</option><option value="femme">Femme</option></Select></div>
      <div className="space-y-2"><Label htmlFor="edit-niveau">Niveau d’étude</Label><Select id="edit-niveau" {...register("niveauEtude")}><option value="">Non renseigné</option><option value="aucun">Aucun</option><option value="primaire">Primaire</option><option value="secondaire">Secondaire</option><option value="superieur">Universitaire</option><option value="arabe">Arabe</option></Select></div>
      {field("telephone", "Téléphone du séminariste", { type: "tel" })}{field("ecole", "École")}{field("lieuHabitation", "Lieu d’habitation")}{field("nombreParticipations", "Nombre de participations", { type: "number", min: 0 })}{field("numeroUrgence", "Numéro d’urgence", { type: "tel" })}</div>
    <div><p className="mb-2 text-sm font-medium">Photo du séminariste</p><PhotoCapture key={dossier.id} onPhotoCapture={setPhoto} existingPhoto={dossier.photo_url} required={false} /></div>
    <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={complete} onChange={e => setComplete(e.target.checked)} className="h-4 w-4 accent-primary" />La cellule scientifique a terminé la vérification de ce dossier.</label>
    <div className="flex flex-wrap gap-3"><Button type="submit" disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer les informations"}</Button><Button type="button" variant="outline" onClick={onClose} disabled={busy}>Annuler</Button></div>
  </form></Card>;
}

export function DossiersSections() {
  const { inscriptions, loading, error, refresh } = useData();
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState("");
  const dossiers = useMemo(() => inscriptions.filter(i => i.created_by === "president" && !isExcluScientifique(i) && `${i.nom || ""} ${i.prenom || ""} ${i.reference_id || ""}`.toLocaleLowerCase("fr").includes(search.trim().toLocaleLowerCase("fr"))), [inscriptions, search]);
  const pagination = usePagination(dossiers, 15);
  return <main className="h-full overflow-y-auto p-4 sm:p-8"><div className="mx-auto max-w-5xl space-y-6"><header><h1 className="text-2xl font-bold">Dossiers des sections</h1><p className="mt-2 text-sm text-text-secondary">Complétez les informations des séminaristes inscrits par les présidents de section.</p></header>
    {selected ? <EditDossier key={selected.id} dossier={selected} onClose={() => setSelected(null)} onSaved={refresh} /> : <Card className="p-5 space-y-4"><div><Label htmlFor="search-section">Rechercher un dossier</Label><Input id="search-section" value={search} onChange={e => setSearch(e.target.value)} placeholder="Nom, prénom ou référence" className="mt-2" /></div>
      {error ? <p role="alert" className="text-red-600">Chargement impossible : {error}</p> : loading ? <p>Chargement…</p> : dossiers.length === 0 ? <p className="text-text-secondary">Aucun dossier trouvé.</p> : <><div className="divide-y divide-border-light dark:divide-border-dark">{pagination.pageItems.map(item => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><p className="font-semibold">{item.nom} {item.prenom}</p><p className="mt-1 text-sm text-text-secondary">{item.reference_id || "Sans référence"} · {item.chef_quartier?.zone || "Section"} · {item.a_completer_scientifique ? "À compléter" : "Vérifié"}</p></div><Button variant="outline" onClick={() => setSelected(item)}>Modifier le dossier</Button></div>)}</div><TablePagination page={pagination.page} totalPages={pagination.totalPages} totalItems={pagination.totalItems} startIndex={pagination.startIndex} endIndex={pagination.endIndex} onPageChange={pagination.setPage} className="px-0" /></>}
    </Card>}
  </div></main>;
}
