// Structure fidèle des 24 questions du document "Questionnaire d'enquête — Usage des drogues et substances psychoactives en milieu scolaire"
// type: "single" (1 seul choix), "multi" (plusieurs choix possibles), "text" (réponse libre)

export const ENQUETE_SECTIONS = [
    {
        id: "infos",
        short: "I. Infos générales",
        title: "I. Informations générales",
        questions: [
            {
                key: "q1",
                number: 1,
                label: "Sexe :",
                type: "single",
                options: ["Masculin", "Féminin", "Je préfère ne pas répondre"],
            },
            {
                key: "q2",
                number: 2,
                label: "Âge :",
                type: "single",
                options: ["Moins de 12 ans", "12 à 14 ans", "15 à 17 ans", "18 ans et plus"],
            },
            {
                key: "q3",
                number: 3,
                label: "Classe :",
                type: "single",
                options: ["6e – 5e", "4e – 3e", "Seconde", "Première", "Terminale", "Autre"],
                otherOption: "Autre",
                otherPlaceholder: "Préciser la classe…",
            },
            {
                key: "q4",
                number: 4,
                label: "Avec qui vis-tu principalement ?",
                type: "single",
                options: [
                    "Mes deux parents",
                    "Un seul parent",
                    "Un membre de ma famille",
                    "Autre / Je préfère ne pas répondre",
                ],
            },
        ],
    },
    {
        id: "connaissance",
        short: "II. Connaissances",
        title: "II. Connaissance des substances",
        questions: [
            {
                key: "q5",
                number: 5,
                label: "As-tu déjà entendu parler des drogues et des substances psychoactives ?",
                type: "single",
                options: ["Oui", "Non", "Je ne sais pas"],
            },
            {
                key: "q6",
                number: 6,
                label: "Parmi les substances suivantes, lesquelles connais-tu ?",
                hint: "Plusieurs réponses possibles",
                type: "multi",
                options: [
                    "Cannabis",
                    "Cocaïne",
                    "Tramadol ou autres médicaments utilisés sans indication médicale",
                    "Cigarette / tabac",
                    "Chicha",
                    "Alcool",
                    "Autres",
                    "Aucune de celles-ci",
                ],
                otherOption: "Autres",
                otherPlaceholder: "Préciser d'autres substances…",
                exclusiveOptions: ["Aucune de celles-ci"],
            },
            {
                key: "q7",
                number: 7,
                label: "Selon toi, la consommation de substances psychoactives peut-elle avoir des conséquences sur la santé ou la scolarité ?",
                type: "single",
                options: ["Oui", "Non", "Je ne sais pas"],
            },
        ],
    },
    {
        id: "exposition",
        short: "III. Exposition",
        title: "III. Exposition et accessibilité",
        questions: [
            {
                key: "q8",
                number: 8,
                label: "As-tu déjà été témoin d'une situation où une personne consommait une substance pouvant être une drogue dans ton environnement scolaire ?",
                type: "single",
                options: ["Oui", "Non", "Je ne sais pas", "Je préfère ne pas répondre"],
            },
            {
                key: "q9",
                number: 9,
                label: "As-tu déjà vu un élève proposer une substance suspectée d'être une drogue à un autre élève ?",
                type: "single",
                options: ["Oui", "Non", "Je ne sais pas", "Je préfère ne pas répondre"],
            },
            {
                key: "q10",
                number: 10,
                label: "As-tu déjà été sollicité(e) pour essayer une substance psychoactive ?",
                type: "single",
                options: ["Oui", "Non", "Je préfère ne pas répondre"],
            },
            {
                key: "q11",
                number: 11,
                label: "Selon toi, ces substances sont-elles facilement accessibles aux élèves dans ton environnement ?",
                type: "single",
                options: ["Très facilement", "Assez facilement", "Difficilement", "Pas du tout", "Je ne sais pas"],
            },
        ],
    },
    {
        id: "comportements",
        short: "IV. Comportements",
        title: "IV. Comportements personnels déclarés",
        questions: [
            {
                key: "q12",
                number: 12,
                label: "As-tu déjà consommé une substance psychoactive, même une seule fois ? (Ne compte pas un médicament pris conformément à une prescription médicale.)",
                type: "single",
                options: ["Oui", "Non", "Je préfère ne pas répondre"],
            },
            {
                key: "q13",
                number: 13,
                label: "Si tu as répondu « oui », quelle(s) substance(s) ?",
                hint: "Plusieurs réponses possibles",
                type: "multi",
                options: [
                    "Cannabis",
                    "Alcool",
                    "Tabac / cigarette",
                    "Chicha",
                    "Médicament utilisé sans indication médicale ou autrement que prescrit",
                    "Autre",
                    "Je préfère ne pas répondre",
                    "Non concerné(e)",
                ],
                otherOption: "Autre",
                otherPlaceholder: "Préciser la substance…",
                exclusiveOptions: ["Je préfère ne pas répondre", "Non concerné(e)"],
            },
            {
                key: "q14",
                number: 14,
                label: "Quel âge avais-tu lors de la première expérimentation ?",
                type: "single",
                options: [
                    "Moins de 12 ans",
                    "12 à 14 ans",
                    "15 à 17 ans",
                    "18 ans ou plus",
                    "Je ne sais plus / Je préfère ne pas répondre",
                    "Non concerné(e)",
                ],
            },
            {
                key: "q15",
                number: 15,
                label: "Au cours des 30 derniers jours, combien de fois as-tu consommé une substance psychoactive ?",
                type: "single",
                options: [
                    "Aucune fois",
                    "Une fois",
                    "2 à 3 fois",
                    "Environ une fois par semaine",
                    "Plusieurs fois par semaine",
                    "Tous les jours ou presque",
                    "Je préfère ne pas répondre",
                ],
            },
            {
                key: "q16",
                number: 16,
                label: "T'est-il arrivé de ressentir le besoin de consommer pour te détendre, gérer un problème ou te sentir mieux ?",
                type: "single",
                options: ["Oui", "Non", "Je préfère ne pas répondre"],
            },
        ],
    },
    {
        id: "environnement",
        short: "V. Environnement",
        title: "V. Environnement social et scolaire",
        questions: [
            {
                key: "q17",
                number: 17,
                label: "Selon toi, qu'est-ce qui peut pousser un élève à consommer ?",
                hint: "Plusieurs réponses possibles",
                type: "multi",
                options: [
                    "Influence des amis",
                    "Curiosité",
                    "Difficultés familiales",
                    "Stress ou difficultés scolaires",
                    "Recherche de plaisir",
                    "Pression sociale",
                    "Autres",
                    "Je ne sais pas",
                ],
                otherOption: "Autres",
                otherPlaceholder: "Préciser d'autres raisons…",
                exclusiveOptions: ["Je ne sais pas"],
            },
            {
                key: "q18",
                number: 18,
                label: "Parmi tes amis proches, connais-tu quelqu'un qui consomme une substance psychoactive ?",
                type: "single",
                options: ["Oui", "Non", "Je ne sais pas", "Je préfère ne pas répondre"],
            },
            {
                key: "q19",
                number: 19,
                label: "As-tu déjà manqué les cours ou abandonné une activité à cause de ta propre consommation ?",
                type: "single",
                options: ["Oui", "Non", "Je préfère ne pas répondre", "Non concerné(e)"],
            },
            {
                key: "q20",
                number: 20,
                label: "As-tu observé dans ton établissement certains changements chez des élèves ? (Observations générales, pas une preuve de consommation.)",
                hint: "Plusieurs réponses possibles",
                type: "multi",
                options: [
                    "Absences répétées",
                    "Baisse des résultats",
                    "Changements de comportement",
                    "Conflits ou violences",
                    "Isolement inhabituel",
                    "Aucun de ces éléments",
                    "Je ne sais pas",
                ],
                exclusiveOptions: ["Aucun de ces éléments", "Je ne sais pas"],
            },
        ],
    },
    {
        id: "prevention",
        short: "VI. Prévention",
        title: "VI. Prévention et accompagnement",
        questions: [
            {
                key: "q21",
                number: 21,
                label: "As-tu déjà participé à une sensibilisation sur les dangers des drogues ou des substances psychoactives ?",
                type: "single",
                options: ["Oui", "Non", "Je ne me souviens pas"],
            },
            {
                key: "q22",
                number: 22,
                label: "Sais-tu vers qui te tourner si toi-même ou un camarade avez besoin d'aide ?",
                hint: "Plusieurs réponses possibles",
                type: "multi",
                options: [
                    "Parent / tuteur",
                    "Éducateur / conseiller",
                    "Enseignant",
                    "Personnel de santé",
                    "Psychologue / professionnel spécialisé",
                    "Je ne sais pas",
                    "Autre",
                ],
                otherOption: "Autre",
                otherPlaceholder: "Préciser la personne ressource…",
                exclusiveOptions: ["Je ne sais pas"],
            },
            {
                key: "q23",
                number: 23,
                label: "Participerais-tu à une séance de sensibilisation ou d'échange confidentiel ?",
                type: "single",
                options: ["Oui", "Non", "Peut-être"],
            },
            {
                key: "q24",
                number: 24,
                label: "Quelles actions l'établissement devrait-il mettre en place pour prévenir la consommation ?",
                hint: "Réponse libre (optionnelle)",
                type: "text",
                placeholder: "Écris librement tes propositions d'actions de prévention…",
            },
        ],
    },
];

export const ALL_QUESTIONS = ENQUETE_SECTIONS.flatMap((s) => s.questions);

export function trancheAgeFromNumber(age) {
    const n = Number(age);
    if (!Number.isFinite(n)) return "";
    if (n < 12) return "Moins de 12 ans";
    if (n <= 14) return "12 à 14 ans";
    if (n <= 17) return "15 à 17 ans";
    return "18 ans et plus";
}

export function sexeLabelFromInscription(sexe) {
    if (sexe === "homme") return "Masculin";
    if (sexe === "femme") return "Féminin";
    return "";
}
