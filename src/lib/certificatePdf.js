export const CERTIFICATE_BATCH_SIZE = 20;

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

async function loadTemplateAsJpeg(src) {
    if (templateCache.has(src)) return templateCache.get(src);

    const img = await new Promise((resolve, reject) => {
        const image = new Image();
        image.crossOrigin = "anonymous";
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error("Impossible de charger le modèle de certificat."));
        image.src = src;
    });

    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth || 2000;
    canvas.height = img.naturalHeight || 1414;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
    templateCache.set(src, dataUrl);
    return dataUrl;
}

/**
 * Génère un PDF A4 paysage contenant 1 certificat par page (individuel ou lot de 20).
 * L'image de fond est embarquée une seule fois via un alias jsPDF pour garder un PDF léger et rapide.
 */
export async function generateCertificatesPdf({ people, type, fileName }) {
    if (!people || people.length === 0) return;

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
