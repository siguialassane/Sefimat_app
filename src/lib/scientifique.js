// Règle pépinière : un dossier marqué est_pepiniere OU affecté à un dortoir
// Pépinière garde son badge mais est exclu de TOUTE la cellule scientifique :
// test d'entrée, notes, classes, bulletins, statistiques.
// Source unique : toutes les pages scientifiques utilisent ces helpers.

function isDortoirPepiniere(nom) {
    return /p[eé]pini[eè]re/i.test(String(nom || ""));
}

export function isExcluScientifique(inscription) {
    if (!inscription) return false;
    if (inscription.est_pepiniere === true) return true;
    if (isDortoirPepiniere(inscription.dortoir?.nom)) return true;
    return false;
}

// Filtre une liste de notes_examens (jointure inscription incluse).
export function sansPepiniereNotes(notes) {
    return (notes || []).filter(n => !isExcluScientifique(n?.inscription));
}
