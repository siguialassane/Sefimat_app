// Coordonnées du modèle fourni, rapportées à son aperçu de 1005 × 1300 pixels.
const WIDTH = 1005;
const HEIGHT = 1300;
const BG_ALIAS = "bulletin-modele-bg";

let cachedBackgroundDataUrl = null;

async function loadImage(url) {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.src = url;
    await image.decode();
    return image;
}

async function getBackgroundDataUrl() {
    if (cachedBackgroundDataUrl) return cachedBackgroundDataUrl;
    const background = await loadImage("/images/bulletin-modele.png");
    const backgroundCanvas = document.createElement("canvas");
    backgroundCanvas.width = background.naturalWidth;
    backgroundCanvas.height = background.naturalHeight;
    backgroundCanvas.getContext("2d").drawImage(background, 0, 0);
    cachedBackgroundDataUrl = backgroundCanvas.toDataURL("image/jpeg", 0.92);
    return cachedBackgroundDataUrl;
}

// Zone disponible pour la photo (en coordonnées 1005 × 1300) :
// Efface l'ancien cadre paysage (702.8, 290.9)..(916.3, 420.9) et centre
// la photo dans son ratio réel (portrait 3:4, carré 1:1 ou paysage) entre
// la bannière (y=257) et le tableau (y=456), sans jamais couper le visage.
const PHOTO_PLACEHOLDER = { x: 698, y: 286, w: 222, h: 138 };
const PHOTO_SLOT = { centerX: 809.5, centerY: 356, maxW: 196, maxH: 164 };

function preparePhoto(image, maxW, maxH) {
    const natW = image.naturalWidth || 1;
    const natH = image.naturalHeight || 1;
    const scale = Math.min(maxW / natW, maxH / natH);
    const displayW = natW * scale;
    const displayH = natH * scale;

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(displayW * 2.5));
    canvas.height = Math.max(1, Math.round(displayH * 2.5));
    const context = canvas.getContext("2d");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return {
        dataUrl: canvas.toDataURL("image/jpeg", 0.92),
        displayW,
        displayH,
    };
}

