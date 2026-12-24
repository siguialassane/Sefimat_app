import forms from "./reportForms.json" with { type: "json" };

const titles = {
    protocole: ["Suivi des rapports", "Protocole"],
    hebergement: ["Hébergement", "Dortoirs", "Hygiène des bâtiments"],
    hygiene: ["Eau et assainissement", "Répartition des personnes"],
    secretariat: ["Correspondance", "Accueil et orientation"],
    sante: ["Suivi des patients", "Diagnostics", "Traitements"],
    logistique: ["Matériel", "Transport"],
    securite: ["Sécurité", "Participation", "Incidents"],
    mobilisation: ["Activités", "Participation"],
    pepiniere: ["Programme", "Participation", "Formateurs"],
    formation: ["Programme", "Participation", "Formateurs"],
    restauration: ["Menus", "Distribution des repas"],
    communication: ["Plan média", "Réalisation média"],
};
const sharedTitles = ["Satisfaction", "Évaluations", "Difficultés", "Actions", "Besoins", "Bonnes pratiques", "Histoire à succès", "Recommandations", "Annexes"];

export const stamp = value => value ? new Date(value).toLocaleString("fr-FR", {
    timeZone: "Africa/Abidjan", dateStyle: "short", timeStyle: "short",
}) : "—";

export const dateLabel = day => new Date(day + "T12:00:00Z").toLocaleDateString("fr-FR", {
    timeZone: "Africa/Abidjan", day: "numeric", month: "long", year: "numeric",
});

function fieldInfo(text, key) {
    const split = text.indexOf(" — ");
    const row = split < 0 ? "" : text.slice(0, split);
    const label = split < 0 ? text : text.slice(split + 3);
    const long = label.length > 65 || /observations|difficulté|recommandation|situation|histoire|pratique|action de|thème|impact|résultat|description|leçon|motif/i.test(label);
    return { key, row, label, long };
}

// Les clés d’origine sont conservées pour relire les rapports déjà enregistrés.
const sections = Object.fromEntries(Object.entries(forms).map(([id, source]) => {
    const names = id === "communication" ? titles[id] : [...titles[id], ...sharedTitles];
    return [id, source.map((entry, index) => ({
        title: names[index] || entry.title,
        notes: [entry.title, ...(entry.notes || [])].filter(note => note !== names[index]),
        fields: entry.fields.map((field, i) => fieldInfo(field, index + "-" + i)),
    }))];
}));

export const sectionsFor = id => sections[id] || [];
