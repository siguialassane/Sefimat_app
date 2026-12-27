import { useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { UserPlus, CheckCircle2, Clock, RotateCcw, ClipboardList } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { notify } from "@/components/ui/toast";

const VISITEUR_TYPES = [
    {
        id: "visiteur",
        label: "Visiteur",
        activeClass: "border-amber-500 bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
        hoverClass: "hover:border-amber-300",
    },
    {
        id: "seminariste",
        label: "Séminariste",
        activeClass: "border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
        hoverClass: "hover:border-emerald-300",
    },
    {
        id: "co",
        label: "CO",
        activeClass: "border-purple-500 bg-purple-50 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300",
        hoverClass: "hover:border-purple-300",
    },
    {
        id: "formateur",
        label: "Formateur",
        activeClass: "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300",
        hoverClass: "hover:border-indigo-300",
    },
];

const getTypeLabel = (id) => VISITEUR_TYPES.find((t) => t.id === id)?.label || "Visiteur";

export function VisiteurForm() {
    const { addVisiteurLocal } = useOutletContext();
    const [nom, setNom] = useState("");
    const [prenom, setPrenom] = useState("");
    const [contact, setContact] = useState("");
    const [sexe, setSexe] = useState("");
    const [typeVisiteur, setTypeVisiteur] = useState("visiteur");
    const [motif, setMotif] = useState("");
    const [saving, setSaving] = useState(false);
    const [created, setCreated] = useState(null);

    const handleSubmit = async (e) => {
        e.preventDefault();
        const nomClean = nom.trim();
        const prenomClean = prenom.trim();
        const contactClean = contact.trim();
        if (nomClean.length < 2 || prenomClean.length < 2) {
            notify.warning("Veuillez renseigner le nom et le prénom (2 caractères min.).", {
                title: "Champs requis",
            });
            return;
        }
        if (contactClean.length < 4) {
            notify.warning("Veuillez renseigner un numéro de contact valide.", {
                title: "Contact requis",
            });
            return;
        }
        if (sexe !== "homme" && sexe !== "femme") {
            notify.warning("Veuillez sélectionner le sexe (Homme ou Femme).", {
                title: "Genre requis",
            });
            return;
        }

        setSaving(true);
        try {
            const { data, error } = await supabase
                .from("visiteurs")
                .insert({
                    nom: nomClean,
                    prenom: prenomClean,
                    contact: contactClean,
                    sexe,
                    type_visiteur: typeVisiteur || "visiteur",
                    motif: motif.trim() || null,
                    heure_entree: new Date().toISOString(),
                })
                .select("id, nom, prenom, contact, sexe, type_visiteur, motif, heure_entree, heure_sortie")
                .single();
            if (error) throw error;

            addVisiteurLocal(data);
            setCreated(data);
            setNom("");
            setPrenom("");
            setContact("");
            setSexe("");
            setTypeVisiteur("visiteur");
            setMotif("");
            notify.success(`Entrée de ${data.nom} ${data.prenom} enregistrée.`, {
                title: "Visiteur enregistré",
            });
        } catch (err) {
            console.error("Erreur enregistrement visiteur:", err);
            notify.error(err.message || "Enregistrement impossible.", { title: "Erreur" });
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="h-full flex flex-col">
            <header className="hidden lg:flex items-center justify-between px-8 py-5 bg-surface-light dark:bg-surface-dark border-b border-border-light dark:border-border-dark">
                <div>
                    <h1 className="text-2xl font-bold text-text-main dark:text-white flex items-center gap-2">
                        <UserPlus className="h-6 w-6 text-amber-600" />
                        Enregistrer un Visiteur
                    </h1>
                    <p className="text-sm text-text-secondary mt-0.5">
                        L'heure d'entrée est enregistrée automatiquement dès la validation
                    </p>
                </div>
                <ThemeToggle />
            </header>

            <div className="p-4 sm:p-8 max-w-2xl w-full mx-auto">
                {created ? (
                    <Card className="border-emerald-500/40">
                        <CardContent className="p-8 flex flex-col items-center text-center gap-4">
                            <div className="h-14 w-14 rounded-full bg-emerald-500/15 flex items-center justify-center">
                                <CheckCircle2 className="h-8 w-8 text-emerald-600" />
                            </div>
                            <div>
                                <h2 className="text-xl font-bold text-text-main dark:text-white">
                                    Entrée enregistrée !
                                </h2>
                                <p className="text-sm text-text-secondary mt-1">
                                    {created.nom} {created.prenom} ({getTypeLabel(created.type_visiteur)} • {created.sexe === "homme" ? "Homme" : "Femme"}) • {created.contact}
                                </p>
                            </div>
                            <div className="flex items-center gap-2 px-5 py-3 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800">
                                <Clock className="h-5 w-5 text-amber-600" />
                                <span className="text-sm text-text-secondary">Heure d'entrée :</span>
                                <span className="text-lg font-black text-amber-600 font-mono">
                                    {new Date(created.heure_entree).toLocaleTimeString("fr-FR", {
                                        hour: "2-digit",
                                        minute: "2-digit",
                                    })}
                                </span>
                            </div>
                            <div className="flex flex-wrap justify-center gap-3 pt-2">
                                <Button className="gap-2" onClick={() => setCreated(null)}>
                                    <RotateCcw className="h-4 w-4" />
                                    Enregistrer un autre visiteur
                                </Button>
                                <Link to="/visiteurs/liste">
                                    <Button variant="outline" className="gap-2">
                                        <ClipboardList className="h-4 w-4" />
                                        Voir la liste & sorties
                                    </Button>
                                </Link>
                            </div>
                        </CardContent>
                    </Card>
                ) : (
                    <Card>
                        <CardHeader>
                            <CardTitle>Fiche d'entrée du jour</CardTitle>
                            <CardDescription>
                                Renseignez l'identité du visiteur. Son heure d'entrée sera horodatée immédiatement.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <form onSubmit={handleSubmit} className="space-y-5">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <Label htmlFor="vis-nom">Nom *</Label>
                                        <Input
                                            id="vis-nom"
                                            value={nom}
                                            onChange={(e) => setNom(e.target.value)}
                                            placeholder="Ex : KONE"
                                            maxLength={100}
                                            required
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="vis-prenom">Prénom(s) *</Label>
                                        <Input
                                            id="vis-prenom"
                                            value={prenom}
                                            onChange={(e) => setPrenom(e.target.value)}
                                            placeholder="Ex : Ibrahim"
                                            maxLength={150}
                                            required
                                        />
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="vis-contact">Contact / Téléphone *</Label>
                                    <Input
                                        id="vis-contact"
                                        type="tel"
                                        value={contact}
                                        onChange={(e) => setContact(e.target.value)}
                                        placeholder="Ex : 07 00 00 00 00"
                                        maxLength={40}
                                        required
                                    />
                                </div>

                                <div className="space-y-2">
                                    <Label>Catégorie *</Label>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                        {VISITEUR_TYPES.map((opt) => (
                                            <button
                                                key={opt.id}
                                                type="button"
                                                onClick={() => setTypeVisiteur(opt.id)}
                                                className={`py-3 px-3 rounded-xl border-2 text-sm font-semibold transition-all ${
                                                    typeVisiteur === opt.id
                                                        ? opt.activeClass
                                                        : `border-border-light dark:border-border-dark text-text-secondary ${opt.hoverClass}`
                                                }`}
                                            >
                                                {opt.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <Label>Sexe (H / F) *</Label>
                                    <div className="grid grid-cols-2 gap-3">
                                        <button
                                            type="button"
                                            onClick={() => setSexe("homme")}
                                            className={`py-3 px-4 rounded-xl border-2 text-sm font-semibold transition-all ${
                                                sexe === "homme"
                                                    ? "border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300"
                                                    : "border-border-light dark:border-border-dark text-text-secondary hover:border-blue-300"
                                            }`}
                                        >
                                            Homme (H)
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setSexe("femme")}
                                            className={`py-3 px-4 rounded-xl border-2 text-sm font-semibold transition-all ${
                                                sexe === "femme"
                                                    ? "border-pink-500 bg-pink-50 text-pink-700 dark:bg-pink-900/30 dark:text-pink-300"
                                                    : "border-border-light dark:border-border-dark text-text-secondary hover:border-pink-300"
                                            }`}
                                        >
                                            Femme (F)
                                        </button>
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="vis-motif">Motif / Observation (optionnel)</Label>
                                    <Input
                                        id="vis-motif"
                                        value={motif}
                                        onChange={(e) => setMotif(e.target.value)}
                                        placeholder="Ex : Parent de séminariste, invité, livraison..."
                                        maxLength={200}
                                    />
                                </div>

                                <Button type="submit" disabled={saving} className="w-full h-11 text-base gap-2">
                                    <Clock className="h-4 w-4" />
                                    {saving ? "Enregistrement en cours…" : "Valider l'entrée maintenant"}
                                </Button>
                            </form>
                        </CardContent>
                    </Card>
                )}
            </div>
        </div>
    );
}