async function drawBulletinPage(pdf, backgroundDataUrl, note, rank, appreciation) {
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const sx = pageWidth / WIDTH;
    const sy = pageHeight / HEIGHT;

    // L'alias partagé permet à jsPDF d'intégrer l'image de fond une seule fois dans le PDF multi-pages.
    pdf.addImage(backgroundDataUrl, "JPEG", 0, 0, pageWidth, pageHeight, BG_ALIAS, "FAST");

    const cover = (x, y, width, height, color = [255, 255, 255]) => {
        pdf.setFillColor(...color);
        pdf.rect(x * sx, y * sy, width * sx, height * sy, "F");
    };
    const text = (value, x, y, size, maxWidth, options = {}) => {
        pdf.setFont("helvetica", options.bold ? "bold" : "normal");
        pdf.setTextColor(...(options.color || [0, 0, 0]));
        let fontSize = size * sx;
        pdf.setFontSize(fontSize);
        const valueText = String(value ?? "—");
        while (fontSize > 4 && pdf.getTextWidth(valueText) > maxWidth * sx) {
            fontSize -= 0.5;
            pdf.setFontSize(fontSize);
        }
        pdf.text(valueText, x * sx, y * sy, { align: options.align || "left" });
    };

    const inscription = note.inscription || {};
    const rawClasse = note.classe?.nom?.trim();
    const niveau = rawClasse
        ? rawClasse.replace(/-/g, " ").toLocaleUpperCase("fr")
        : ({ niveau_1: "NIVEAU 1", niveau_2: "NIVEAU 2", niveau_superieur: "NIVEAU SUPÉRIEUR" }[note.classe?.niveau] || "—");
    const identity = [
        [205, 298, 445, 20, inscription.reference_id || "—", 205, 314],
        [254, 328, 395, 20, ((inscription.nom || "") + " " + (inscription.prenom || "")).trim() || "—", 254, 344],
        [300, 358, 350, 20, niveau, 300, 374],
        [265, 388, 390, 24, inscription.numero_parent || "—", 265, 404],
    ];
    identity.forEach(([x, y, w, h, value, tx, ty]) => {
        cover(x, y, w, h);
        text(value, tx, ty, 16, w - 5, { bold: true });
    });

    let photoError = false;
    if (inscription.photo_url) {
        try {
            const photo = await loadImage(inscription.photo_url);
            const { dataUrl, displayW, displayH } = preparePhoto(photo, PHOTO_SLOT.maxW, PHOTO_SLOT.maxH);
            // Effacer l'ancien cadre gris paysage du modèle
            cover(PHOTO_PLACEHOLDER.x, PHOTO_PLACEHOLDER.y, PHOTO_PLACEHOLDER.w, PHOTO_PLACEHOLDER.h);
            const px = (PHOTO_SLOT.centerX - displayW / 2) * sx;
            const py = (PHOTO_SLOT.centerY - displayH / 2) * sy;
            const pw = displayW * sx;
            const ph = displayH * sy;
            pdf.addImage(dataUrl, "JPEG", px, py, pw, ph, undefined, "FAST");
            // Fin cadre gris discret autour de la photo
            pdf.setDrawColor(203, 213, 225);
            pdf.setLineWidth(0.75);
            pdf.rect(px, py, pw, ph, "S");
        } catch {
            photoError = true;
        }
    }

    const values = [note.note_entree, note.note_cahiers, note.note_conduite, note.note_sortie];
    const score = (value) => value === null || value === undefined || value === "" ? "—" : String(Number(value));
    const total = values.every((value) => value !== null && value !== undefined && value !== "")
        ? values.reduce((sum, value) => sum + Number(value), 0) : null;
    const mean = note.moyenne == null ? "—" : Number(note.moyenne).toFixed(2);
    const rows = [
        { y: 520, baseline: 541, color: [244, 246, 244], value: score(values[0]) },
        { y: 580, baseline: 600, color: [255, 255, 255], value: score(values[1]) },
        { y: 639, baseline: 660, color: [244, 246, 244], value: score(values[2]) },
        { y: 698, baseline: 719, color: [255, 255, 255], value: score(values[3]) },
        { y: 756, baseline: 777, color: [232, 245, 233], value: score(total) },
    ];
    rows.forEach((row, index) => {
        cover(372, row.y, 55, 25, row.color);
        text(row.value, 394, row.baseline, 16, 50, { align: "center", bold: index === 4, color: index === 4 ? [28, 101, 46] : [0, 0, 0] });
    });
    cover(723, 580, 200, 25);
    text("Moyenne : " + mean + " / 20", 726, 600, 15, 195);
    cover(723, 639, 200, 25, [244, 246, 244]);
    text("Rang : " + (rank || "—"), 726, 660, 15, 195);
    cover(723, 756, 200, 25, [232, 245, 233]);
    text("Mention : " + (appreciation || "—"), 726, 777, 15, 195, { bold: true, color: [28, 101, 46] });

    return { photoError };
}

export async function createBulletinPdf(note, rank, appreciation) {
    const { default: jsPDF } = await import("jspdf");
    const pdf = new jsPDF({ orientation: "portrait", unit: "pt", format: "letter", compress: true });
    const backgroundDataUrl = await getBackgroundDataUrl();
    const { photoError } = await drawBulletinPage(pdf, backgroundDataUrl, note, rank, appreciation);
    return { pdf, photoError };
}

export async function createBulletinsBatchPdf(items, onProgress) {
    const { default: jsPDF } = await import("jspdf");
    const pdf = new jsPDF({ orientation: "portrait", unit: "pt", format: "letter", compress: true });
    const backgroundDataUrl = await getBackgroundDataUrl();

    let photoErrors = 0;
    for (let i = 0; i < items.length; i += 1) {
        if (i > 0) pdf.addPage();
        const { note, rank, appreciation } = items[i];
        const { photoError } = await drawBulletinPage(pdf, backgroundDataUrl, note, rank, appreciation);
        if (photoError) photoErrors += 1;
        onProgress?.(i + 1, items.length);
        // Laisser le navigateur respirer toutes les 3 pages pour mettre à jour la progression
        if ((i + 1) % 3 === 0) {
            await new Promise((resolve) => setTimeout(resolve, 0));
        }
    }

    return { pdf, pageCount: items.length, photoErrors };
}
