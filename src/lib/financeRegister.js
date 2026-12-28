import { getFinanceCollectedAmount } from "./finance.js";

const REFERENCE = 5000;
export const FINANCE_HEADERS = ["Date de paiement", "Nom", "Prénom(s)", "N° matricule", "Genre", "Montant de référence", "Montant réellement payé", "Reste à payer", "Type de paiement", "Statut", "Lieu d’habitation", "N° du parent", "Observation / Motif / Mode", "VERIFICATION", "CODE"];
const MODES = { especes: "Espèces", mobile_money: "Mobile Money", virement: "Virement" };

// Requêtes fraîches à chaque clic, sans réutiliser le cache ni les filtres de l'écran.
async function fetchPages(client, table, columns) {
  const all = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await client.from(table).select(columns).order("id").range(offset, offset + 999);
    if (error) throw error;
    all.push(...data);
    if (data.length < 1000) return all;
  }
}
export async function loadFinanceRegister(client) {
  const [inscriptions, payments] = await Promise.all([
    fetchPages(client, "inscriptions", "id,nom,prenom,reference_id,sexe,montant_valide,montant_non_du,statut,statut_paiement,statut_workflow,lieu_habitation,numero_parent,verification_finance,code_finance"),
    fetchPages(client, "paiements", "id,inscription_id,statut,montant,date_reception,date_paiement,created_at,mode_paiement,motif_refus"),
  ]);
  return buildFinanceRows(inscriptions, payments);
}

function isInscriptionRejetee(inscription) {
  return (
    inscription?.statut === "rejete" ||
    inscription?.statut_workflow === "finance_rejected" ||
    inscription?.statut_paiement === "refuse"
  );
}

export function buildFinanceRows(inscriptions, payments) {
  const byInscription = new Map();
  for (const payment of payments) {
    // Exclure strictement les paiements refusés / en attente : seuls les paiements validés comptent.
    if (payment.statut !== "validé") continue;
    const group = byInscription.get(payment.inscription_id) || [];
    group.push(payment);
    byInscription.set(payment.inscription_id, group);
  }
  // Exclure les dossiers dont le paiement ou l'inscription a été rejeté(e).
  return inscriptions
    .filter(i => !isInscriptionRejetee(i))
    .map(i => {
      const paid = Number(getFinanceCollectedAmount(i)) || 0;
      const nonDu = Number(i.montant_non_du) || 0;
      const accepted = byInscription.get(i.id) || [];
      const dates = accepted.map(p => p.date_paiement || p.created_at || p.date_reception).filter(Boolean).sort();
      const modes = [...new Set(accepted.map(p => MODES[p.mode_paiement] || p.mode_paiement).filter(Boolean))];
      const reste = Math.max(0, REFERENCE - paid - nonDu);
      const statutLabel = paid >= REFERENCE || (reste === 0 && nonDu > 0) ? "Soldé" : "Non soldé";
      const observation = nonDu > 0 ? `Non dû : ${nonDu} FCFA` : "";
      return [
        dates.length ? new Date(dates.at(-1)).toLocaleDateString("fr-FR", { timeZone: "Africa/Abidjan" }) : "",
        i.nom || "",
        i.prenom || "",
        i.reference_id || "",
        i.sexe === "homme" ? "Homme" : i.sexe === "femme" ? "Femme" : "",
        REFERENCE,
        paid,
        reste,
        modes.join(", "),
        statutLabel,
        i.lieu_habitation || "",
        i.numero_parent || "",
        observation,
        i.verification_finance ? "OK" : "",
        i.code_finance || "",
      ];
    });
}
export async function createFinanceWorkbook(rows) {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Séminaristes", { views: [{ state: "frozen", ySplit: 3 }] });
  sheet.mergeCells(1, 1, 1, FINANCE_HEADERS.length);
  const title = sheet.getCell("A1");
  title.value = "REGISTRE DES SÉMINARISTES — RÉFÉRENCE 5 000 FCFA";
  title.font = { bold: true, size: 13 }; title.alignment = { vertical: "middle", horizontal: "center" }; title.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFA9D18E" } };
  sheet.getRow(1).height = 28;
  const header = sheet.getRow(3); header.values = FINANCE_HEADERS; header.height = 35;
  header.eachCell(cell => { cell.font = { bold: true }; cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2F0D9" } }; cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true }; cell.border = { bottom: { style: "thin" } }; });
  sheet.columns.forEach((column, index) => { column.width = [19,22,24,19,14,19,22,18,22,16,24,19,28,16,16][index]; });
  for (const values of rows) { const row = sheet.addRow(values); row.height = 22; row.eachCell({ includeEmpty: true }, (cell, col) => { cell.alignment = { vertical: "middle" }; if ([6, 8, 10].includes(col)) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2F0D9" } }; }); }
  if (rows.length > 0) {
    const lastDataRow = rows.length + 3;
    const totalRow = sheet.addRow([
      "TOTAL", "", "", `${rows.length} dossier(s)`, "",
      { formula: `SUM(F4:F${lastDataRow})` },
      { formula: `SUM(G4:G${lastDataRow})` },
      { formula: `SUM(H4:H${lastDataRow})` },
      "", "", "", "", "Paiements refusés exclus", "", "",
    ]);
    totalRow.height = 24;
    totalRow.eachCell({ includeEmpty: true }, (cell, col) => {
      cell.font = { bold: true };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFA9D18E" } };
      cell.alignment = { vertical: "middle", horizontal: [6, 7, 8].includes(col) ? "right" : "left" };
      cell.border = { top: { style: "thin" }, bottom: { style: "thin" } };
    });
  }
  sheet.autoFilter = { from: "A3", to: `O${Math.max(3, rows.length + 3)}` };
  [6, 7, 8].forEach(n => { sheet.getColumn(n).numFmt = '#,##0'; });
  return workbook.xlsx.writeBuffer();
}

