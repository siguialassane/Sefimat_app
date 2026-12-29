export const CERTIFICATE_BATCH_SIZE = 20;

export const SOUVENIR_BODY_PARAGRAPHS = [
    "N'abandonne jamais, même quand c'est difficile ! Chaque effort que tu fais aujourd'hui prépare ta réussite de demain. Apprendre, ce n'est pas être parfait tout de suite, c'est tomber, se relever et continuer avec plus de courage.",
    "Les autres peuvent douter de toi, mais toi, ne doute jamais de toi. Tu as en toi la force, l'intelligence et la patience pour aller loin. Chaque page que tu lis, chaque exercice que tu fais, chaque jour où tu persévères te rapproche de ton objectif.",
    "Continue de croire en tes rêves, travaille avec le cœur et reste discipliné.",
];

export const SOUVENIR_CLOSING_TEXT =
    "Tu es né pour réussir, ne l'oublie jamais !";

const templateCache = new Map();

export function formatCertificateName(person) {
    if (!person) return "";
    return `${person.nom || ""} ${person.prenom || ""}`.trim().toLocaleUpperCase("fr");
}

function sanitizePdfText(text) {
    return String(text || "")
        .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
        .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
        .replace(/[\u2013\u2014]/g, "-")
        .replace(/\u00A0/g, " ");
}

function loadRawImage(src) {
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.crossOrigin = "anonymous";
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error(`Impossible de charger l'image : ${src}`));
        image.src = src;
    });
}

async function loadTemplateAsJpeg(src, { opacity = 1 } = {}) {
    const cacheKey = `${src}::${opacity}`;
    if (templateCache.has(cacheKey)) return templateCache.get(cacheKey);

    const img = await loadRawImage(src);

    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth || 2000;
    canvas.height = img.naturalHeight || 1414;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = opacity;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = 1;

    const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
    templateCache.set(cacheKey, dataUrl);
    return dataUrl;
}

function prepareSouvenirPhoto(image, maxW, maxH) {
    const natW = image.naturalWidth || 1;
    const natH = image.naturalHeight || 1;
    const scale = Math.min(maxW / natW, maxH / natH);
    const displayW = natW * scale;
    const displayH = natH * scale;

    const canvas = document.createElement("canvas");
    // Résolution d'impression propre (~12 px/mm)
    canvas.width = Math.max(1, Math.round(displayW * 10));
    canvas.height = Math.max(1, Math.round(displayH * 10));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

    return {
        dataUrl: canvas.toDataURL("image/jpeg", 0.92),
        displayW,
        displayH,
    };
}

/**
 * Génère un PDF A4 paysage contenant 1 carte souvenir (photo + mot d'encouragement) par page.
 * Utilise l'en-tête officiel SEFIMAP / AEEMCI Port-Bouët et le filigrane 50enaire.
 */
