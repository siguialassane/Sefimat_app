import { useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Search } from "lucide-react";
import { useData } from "@/contexts";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { TablePagination, usePagination } from "@/components/ui/table-pagination";
import { getFinanceStatusMeta, isPresidentRegistration } from "@/lib/finance";

export function ManagerRegistrations() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { inscriptions, chefsQuartier, loading, error } = useData();
  const [search, setSearch] = useState("");
  const [photo, setPhoto] = useState(null);
  const dialogRef = useRef(null);
  const president = (chefsQuartier || []).find(item => String(item.id) === String(id));
  const dossiers = useMemo(() => inscriptions.filter(item => id ? String(item.chef_quartier_id) === String(id) : !isPresidentRegistration(item)), [inscriptions, id]);
  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("fr");
    return term ? dossiers.filter(item => [item.nom, item.prenom, item.reference_id, item.telephone].some(value => String(value || "").toLocaleLowerCase("fr").includes(term))) : dossiers;
  }, [dossiers, search]);
  const pagination = usePagination(filtered, 15);
  const title = id ? (president ? `Inscrits de ${president.nom_complet}` : "Inscrits du président") : "Inscrits via guichet";
  return <main className="w-full max-w-6xl mx-auto p-4 md:p-8 space-y-6">
    <Button variant="outline" size="sm" onClick={() => navigate("/manager/dashboard")}><ArrowLeft className="h-4 w-4" /> Retour à la vue globale</Button>
    <header><h1 className="text-2xl font-bold text-text-main dark:text-white">{title}</h1><p className="mt-1 text-sm text-text-secondary">{id && president?.zone ? `${president.zone} · ` : ""}{loading ? "Chargement…" : `${dossiers.length} inscrit${dossiers.length > 1 ? "s" : ""}`}</p></header>
    <Card className="overflow-hidden"><div className="p-4 border-b border-border-light dark:border-border-dark"><label htmlFor="search-inscrits" className="block mb-2 text-sm font-medium">Rechercher un inscrit</label><div className="relative max-w-md"><Search className="absolute left-3 top-3 h-4 w-4 text-text-secondary" aria-hidden="true" /><Input id="search-inscrits" className="pl-10" value={search} onChange={e => setSearch(e.target.value)} placeholder="Nom, prénom, référence ou téléphone" /></div></div>
      {error ? <p role="alert" className="p-6 text-red-600">Impossible de charger les inscrits : {error}</p> : loading ? <p className="p-6 text-text-secondary">Chargement des inscrits…</p> : id && !president ? <p className="p-6 text-text-secondary">Président introuvable.</p> : filtered.length === 0 ? <p className="p-6 text-text-secondary">{search ? "Aucun inscrit ne correspond à votre recherche." : "Aucun inscrit pour le moment."}</p> : <><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-gray-50 dark:bg-gray-800/50"><tr><th className="p-4">Inscrit</th><th className="p-4">Référence</th><th className="p-4">Téléphone</th><th className="p-4">Montant déclaré</th><th className="p-4">Paiement</th></tr></thead><tbody className="divide-y divide-border-light dark:divide-border-dark">{pagination.pageItems.map(item => { const meta = getFinanceStatusMeta(item); return <tr key={item.id}><td className="p-4"><div className="flex items-center gap-3">{item.photo_url ? <button type="button" className="shrink-0 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" aria-label={`Agrandir la photo de ${item.prenom} ${item.nom}`} onClick={() => { setPhoto(item); dialogRef.current?.showModal(); }}><img src={item.photo_url} alt="" loading="lazy" className="h-12 w-12 rounded-full object-cover" /></button> : <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gray-100 text-xs text-text-secondary dark:bg-white/10">—</span>}<span className="font-medium">{item.nom} {item.prenom}</span></div></td><td className="p-4">{item.reference_id || "—"}</td><td className="p-4">{item.telephone || "—"}</td><td className="p-4 whitespace-nowrap">{new Intl.NumberFormat("fr-FR").format(item.montant_total_paye || 0)} FCFA</td><td className="p-4"><Badge variant={meta.variant}>{meta.label}</Badge></td></tr>; })}</tbody></table></div><TablePagination page={pagination.page} totalPages={pagination.totalPages} totalItems={pagination.totalItems} startIndex={pagination.startIndex} endIndex={pagination.endIndex} onPageChange={pagination.setPage} /></>}
    </Card>
    <dialog ref={dialogRef} onClose={() => setPhoto(null)} aria-labelledby="photo-title" className="m-auto w-[min(90vw,32rem)] rounded-xl bg-surface-light p-4 text-text-main shadow-xl backdrop:bg-black/70 dark:bg-surface-dark dark:text-white">
      <div className="flex items-center justify-between gap-4 pb-3"><h2 id="photo-title" className="font-semibold">Photo de {photo?.prenom} {photo?.nom}</h2><Button variant="outline" size="sm" onClick={() => dialogRef.current?.close()}>Fermer</Button></div>
      {photo?.photo_url && <img src={photo.photo_url} alt={`Photo de ${photo.prenom} ${photo.nom}`} className="mx-auto max-h-[70vh] w-auto max-w-full rounded-lg object-contain" />}
    </dialog>
  </main>;
}
