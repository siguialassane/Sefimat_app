import { REQUIRED_PAYMENT_AMOUNT } from "./finance.js";

const fmt = (n) => `${Math.round(Number(n || 0)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ")} FCFA`;
const fmtNum = (n) => Math.round(Number(n || 0)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
const fmtPct = (part, total) => (total ? `${((Number(part) / Number(total)) * 100).toFixed(1).replace(".", ",")} %` : "0,0 %");

const STANDARD_AMOUNTS = [0, 1, 500, 1000, 2000, 2500, 3000, 3500, 4000, 5000];

export function computeFinanceStats({ inscriptions = [], paiements = [], chefsQuartier = [] }) {
  const safeInscr = Array.isArray(inscriptions) ? inscriptions : [];
  const safePaiem = Array.isArray(paiements) ? paiements : [];
  const safeChefs = Array.isArray(chefsQuartier) ? chefsQuartier : [];
  const chefById = new Map(safeChefs.map((c) => [c.id, c]));

  const g = {
    total_inscrits: safeInscr.length,
    valides: 0,
    en_attente: 0,
    pepinieres: 0,
    non_pepinieres: 0,
    via_presidents: 0,
    via_presentiel: 0,
    total_attendu: 0,
    total_declare: 0,
    total_non_du: 0,
    reste_du_net: 0,
    nb_0f: 0,
    nb_1f: 0,
    nb_soldes_5000: 0,
  };

  const originMap = {
    presidents: { origine: "Présidents de section", nb_inscrits: 0, valides: 0, en_attente: 0, pepinieres: 0, total_declare: 0, reste_du: 0 },
    presentiel: { origine: "Présentiel / Guichet", nb_inscrits: 0, valides: 0, en_attente: 0, pepinieres: 0, total_declare: 0, reste_du: 0 },
  };

  const amountMap = new Map();
  const presMap = new Map();
  const workflowMap = new Map();

  for (const i of safeInscr) {
    const req = Number(i.montant_requis) || REQUIRED_PAYMENT_AMOUNT;
    const paye = Number(i.montant_total_paye) || 0;
    const nonDu = Number(i.montant_non_du) || 0;
    const reste = Math.max(0, req - paye - nonDu);
    const isPres = Boolean(i.chef_quartier_id);
    const isValide = i.statut === "valide";
    const isAttente = i.statut === "en_attente";
    const isPep = i.est_pepiniere === true;

    if (isValide) g.valides += 1;
    if (isAttente) g.en_attente += 1;
    if (isPep) g.pepinieres += 1;
    else g.non_pepinieres += 1;
    if (isPres) g.via_presidents += 1;
    else g.via_presentiel += 1;
    g.total_attendu += req;
    g.total_declare += paye;
    g.total_non_du += nonDu;
    g.reste_du_net += reste;
    if (paye === 0) g.nb_0f += 1;
    if (paye === 1) g.nb_1f += 1;
    if (paye >= REQUIRED_PAYMENT_AMOUNT) g.nb_soldes_5000 += 1;

    const oBucket = isPres ? originMap.presidents : originMap.presentiel;
    oBucket.nb_inscrits += 1;
    if (isValide) oBucket.valides += 1;
    if (isAttente) oBucket.en_attente += 1;
    if (isPep) oBucket.pepinieres += 1;
    oBucket.total_declare += paye;
    oBucket.reste_du += reste;

    const amt = amountMap.get(paye) || { montant: paye, nb_personnes: 0, nb_presidents: 0, nb_presentiel: 0, cumul_fcfa: 0 };
    amt.nb_personnes += 1;
    if (isPres) amt.nb_presidents += 1;
    else amt.nb_presentiel += 1;
    amt.cumul_fcfa += paye;
    amountMap.set(paye, amt);

    const chef = isPres ? (i.chef_quartier || chefById.get(i.chef_quartier_id)) : null;
    const presKey = isPres ? String(i.chef_quartier_id) : "__presentiel__";
    const pRow = presMap.get(presKey) || {
      origine: isPres ? (chef?.nom_complet || "Président inconnu") : "Présentiel / Guichet",
      zone: isPres ? (chef?.zone || "—") : "—",
      is_presentiel: !isPres,
      nb_inscrits: 0,
      valides: 0,
      en_attente: 0,
      pepinieres: 0,
      nb_1f: 0,
      nb_5000f: 0,
      total_declare: 0,
      reste_du: 0,
    };
    pRow.nb_inscrits += 1;
    if (isValide) pRow.valides += 1;
    if (isAttente) pRow.en_attente += 1;
    if (isPep) pRow.pepinieres += 1;
    if (paye === 1) pRow.nb_1f += 1;
    if (paye >= REQUIRED_PAYMENT_AMOUNT) pRow.nb_5000f += 1;
    pRow.total_declare += paye;
    pRow.reste_du += reste;
    presMap.set(presKey, pRow);

    const wfKey = [i.created_by || "inconnu", i.workflow_status || "—", i.statut || "—", i.statut_paiement || "—"].join("|");
    const wfRow = workflowMap.get(wfKey) || {
      created_by: i.created_by || "inconnu",
      workflow_status: i.workflow_status || "—",
      statut: i.statut || "—",
      statut_paiement: i.statut_paiement || "—",
      nb: 0,
      total_declare: 0,
    };
    wfRow.nb += 1;
    wfRow.total_declare += paye;
    workflowMap.set(wfKey, wfRow);
  }

  const allAmounts = Array.from(new Set([...STANDARD_AMOUNTS, ...amountMap.keys()])).sort((a, b) => a - b);
  const amountRows = allAmounts.map((montant) => amountMap.get(montant) || { montant, nb_personnes: 0, nb_presidents: 0, nb_presentiel: 0, cumul_fcfa: 0 });

  const presidentRows = Array.from(presMap.values()).sort((a, b) => {
    if (a.is_presentiel !== b.is_presentiel) return a.is_presentiel ? 1 : -1;
    return b.nb_inscrits - a.nb_inscrits;
  });

  const workflowRows = Array.from(workflowMap.values()).sort((a, b) =>
    `${a.created_by}|${a.workflow_status}|${a.statut}|${a.statut_paiement}`.localeCompare(`${b.created_by}|${b.workflow_status}|${b.statut}|${b.statut_paiement}`)
  );

  const caisseRecu = { nb_versements: 0, total_fcfa: 0 };
  const caisseAttente = { nb_versements: 0, total_fcfa: 0 };
  const caisseRefuse = { nb_versements: 0, total_fcfa: 0 };
  for (const p of safePaiem) {
    const m = Number(p.montant) || 0;
    if (p.statut === "validé") { caisseRecu.nb_versements += 1; caisseRecu.total_fcfa += m; }
    else if (p.statut === "attente") { caisseAttente.nb_versements += 1; caisseAttente.total_fcfa += m; }
    else if (p.statut === "refuse") { caisseRefuse.nb_versements += 1; caisseRefuse.total_fcfa += m; }
  }

  return {
    g,
    originRows: [originMap.presidents, originMap.presentiel],
    amountRows,
    presidentRows,
    workflowRows,
    caisseRecu,
    caisseAttente,
    caisseRefuse,
  };
}

export async function exportFinanceStatsExcel(data) {
  const { default: ExcelJS } = await import("exceljs");
  const { g, originRows, amountRows, presidentRows, workflowRows, caisseRecu, caisseAttente, caisseRefuse } = computeFinanceStats(data);
  const now = new Date();
  const dateLabel = now.toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });
  const timeLabel = now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

  const wb = new ExcelJS.Workbook();
  wb.creator = "SEFIMAP";
  wb.created = now;

  const BRAND_DARK = "FF064E3B";
  const BRAND_MED = "FF047857";
  const BRAND_LIGHT = "FFECFDF5";
  const SLATE_BG = "FFF8FAFC";
  const BORDER_CLR = "FFCBD5E1";
  const thinBorder = {
    top: { style: "thin", color: { argb: BORDER_CLR } },
    left: { style: "thin", color: { argb: BORDER_CLR } },
    bottom: { style: "thin", color: { argb: BORDER_CLR } },
    right: { style: "thin", color: { argb: BORDER_CLR } },
  };
  const styleHeaderRow = (row, bg = BRAND_DARK) => {
    row.eachCell((cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
      cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10, name: "Calibri" };
      cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
      cell.border = thinBorder;
    });
    row.height = 26;
  };

  // Onglet 1 : Synthèse Finance
  const ws1 = wb.addWorksheet("Synthèse Finance");
  ws1.columns = [{ width: 36 }, { width: 16 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 20 }, { width: 16 }];
  ws1.mergeCells("A1:G1");
  const t1 = ws1.getCell("A1");
  t1.value = "SEFIMAP — RAPPORT STATISTIQUE DE LA CELLULE FINANCE";
  t1.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND_DARK } };
  t1.font = { bold: true, size: 14, color: { argb: "FFFFFFFF" } };
  t1.alignment = { vertical: "middle", horizontal: "center" };
  ws1.getRow(1).height = 32;

  ws1.mergeCells("A2:G2");
  const st1 = ws1.getCell("A2");
  st1.value = `Données extraites le ${dateLabel} à ${timeLabel}`;
  st1.font = { italic: true, size: 10, color: { argb: "FF475569" } };
  st1.alignment = { vertical: "middle", horizontal: "center" };

  ws1.addRow([]);
  const sec1 = ws1.addRow(["1. INDICATEURS GLOBAUX", "Valeur", "Détail / Commentaire"]);
  ws1.mergeCells(`C${sec1.number}:G${sec1.number}`);
  styleHeaderRow(sec1, BRAND_MED);

  [
    ["Total inscrits (base complète)", g.total_inscrits, `${g.valides} validés • ${g.en_attente} en attente`, "#,##0"],
    ["Dont inscrits non-pépinières", g.non_pepinieres, `${fmtPct(g.non_pepinieres, g.total_inscrits)} du total`, "#,##0"],
    ["Dont pépinières", g.pepinieres, `${fmtPct(g.pepinieres, g.total_inscrits)} du total`, "#,##0"],
    ["Inscrits via Présidents de section", g.via_presidents, `${fmtPct(g.via_presidents, g.total_inscrits)} du total`, "#,##0"],
    ["Inscrits en Présentiel / Guichet", g.via_presentiel, `${fmtPct(g.via_presentiel, g.total_inscrits)} du total`, "#,##0"],
    ["Montant total attendu", g.total_attendu, "Base tarifaire de référence", '#,##0" FCFA"'],
    ["Montant total déclaré", g.total_declare, "Somme de montant_total_paye", '#,##0" FCFA"'],
    ["Montant reçu en caisse (validé)", caisseRecu.total_fcfa, `${caisseRecu.nb_versements} versements validés`, '#,##0" FCFA"'],
    ["En attente de réception (dehors)", caisseAttente.total_fcfa, `${caisseAttente.nb_versements} versements en attente`, '#,##0" FCFA"'],
    ["Versements refusés (écarts)", caisseRefuse.total_fcfa, `${caisseRefuse.nb_versements} versements refusés`, '#,##0" FCFA"'],
    ["Reliquat abandonné (non dû)", g.total_non_du, "Montants marqués non dus", '#,##0" FCFA"'],
    ["Reste dû net à recouvrer", g.reste_du_net, "Attendu − Déclaré − Non dû", '#,##0" FCFA"'],
    ["Nombre de personnes à 0 FCFA", g.nb_0f, "Aucun paiement déclaré", "#,##0"],
    ["Nombre de personnes à 1 FCFA", g.nb_1f, "Paiements symboliques", "#,##0"],
    ["Nombre de personnes soldées (5 000 FCFA)", g.nb_soldes_5000, `${fmtPct(g.nb_soldes_5000, g.total_inscrits)} du total`, "#,##0"],
  ].forEach(([label, val, note, numFmt], idx) => {
    const r = ws1.addRow([label, val, note]);
    ws1.mergeCells(`C${r.number}:G${r.number}`);
    r.eachCell((c) => {
      c.border = thinBorder;
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: idx % 2 === 0 ? "FFFFFFFF" : SLATE_BG } };
      c.alignment = { vertical: "middle" };
    });
    r.getCell(1).font = { bold: true };
    r.getCell(2).numFmt = numFmt;
    r.getCell(2).font = { bold: true, color: { argb: BRAND_DARK } };
    r.getCell(2).alignment = { vertical: "middle", horizontal: "right" };
    r.getCell(3).font = { size: 9, color: { argb: "FF475569" } };
    r.height = 20;
  });

  ws1.addRow([]);
  const sec2 = ws1.addRow(["2. RÉPARTITION PAR ORIGINE", "Inscrits", "Validés", "En attente", "Pépinières", "Montant déclaré", "Reste dû"]);
  styleHeaderRow(sec2, BRAND_MED);
  originRows.forEach((o, idx) => {
    const r = ws1.addRow([o.origine, o.nb_inscrits, o.valides, o.en_attente, o.pepinieres, o.total_declare, o.reste_du]);
    r.eachCell((c, col) => {
      c.border = thinBorder;
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: idx % 2 === 0 ? "FFFFFFFF" : SLATE_BG } };
      c.alignment = { vertical: "middle", horizontal: col === 1 ? "left" : "right" };
      c.numFmt = col >= 6 ? '#,##0" FCFA"' : col >= 2 ? "#,##0" : "@";
    });
    r.getCell(1).font = { bold: true };
  });

  // Onglet 2 : Répartition par Montant
  const ws2 = wb.addWorksheet("Répartition par Montant");
  ws2.columns = [{ width: 22 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 14 }, { width: 22 }];
  ws2.mergeCells("A1:F1");
  const t2 = ws2.getCell("A1");
  t2.value = "RÉPARTITION EXACTE DES INSCRITS PAR MONTANT PAYÉ (0 F à 5 000 F)";
  t2.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND_DARK } };
  t2.font = { bold: true, size: 13, color: { argb: "FFFFFFFF" } };
  t2.alignment = { vertical: "middle", horizontal: "center" };
  ws2.getRow(1).height = 28;
  ws2.addRow([]);
  const h2 = ws2.addRow(["Montant exact payé", "Nb total", "Via Présidents", "Présentiel", "Part (%)", "Cumul (FCFA)"]);
  styleHeaderRow(h2, BRAND_MED);
  const amtStart = h2.number + 1;
  amountRows.forEach((a, idx) => {
    const r = ws2.addRow([a.montant, a.nb_personnes, a.nb_presidents, a.nb_presentiel, g.total_inscrits ? a.nb_personnes / g.total_inscrits : 0, a.cumul_fcfa]);
    r.eachCell((c, col) => {
      c.border = thinBorder;
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: a.montant === 1 ? "FFFFFBEB" : idx % 2 === 0 ? "FFFFFFFF" : SLATE_BG } };
      c.alignment = { vertical: "middle", horizontal: "right" };
      c.numFmt = col === 1 || col === 6 ? '#,##0" FCFA"' : col === 5 ? "0.0%" : "#,##0";
      if (col === 1) c.font = { bold: true };
    });
  });
  const amtEnd = amtStart + amountRows.length - 1;
  const aTot = ws2.addRow(["TOTAL", { formula: `SUM(B${amtStart}:B${amtEnd})` }, { formula: `SUM(C${amtStart}:C${amtEnd})` }, { formula: `SUM(D${amtStart}:D${amtEnd})` }, { formula: `SUM(E${amtStart}:E${amtEnd})` }, { formula: `SUM(F${amtStart}:F${amtEnd})` }]);
  aTot.eachCell((c, col) => {
    c.border = thinBorder;
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND_LIGHT } };
    c.font = { bold: true, color: { argb: BRAND_DARK } };
    c.alignment = { vertical: "middle", horizontal: col === 1 ? "left" : "right" };
    if (col === 6) c.numFmt = '#,##0" FCFA"';
    else if (col === 5) c.numFmt = "0.0%";
    else if (col >= 2) c.numFmt = "#,##0";
  });

  // Onglet 3 : Par Président & Workflow
  const ws3 = wb.addWorksheet("Par Président & Workflow");
  ws3.columns = [{ width: 28 }, { width: 20 }, { width: 11 }, { width: 10 }, { width: 11 }, { width: 11 }, { width: 10 }, { width: 11 }, { width: 18 }, { width: 18 }];
  ws3.mergeCells("A1:J1");
  const t3 = ws3.getCell("A1");
  t3.value = "DÉTAIL PAR PRÉSIDENT DE SECTION ET PRÉSENTIEL";
  t3.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND_DARK } };
  t3.font = { bold: true, size: 13, color: { argb: "FFFFFFFF" } };
  t3.alignment = { vertical: "middle", horizontal: "center" };
  ws3.getRow(1).height = 28;
  ws3.addRow([]);
  const h3 = ws3.addRow(["Origine / Président", "Zone", "Inscrits", "Validés", "En attente", "Pépinières", "À 1 F", "À 5 000 F", "Total déclaré", "Reste dû"]);
  styleHeaderRow(h3, BRAND_MED);
  const pStart = h3.number + 1;
  presidentRows.forEach((p, idx) => {
    const r = ws3.addRow([p.origine, p.zone, p.nb_inscrits, p.valides, p.en_attente, p.pepinieres, p.nb_1f, p.nb_5000f, p.total_declare, p.reste_du]);
    r.eachCell((c, col) => {
      c.border = thinBorder;
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: p.is_presentiel ? "FFFEF3C7" : idx % 2 === 0 ? "FFFFFFFF" : SLATE_BG } };
      c.alignment = { vertical: "middle", horizontal: col <= 2 ? "left" : "right" };
      if (col >= 9) c.numFmt = '#,##0" FCFA"';
      else if (col >= 3) c.numFmt = "#,##0";
    });
    if (p.is_presentiel) r.getCell(1).font = { bold: true };
  });
  const pEnd = pStart + presidentRows.length - 1;
  const pTot = ws3.addRow(["TOTAL", "", { formula: `SUM(C${pStart}:C${pEnd})` }, { formula: `SUM(D${pStart}:D${pEnd})` }, { formula: `SUM(E${pStart}:E${pEnd})` }, { formula: `SUM(F${pStart}:F${pEnd})` }, { formula: `SUM(G${pStart}:G${pEnd})` }, { formula: `SUM(H${pStart}:H${pEnd})` }, { formula: `SUM(I${pStart}:I${pEnd})` }, { formula: `SUM(J${pStart}:J${pEnd})` }]);
  pTot.eachCell((c, col) => {
    c.border = thinBorder;
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND_LIGHT } };
    c.font = { bold: true, color: { argb: BRAND_DARK } };
    c.alignment = { vertical: "middle", horizontal: col <= 2 ? "left" : "right" };
    if (col >= 9) c.numFmt = '#,##0" FCFA"';
    else if (col >= 3) c.numFmt = "#,##0";
  });

  ws3.addRow([]);
  const wh = ws3.addRow(["Créé par", "Workflow", "Statut dossier", "Statut paiement", "Nb dossiers", "Total déclaré"]);
  styleHeaderRow(wh, BRAND_MED);
  workflowRows.forEach((w, idx) => {
    const r = ws3.addRow([w.created_by, w.workflow_status, w.statut, w.statut_paiement, w.nb, w.total_declare]);
    r.eachCell((c, col) => {
      c.border = thinBorder;
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: idx % 2 === 0 ? "FFFFFFFF" : SLATE_BG } };
      c.alignment = { vertical: "middle", horizontal: col <= 4 ? "left" : "right" };
      if (col === 6) c.numFmt = '#,##0" FCFA"';
      else if (col === 5) c.numFmt = "#,##0";
    });
  });

  const buffer = await wb.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `rapport_statistique_finance_${now.toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export async function exportFinanceStatsPdf(data) {
  const { jsPDF } = await import("jspdf");
  const { g, originRows, amountRows, presidentRows, workflowRows, caisseRecu, caisseAttente, caisseRefuse } = computeFinanceStats(data);
  const now = new Date();
  const dateLabel = now.toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });
  const timeLabel = now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
  const W = pdf.internal.pageSize.getWidth();
  const H = pdf.internal.pageSize.getHeight();
  const M = 12;

  const drawHeader = (title, subtitle) => {
    pdf.setFillColor(6, 78, 59);
    pdf.rect(0, 0, W, 24, "F");
    pdf.setTextColor(255, 255, 255);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(14);
    pdf.text(title, M, 10.5);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.5);
    pdf.text(subtitle, M, 17.5);
    pdf.text(`Généré le ${dateLabel} à ${timeLabel}`, W - M, 17.5, { align: "right" });
  };
  const drawFooter = (pageNo, totalPages) => {
    pdf.setDrawColor(203, 213, 225);
    pdf.line(M, H - 10, W - M, H - 10);
    pdf.setTextColor(100, 116, 139);
    pdf.setFontSize(7.5);
    pdf.setFont("helvetica", "normal");
    pdf.text("SEFIMAP • Rapport statistique pour la Cellule Finance", M, H - 5.5);
    pdf.text(`Page ${pageNo} / ${totalPages}`, W - M, H - 5.5, { align: "right" });
  };
  const drawSectionTitle = (text, y) => {
    pdf.setFillColor(236, 253, 245);
    pdf.rect(M, y, W - 2 * M, 7, "F");
    pdf.setFillColor(4, 120, 87);
    pdf.rect(M, y, 2.2, 7, "F");
    pdf.setTextColor(6, 78, 59);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9.5);
    pdf.text(text, M + 5, y + 4.8);
    return y + 10;
  };
  const drawTable = (headers, rows, colWidths, aligns, startY, opts = {}) => {
    const rowH = opts.rowH || 6.4;
    const fontSize = opts.fontSize || 7.8;
    const headerH = opts.headerH || 7.2;
    let y = startY;
    pdf.setFillColor(4, 120, 87);
    pdf.rect(M, y, W - 2 * M, headerH, "F");
    pdf.setTextColor(255, 255, 255);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(fontSize);
    let x = M;
    headers.forEach((h, i) => {
      const tx = aligns[i] === "right" ? x + colWidths[i] - 2 : aligns[i] === "center" ? x + colWidths[i] / 2 : x + 2;
      pdf.text(String(h), tx, y + headerH / 2 + 1.2, { align: aligns[i] === "left" ? "left" : aligns[i] });
      x += colWidths[i];
    });
    y += headerH;
    rows.forEach((r, ri) => {
      const isTotal = opts.boldLast && ri === rows.length - 1;
      const isHighlight = opts.highlightRow && opts.highlightRow(r, ri);
      if (isTotal) pdf.setFillColor(236, 253, 245);
      else if (isHighlight) pdf.setFillColor(255, 251, 235);
      else if (ri % 2 === 1) pdf.setFillColor(248, 250, 252);
      else pdf.setFillColor(255, 255, 255);
      pdf.rect(M, y, W - 2 * M, rowH, "F");
      pdf.setDrawColor(226, 232, 240);
      pdf.line(M, y + rowH, W - M, y + rowH);
      pdf.setFont("helvetica", isTotal || isHighlight ? "bold" : "normal");
      pdf.setFontSize(fontSize);
      pdf.setTextColor(isTotal ? 6 : 30, isTotal ? 78 : 41, isTotal ? 59 : 59);
      x = M;
      r.forEach((val, i) => {
        const tx = aligns[i] === "right" ? x + colWidths[i] - 2 : aligns[i] === "center" ? x + colWidths[i] / 2 : x + 2;
        pdf.text(String(val), tx, y + rowH / 2 + 1.1, { align: aligns[i] === "left" ? "left" : aligns[i] });
        x += colWidths[i];
      });
      y += rowH;
    });
    return y;
  };

  // Page 1
  drawHeader("SEFIMAP — Rapport Statistique Finance", "Synthèse des inscriptions, encaissements et répartition par montant payé");
  let y = 30;
  const cards = [
    { label: "TOTAL INSCRITS", val: fmtNum(g.total_inscrits), sub: `${g.valides} validés  •  ${g.en_attente} en attente`, accent: [6, 78, 59] },
    { label: "MONTANT DÉCLARÉ", val: fmt(g.total_declare), sub: `Attendu : ${fmt(g.total_attendu)}`, accent: [4, 120, 87] },
    { label: "REÇU EN CAISSE (VALIDÉ)", val: fmt(caisseRecu.total_fcfa), sub: `${caisseRecu.nb_versements} versements confirmés`, accent: [5, 150, 105] },
    { label: "EN ATTENTE RÉCEPTION", val: fmt(caisseAttente.total_fcfa), sub: `${caisseAttente.nb_versements} versements dehors`, accent: [217, 119, 6] },
    { label: "VERSEMENTS REFUSÉS", val: fmt(caisseRefuse.total_fcfa), sub: `${caisseRefuse.nb_versements} versements annulés`, accent: [220, 38, 38] },
    { label: "RESTE DÛ NET", val: fmt(g.reste_du_net), sub: `Non dû : ${fmt(g.total_non_du)}`, accent: [51, 65, 85] },
  ];
  const cardGap = 4;
  const cardW = (W - 2 * M - 2 * cardGap) / 3;
  const cardH = 19;
  cards.forEach((c, idx) => {
    const cx = M + (idx % 3) * (cardW + cardGap);
    const cy = y + Math.floor(idx / 3) * (cardH + 3.5);
    pdf.setFillColor(248, 250, 252);
    pdf.setDrawColor(203, 213, 225);
    pdf.roundedRect(cx, cy, cardW, cardH, 1.5, 1.5, "FD");
    pdf.setFillColor(...c.accent);
    pdf.rect(cx, cy, cardW, 2, "F");
    pdf.setTextColor(100, 116, 139);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7);
    pdf.text(c.label, cx + 3.5, cy + 6.5);
    pdf.setTextColor(15, 23, 42);
    pdf.setFontSize(12);
    pdf.text(c.val, cx + 3.5, cy + 12.5);
    pdf.setTextColor(71, 85, 105);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(6.8);
    pdf.text(c.sub, cx + 3.5, cy + 16.8);
  });

  y += 2 * cardH + 10;
  y = drawSectionTitle("1. RÉPARTITION PAR ORIGINE (PRÉSIDENTS DE SECTION VS PRÉSENTIEL)", y);
  y = drawTable(
    ["Origine", "Inscrits", "Validés", "Attente", "Pépinières", "Montant déclaré", "Reste dû"],
    [
      ...originRows.map((o) => [o.origine, fmtNum(o.nb_inscrits), fmtNum(o.valides), fmtNum(o.en_attente), fmtNum(o.pepinieres), fmt(o.total_declare), fmt(o.reste_du)]),
      ["TOTAL", fmtNum(g.total_inscrits), fmtNum(g.valides), fmtNum(g.en_attente), fmtNum(g.pepinieres), fmt(g.total_declare), fmt(g.reste_du_net)],
    ],
    [52, 18, 17, 17, 20, 32, 30],
    ["left", "right", "right", "right", "right", "right", "right"],
    y,
    { boldLast: true, rowH: 7 }
  );

  y += 8;
  y = drawSectionTitle("2. NOMBRE DE PERSONNES PAR MONTANT EXACT PAYÉ (0 F À 5 000 F)", y);
  y = drawTable(
    ["Montant exact payé", "Nb total", "Présidents", "Présentiel", "Part (%)", "Cumul FCFA"],
    [
      ...amountRows.map((a) => [fmt(a.montant), fmtNum(a.nb_personnes), fmtNum(a.nb_presidents), fmtNum(a.nb_presentiel), fmtPct(a.nb_personnes, g.total_inscrits), fmt(a.cumul_fcfa)]),
      ["TOTAL", fmtNum(g.total_inscrits), fmtNum(g.via_presidents), fmtNum(g.via_presentiel), "100,0 %", fmt(g.total_declare)],
    ],
    [42, 24, 26, 26, 24, 44],
    ["right", "right", "right", "right", "right", "right"],
    y,
    { boldLast: true, rowH: 6.5, highlightRow: (r) => r[0] === "1 FCFA" }
  );

  y += 8;
  y = drawSectionTitle("3. ÉTAT DE LA CAISSE (TABLE PAIEMENTS)", y);
  y = drawTable(
    ["Statut en caisse", "Nb versements", "Total FCFA", "Commentaire"],
    [
      ["Validés / Reçus en caisse", fmtNum(caisseRecu.nb_versements), fmt(caisseRecu.total_fcfa), "Argent encaissé et confirmé"],
      ["En attente de réception", fmtNum(caisseAttente.nb_versements), fmt(caisseAttente.total_fcfa), "Déclaré par les présidents (dehors)"],
      ["Refusés (écarts)", fmtNum(caisseRefuse.nb_versements), fmt(caisseRefuse.total_fcfa), "Versements refusés / annulés"],
    ],
    [52, 28, 36, 70],
    ["left", "right", "right", "left"],
    y,
    { rowH: 7 }
  );

  y += 8;
  pdf.setFillColor(255, 251, 235);
  pdf.setDrawColor(217, 119, 6);
  pdf.roundedRect(M, y, W - 2 * M, 18, 1.5, 1.5, "FD");
  pdf.setTextColor(146, 64, 14);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.5);
  pdf.text("Points d'attention pour la Cellule Finance :", M + 4, y + 5.5);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(120, 53, 15);
  pdf.text(`• ${g.nb_1f} personnes ont un montant déclaré de 1 FCFA.`, M + 4, y + 10.5);
  pdf.text(`• ${g.nb_0f} personnes ont un montant déclaré de 0 FCFA.`, M + 4, y + 15);
  drawFooter(1, 2);

  // Page 2
  pdf.addPage();
  drawHeader("SEFIMAP — Détail par Président & Workflow", "Ventilation par section, origine et statut de paiement");
  let y2 = 30;
  y2 = drawSectionTitle("4. DÉTAIL PAR PRÉSIDENT DE SECTION (ET PRÉSENTIEL)", y2);
  y2 = drawTable(
    ["Origine / Président", "Total", "Valid.", "Att.", "Pép.", "1 F", "5 000 F", "Déclaré", "Reste dû"],
    [
      ...presidentRows.map((p) => [p.origine.length > 26 ? `${p.origine.slice(0, 25)}…` : p.origine, fmtNum(p.nb_inscrits), fmtNum(p.valides), fmtNum(p.en_attente), fmtNum(p.pepinieres), fmtNum(p.nb_1f), fmtNum(p.nb_5000f), fmt(p.total_declare), fmt(p.reste_du)]),
      ["TOTAL", fmtNum(g.total_inscrits), fmtNum(g.valides), fmtNum(g.en_attente), fmtNum(g.pepinieres), fmtNum(g.nb_1f), fmtNum(g.nb_soldes_5000), fmt(g.total_declare), fmt(g.reste_du_net)],
    ],
    [48, 13, 13, 12, 12, 11, 16, 31, 30],
    ["left", "right", "right", "right", "right", "right", "right", "right", "right"],
    y2,
    { boldLast: true, rowH: 6.5, fontSize: 7.4 }
  );

  y2 += 9;
  y2 = drawSectionTitle("5. VENTILATION PAR WORKFLOW ET STATUT DE PAIEMENT", y2);
  drawTable(
    ["Créé par", "Workflow", "Statut dossier", "Statut paiement", "Nb dossiers", "Total déclaré"],
    workflowRows.map((w) => [w.created_by, w.workflow_status, w.statut, w.statut_paiement, fmtNum(w.nb), fmt(w.total_declare)]),
    [28, 36, 28, 32, 24, 38],
    ["left", "left", "left", "left", "right", "right"],
    y2,
    { rowH: 6.5 }
  );
  drawFooter(2, 2);

  pdf.save(`rapport_statistique_finance_${now.toISOString().slice(0, 10)}.pdf`);
}
