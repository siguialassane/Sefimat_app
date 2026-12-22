import assert from "node:assert/strict";
import { presidentRegistrationSchema, presidentRegistrationWithPaymentSchema, toPresidentRegistration } from "./src/lib/presidentRegistration.js";

const minimal = { nom: "KONE", prenom: "Awa", age: "12", nomParent: "KONE", numeroParent: "0102030405", sexe: "", niveauEtude: "", modePaiement: "especes" };
const result = presidentRegistrationSchema.safeParse(minimal);
assert.ok(result.success, "La cellule scientifique peut modifier le dossier sans modifier le paiement");
const row = toPresidentRegistration(result.data);
assert.equal(row.photo_url, null);
assert.equal(row.sexe, null);
assert.equal(row.niveau_etude, null);
assert.equal(row.montant_paye, 0);
assert.equal(row.age, 12);
for (const field of ["nom", "prenom", "age", "nomParent", "numeroParent"]) {
  assert.equal(presidentRegistrationSchema.safeParse({ ...minimal, [field]: "" }).success, false, `${field} doit être obligatoire`);
}
for (const age of ["0", "121", "1.5"]) assert.equal(presidentRegistrationSchema.safeParse({ ...minimal, age }).success, false, `Âge ${age} invalide`);
assert.equal(presidentRegistrationSchema.safeParse({ ...minimal, montantPaye: "5001" }).success, false);
assert.equal(presidentRegistrationSchema.safeParse({ ...minimal, montantPaye: "1200", sexe: "femme", niveauEtude: "arabe" }).success, true);
assert.equal(presidentRegistrationWithPaymentSchema.safeParse(minimal).success, false);
assert.equal(presidentRegistrationWithPaymentSchema.safeParse({ ...minimal, montantPaye: "1200" }).success, true);
console.log("Champs obligatoires, montant initial et édition scientifique : OK");
