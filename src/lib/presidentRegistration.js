import { z } from "zod";

const optionalText = z.string().trim().optional().default("");
const optionalNumber = z.preprocess(value => value === "" || value == null || Number.isNaN(value) ? undefined : Number(value), z.number().int().min(0).optional());
export const presidentRegistrationSchema = z.object({
  nom: z.string().trim().min(2, "Saisissez le nom du séminariste."),
  prenom: z.string().trim().min(2, "Saisissez le prénom du séminariste."),
  age: z.preprocess(value => value === "" || value == null ? undefined : Number(value), z.number({ error: "Saisissez l’âge." }).int("Saisissez un âge entier.").min(1, "Saisissez un âge valide.").max(120, "Saisissez un âge valide.")),
  nomParent: z.string().trim().min(2, "Saisissez le nom d’un parent."),
  numeroParent: z.string().trim().min(8, "Saisissez le numéro d’un parent."),
  sexe: z.enum(["", "homme", "femme"]).default(""),
  niveauEtude: z.enum(["", "aucun", "primaire", "secondaire", "superieur", "arabe"]).default(""),
  telephone: optionalText, ecole: optionalText, prenomParent: optionalText,
  lieuHabitation: optionalText, numeroUrgence: optionalText,
  nombreParticipations: optionalNumber,
  montantPaye: optionalNumber.refine(value => value === undefined || value <= 5000, "Le montant ne peut pas dépasser 5 000 FCFA."),
  modePaiement: z.enum(["especes", "mobile_money", "virement"]).default("especes"),
});
export const presidentRegistrationWithPaymentSchema = presidentRegistrationSchema.extend({
  montantPaye: z.preprocess(value => value === "" || value == null ? undefined : Number(value),
    z.number({ error: "Saisissez le montant versé." }).int("Saisissez un montant entier.").min(1, "Le montant doit être supérieur à zéro.").max(5000, "Le montant ne peut pas dépasser 5 000 FCFA.")),
});

export function toPresidentRegistration(data, photoUrl = null) {
  return {
    nom: data.nom, prenom: data.prenom, age: data.age,
    nom_parent: data.nomParent, numero_parent: data.numeroParent,
    sexe: data.sexe || null, niveau_etude: data.niveauEtude || null,
    telephone: data.telephone || null, ecole: data.ecole || null,
    prenom_parent: data.prenomParent || null, lieu_habitation: data.lieuHabitation || null,
    nombre_participations: data.nombreParticipations ?? null,
    numero_urgence: data.numeroUrgence || null, photo_url: photoUrl,
    montant_paye: data.montantPaye ?? 0, mode_paiement: data.modePaiement,
  };
}