async function generateSouvenirCardsPdf({ people, fileName }) {
    const [headerDataUrl, watermarkDataUrl, { jsPDF }] = await Promise.all([
        loadTemplateAsJpeg("/images/entete-sefimap.png"),
        loadTemplateAsJpeg("/images/filigrane-50enaire.png", { opacity: 0.14 }),
        import("jspdf"),
    ]);

    const pdf = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
        compress: true,
    });

    const pageW = 297;
    const pageH = 210;

    // Cadre photo (gauche) : ratio 106 × 138 (~0.77, parfait pour les portraits 3:4)
    const photoSlot = { centerX: 67, centerY: 124, maxW: 106, maxH: 138 };
    // Zone texte (droite)
    const rightX = 132;
    const rightW = 150;
    const rightCenterX = rightX + rightW / 2;

    const bodyParagraphs = SOUVENIR_BODY_PARAGRAPHS.map((p) => sanitizePdfText(p));
    const closingText = sanitizePdfText(SOUVENIR_CLOSING_TEXT);

    for (let index = 0; index < people.length; index += 1) {
        const person = people[index];
        if (index > 0) {
            pdf.addPage("a4", "landscape");
        }

        // Fond blanc
        pdf.setFillColor(255, 255, 255);
        pdf.rect(0, 0, pageW, pageH, "F");

        // Double cadre orange (fidèle au modèle)
        pdf.setDrawColor(217, 119, 6);
        pdf.setLineWidth(1.1);
        pdf.rect(5.5, 5.5, pageW - 11, pageH - 11, "S");
        pdf.setDrawColor(234, 158, 74);
        pdf.setLineWidth(0.25);
        pdf.rect(7.3, 7.3, pageW - 14.6, pageH - 14.6, "S");

        // En-tête officiel SEFIMAP (1470 × 180)
        pdf.addImage(headerDataUrl, "JPEG", 11, 10, 275, 33.7, "souvenir-header", "FAST");

        // Fine ligne de séparation verte sous l'en-tête
        pdf.setDrawColor(22, 101, 52);
        pdf.setLineWidth(0.35);
        pdf.line(92, 46.5, 205, 46.5);
        pdf.setFillColor(22, 101, 52);
        pdf.circle(148.5, 46.5, 0.9, "F");

        // Filigrane 50enaire très léger derrière le texte à droite
        pdf.addImage(watermarkDataUrl, "JPEG", 147, 94, 120, 60, "souvenir-watermark", "FAST");

        // Photo à gauche (entière, proportionnelle, jamais coupée)
        let photoDrawn = false;
        if (person.photo_url) {
            try {
                const img = await loadRawImage(person.photo_url);
                const { dataUrl, displayW, displayH } = prepareSouvenirPhoto(img, photoSlot.maxW, photoSlot.maxH);
                const px = photoSlot.centerX - displayW / 2;
                const py = photoSlot.centerY - displayH / 2;
                pdf.addImage(dataUrl, "JPEG", px, py, displayW, displayH, undefined, "FAST");
                pdf.setDrawColor(203, 213, 225);
                pdf.setLineWidth(0.35);
                pdf.rect(px, py, displayW, displayH, "S");
                photoDrawn = true;
            } catch {
                photoDrawn = false;
            }
        }
        if (!photoDrawn) {
            const px = photoSlot.centerX - photoSlot.maxW / 2;
            const py = photoSlot.centerY - photoSlot.maxH / 2;
            pdf.setFillColor(241, 245, 249);
            pdf.setDrawColor(203, 213, 225);
            pdf.setLineWidth(0.35);
            pdf.rect(px, py, photoSlot.maxW, photoSlot.maxH, "FD");
            const initials = `${(person.nom || "?")[0] || ""}${(person.prenom || "")[0] || ""}`.toUpperCase();
            pdf.setFont("helvetica", "bold");
            pdf.setTextColor(100, 116, 139);
            pdf.setFontSize(34);
            pdf.text(initials, photoSlot.centerX, photoSlot.centerY, { align: "center", baseline: "middle" });
        }

        // Nom & Prénom en gras majuscules (en haut à droite)
        const label = sanitizePdfText(formatCertificateName(person));
        if (label) {
            pdf.setFont("helvetica", "bold");
            pdf.setTextColor(0, 0, 0);
            let nameSize = 27;
            pdf.setFontSize(nameSize);
            const maxNameWidth = rightW - 2;
            let lines = pdf.splitTextToSize(label, maxNameWidth);
            while (lines.length > 2 && nameSize > 14) {
                nameSize -= 1;
                pdf.setFontSize(nameSize);
                lines = pdf.splitTextToSize(label, maxNameWidth);
            }
            if (lines.length === 1) {
                while (pdf.getTextWidth(label) > maxNameWidth && nameSize > 14) {
                    nameSize -= 1;
                    pdf.setFontSize(nameSize);
                }
                pdf.text(label, rightCenterX, 68, { align: "center", baseline: "middle" });
            } else {
                const startY = 64;
                lines.slice(0, 2).forEach((line, idx) => {
                    pdf.text(line, rightCenterX, startY + idx * (nameSize * 0.42), {
                        align: "center",
                        baseline: "middle",
                    });
                });
            }
        }

        // Paragraphes d'encouragement
        pdf.setFont("helvetica", "normal");
        pdf.setTextColor(30, 41, 59);
        pdf.setFontSize(11.5);
        let cursorY = 89;
        const lineHeight = 5.8;
        const paragraphGap = 3.5;
        bodyParagraphs.forEach((paragraph, pIdx) => {
            const bodyLines = pdf.splitTextToSize(paragraph, rightW - 6);
            for (const line of bodyLines) {
                pdf.text(line, rightX + 3, cursorY);
                cursorY += lineHeight;
            }
            if (pIdx < bodyParagraphs.length - 1) {
                cursorY += paragraphGap;
            }
        });

        // Phrase de conclusion en gras centrée
        pdf.setFont("helvetica", "bold");
        pdf.setTextColor(0, 0, 0);
        pdf.setFontSize(12.5);
        const closingY = Math.min(Math.max(cursorY + 8, 174), 186);
        pdf.text(closingText, rightCenterX, closingY, { align: "center" });

        // Laisser le navigateur respirer sur les gros lots
        if ((index + 1) % 3 === 0) {
            await new Promise((resolve) => setTimeout(resolve, 0));
        }
    }

    pdf.save(fileName);
}

/**
 * Génère un PDF A4 paysage contenant 1 certificat (ou carte souvenir) par page.
 * L'image de fond est embarquée une seule fois via un alias jsPDF pour garder un PDF léger et rapide.
 */
export async function generateCertificatesPdf({ people, type, fileName }) {
    if (!people || people.length === 0) return;

    if (type === "souvenir") {
        await generateSouvenirCardsPdf({ people, fileName });
        return;
    }

    const templateSrc = type === "membre"
        ? "/images/certificat-membre.png"
        : "/images/certificat-participant.png";

    const [bgDataUrl, { jsPDF }] = await Promise.all([
        loadTemplateAsJpeg(templateSrc),
        import("jspdf"),
    ]);

    const pdf = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
        compress: true,
    });

    const pageW = 297;
    const pageH = 210;
    const maxTextWidth = pageW * 0.76;
    const centerX = pageW / 2;
    const centerY = pageH * 0.49;
    const bgAlias = `cert-bg-${type}`;

    people.forEach((person, index) => {
        if (index > 0) {
            pdf.addPage("a4", "landscape");
        }

        pdf.addImage(bgDataUrl, "JPEG", 0, 0, pageW, pageH, bgAlias, "FAST");

        if (type === "membre") {
            pdf.setFillColor(255, 255, 255);
            pdf.rect(pageW * 0.12, pageH * 0.45, pageW * 0.76, pageH * 0.088, "F");
        }

        const label = sanitizePdfText(formatCertificateName(person));
        if (label) {
            const cqw = Math.max(0.25, Math.min(5.7, 105 / Math.max(label.length, 1)));
            let fontSizePt = (cqw / 100) * pageW * 2.83465;

            pdf.setFont("helvetica", "bold");
            pdf.setTextColor(0, 0, 0);
            pdf.setFontSize(fontSizePt);

            const measured = pdf.getTextWidth(label);
            if (measured > maxTextWidth && measured > 0) {
                fontSizePt = fontSizePt * (maxTextWidth / measured);
                pdf.setFontSize(fontSizePt);
            }

            pdf.text(label, centerX, centerY, { align: "center", baseline: "middle" });
        }
    });

    pdf.save(fileName);
}
