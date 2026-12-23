import { COMMISSIONS } from "./commissions.js";

export async function fetchAllMembers(client, columns = "id,nom,prenom,telephone,email,commission", table = "membres_organisation") {
    const members = [];
    for (let offset = 0; ; offset += 1000) {
        const { data, error } = await client.from(table)
            .select(columns)
            .order("id", { ascending: true }).range(offset, offset + 999);
        if (error) throw error;
        members.push(...data);
        if (data.length < 1000) return members;
    }
}

// Seul un nom complet identique signale un doublon potentiel : un contact peut être partagé.
export function findPossibleDuplicates(members) {
    const normalize = value => (value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/\s+/g, " ");
    const groups = new Map();
    for (const member of members) {
        const nom = normalize(member.nom), prenom = normalize(member.prenom);
        if (!nom || !prenom) continue;
        const key = JSON.stringify([nom, prenom]);
        const group = groups.get(key) || [];
        group.push(member.id); groups.set(key, group);
    }
    const result = new Set();
    for (const ids of groups.values()) if (ids.length > 1) ids.forEach(id => result.add(id));
    return result;
}

export function getCommissionStats(members) {
    const counts = new Map();
    for (const member of members) {
        const name = member.commission || "Non renseignée";
        counts.set(name, (counts.get(name) || 0) + 1);
    }
    return [
        ...COMMISSIONS.map(({ nom }) => ({ nom, count: counts.get(nom) || 0 })),
        ...[...counts].filter(([name]) => !COMMISSIONS.some(c => c.nom === name)).map(([nom, count]) => ({ nom, count })),
    ];
}

export async function makeMembersPdf(members) {
    const { jsPDF } = await import("jspdf");
    const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    const width = pdf.internal.pageSize.getWidth(), height = pdf.internal.pageSize.getHeight();
    const left = 12, right = width - 12;
    let y = 15;
    const header = (title, subtitle) => {
        pdf.setTextColor(20, 75, 50); pdf.setFont("helvetica", "bold"); pdf.setFontSize(16);
        pdf.text(title, left, 15); pdf.setFontSize(9); pdf.setFont("helvetica", "normal"); pdf.setTextColor(70);
        pdf.text(subtitle, left, 21); pdf.setDrawColor(190, 210, 198); pdf.line(left, 25, right, 25); y = 32;
    };
    const ensure = (space, title, subtitle, tableHeader) => {
        if (y + space <= height - 15) return;
        pdf.addPage(); header(title, subtitle); if (tableHeader) tableHeader();
    };
    const date = new Date().toLocaleDateString("fr-FR", { timeZone: "Africa/Abidjan" });
    header("Membres inscrits — récapitulatif", `${members.length} membre(s) au total · Édité le ${date}`);
    pdf.setFillColor(225, 241, 230); pdf.rect(left, y - 5, right - left, 9, "F");
    pdf.setFont("helvetica", "bold"); pdf.setFontSize(10); pdf.text("Commission", left + 3, y + 1); pdf.text("Membres", right - 4, y + 1, { align: "right" }); y += 10;
    for (const stat of getCommissionStats(members)) {
        ensure(8, "Membres inscrits — récapitulatif", "Répartition par commission");
        pdf.setFont("helvetica", "normal"); pdf.setFontSize(9); pdf.setTextColor(35); pdf.text(stat.nom, left + 3, y); pdf.text(String(stat.count), right - 4, y, { align: "right" });
        pdf.setDrawColor(225); pdf.line(left, y + 2, right, y + 2); y += 8;
    }
    pdf.addPage();
    const subtitle = `${members.length} membre(s) au total · [Doublon possible] : nom et prénom identiques, à vérifier`;
    const columns = [{label:"N°", x:12, w:11}, {label:"Nom et prénom(s)", x:23, w:65}, {label:"Commission", x:88, w:92}, {label:"Téléphone", x:180, w:34}, {label:"Email", x:214, w:71}];
    const tableHeader = () => { pdf.setFillColor(225,241,230); pdf.rect(left,y-5,right-left,9,"F"); pdf.setFont("helvetica","bold"); pdf.setFontSize(9); pdf.setTextColor(25,70,45); for (const c of columns) pdf.text(c.label,c.x+2,y+1); y+=10; };
    header("Liste complète des membres", subtitle); tableHeader();
    const duplicates = findPossibleDuplicates(members);
    const sorted = [...members].sort((a,b) => `${a.nom || ""} ${a.prenom || ""}`.localeCompare(`${b.nom || ""} ${b.prenom || ""}`, "fr", { sensitivity: "base" }));
    for (const [index, member] of sorted.entries()) {
        pdf.setFont("helvetica", "normal"); pdf.setFontSize(8);
        const values = [String(index + 1), `${member.nom || ""} ${member.prenom || ""}${duplicates.has(member.id) ? " [Doublon possible]" : ""}`.trim(), member.commission || "Non renseignée", member.telephone || "", member.email || ""];
        const lines = values.map((value, i) => pdf.splitTextToSize(value, columns[i].w - 4));
        const rowHeight = Math.max(8, ...lines.map(line => line.length * 3.6 + 3));
        ensure(rowHeight, "Liste complète des membres", subtitle, tableHeader);
        pdf.setFont("helvetica", "normal"); pdf.setFontSize(8); pdf.setTextColor(30);
        lines.forEach((line, i) => pdf.text(line, columns[i].x + 2, y));
        pdf.setDrawColor(225); pdf.line(left, y + rowHeight - 4, right, y + rowHeight - 4); y += rowHeight;
    }
    for (let page = 1; page <= pdf.getNumberOfPages(); page++) { pdf.setPage(page); pdf.setFontSize(8); pdf.setTextColor(100); pdf.text(`SEFIMAP · ${page} / ${pdf.getNumberOfPages()}`, right, height - 7, { align: "right" }); }
    return pdf;
}
