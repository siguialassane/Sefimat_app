import { REQUIRED_PAYMENT_AMOUNT } from "./finance.js";
import { isInSecretariatScope } from "./secretariat.js";

const fmt = (n) => `${Math.round(Number(n || 0)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ")} FCFA`;
const fmtNum = (n) => Math.round(Number(n || 0)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
const fmtPct = (part, total) => (total ? `${((Number(part) / Number(total)) * 100).toFixed(1).replace(".", ",")} %` : "0,0 %");

const STANDARD_AMOUNTS = [0, 1, 500, 1000, 2000, 2500, 3000, 3500, 4000, 5000];
const MODE_LABELS = {
  especes: "Espèces",
  mobile_money: "Mobile Money",
  virement: "Virement",
};

function labelCanal(createdBy) {
  if (createdBy === "president") return "Président de section";
  if (createdBy === "finance") return "Guichet (Finance)";
  return "Autre";
}

function labelSituation(createdBy, workflowStatus, statut) {
  if (createdBy === "finance") {
    return statut === "valide" ? "Dossier finalisé" : "Préinscrit (à compléter au Secrétariat)";
  }
  if (workflowStatus === "completed" || statut === "valide") {
    return "Validé Finance & Secrétariat";
  }
  if (workflowStatus === "pending_finance") {
    return "En attente de validation Finance";
  }
  return "En cours de traitement";
}

function labelEtatPaiement(statutPaiement) {
  if (statutPaiement === "soldé" || statutPaiement === "valide_financier") return "Soldé (5 000 F)";
  if (statutPaiement === "partiel") return "Paiement partiel";
  if (statutPaiement === "non_payé") return "Aucun paiement (0 F)";
  if (statutPaiement === "refuse") return "Refusé";
  return "Non renseigné";
}

export function computeFinanceStats({ inscriptions = [], paiements = [], chefsQuartier = [] }) {
  const allInscr = Array.isArray(inscriptions) ? inscriptions : [];
  const safeInscr = allInscr.filter(isInSecretariatScope);
  const pendingFinanceRaw = allInscr.filter((i) => !isInSecretariatScope(i));
  const safePaiem = Array.isArray(paiements) ? paiements : [];
  const safeChefs = Array.isArray(chefsQuartier) ? chefsQuartier : [];
  const chefById = new Map(safeChefs.map((c) => [c.id, c]));
  const inscrById = new Map(allInscr.map((i) => [i.id, i]));

  // Index des montants paiements par inscription (validé / attente / refusé)
  const paiemByInscr = new Map();
  const caisseRecu = { nb_versements: 0, total_fcfa: 0 };
  const caisseAttente = { nb_versements: 0, total_fcfa: 0 };
  const caisseRefuse = { nb_versements: 0, total_fcfa: 0 };
  const modeMap = new Map();

  for (const p of safePaiem) {
    const m = Number(p.montant) || 0;
    const acc = paiemByInscr.get(p.inscription_id) || { recu: 0, attente: 0, refuse: 0, nb_refuse: 0 };
    if (p.statut === "validé") {
      caisseRecu.nb_versements += 1;
      caisseRecu.total_fcfa += m;
      acc.recu += m;
      const modeKey = MODE_LABELS[p.mode_paiement] || p.mode_paiement || "Non précisé";
      const mRow = modeMap.get(modeKey) || { mode: modeKey, nb: 0, total: 0 };
      mRow.nb += 1;
      mRow.total += m;
      modeMap.set(modeKey, mRow);
    } else if (p.statut === "attente") {
      caisseAttente.nb_versements += 1;
      caisseAttente.total_fcfa += m;
      acc.attente += m;
    } else if (p.statut === "refuse") {
      caisseRefuse.nb_versements += 1;
      caisseRefuse.total_fcfa += m;
      acc.refuse += m;
      acc.nb_refuse += 1;
    }
    paiemByInscr.set(p.inscription_id, acc);
  }

  const g = {
    total_inscrits: safeInscr.length,
    en_attente_finance: pendingFinanceRaw.length,
    valides: 0,
    en_attente: 0,
    pepinieres: 0,
    non_pepinieres: 0,
    via_presidents: 0,
    via_presentiel: 0,
    total_attendu: 0,
    total_declare: 0,
    total_recu: 0,
    total_attente_dehors: 0,
    total_refuse: 0,
    total_non_du: 0,
    reste_du_net: 0,
    nb_0f: 0,
    nb_1f: 0,
    nb_soldes_5000: 0,
  };

  const originMap = {
    presidents: {
      origine: "Présidents de section",
      nb_inscrits: 0, valides: 0, en_attente: 0, pepinieres: 0,
      total_recu: 0, total_attente: 0, total_refuse: 0, total_declare: 0, reste_du: 0,
      items: [],
    },
    presentiel: {
      origine: "Présentiel / Guichet",
      nb_inscrits: 0, valides: 0, en_attente: 0, pepinieres: 0,
      total_recu: 0, total_attente: 0, total_refuse: 0, total_declare: 0, reste_du: 0,
      items: [],
    },
  };

  const amountMap = new Map();
  const presMap = new Map();
  const situationMap = new Map();

  for (const i of safeInscr) {
    const req = Number(i.montant_requis) || REQUIRED_PAYMENT_AMOUNT;
    const paye = Number(i.montant_total_paye) || 0;
    const nonDu = Number(i.montant_non_du) || 0;
    const reste = Math.max(0, req - paye - nonDu);
    const pStats = paiemByInscr.get(i.id) || { recu: Number(i.montant_valide) || 0, attente: Math.max(0, paye - (Number(i.montant_valide) || 0)), refuse: 0, nb_refuse: 0 };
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
    g.total_recu += pStats.recu;
    g.total_attente_dehors += pStats.attente;
    g.total_refuse += pStats.refuse;
    g.total_non_du += nonDu;
    g.reste_du_net += reste;
    if (paye === 0) g.nb_0f += 1;
    if (paye === 1) g.nb_1f += 1;
    if (paye >= REQUIRED_PAYMENT_AMOUNT) g.nb_soldes_5000 += 1;

    const detailItem = {
      ...i,
      _chefNom: isPres ? ((i.chef_quartier || chefById.get(i.chef_quartier_id))?.nom_complet || "Président inconnu") : "Présentiel / Guichet",
      _recu: pStats.recu,
      _attente: pStats.attente,
      _refuse: pStats.refuse,
      _reste: reste,
    };

    const oBucket = isPres ? originMap.presidents : originMap.presentiel;
    oBucket.nb_inscrits += 1;
    if (isValide) oBucket.valides += 1;
    if (isAttente) oBucket.en_attente += 1;
    if (isPep) oBucket.pepinieres += 1;
    oBucket.total_recu += pStats.recu;
    oBucket.total_attente += pStats.attente;
    oBucket.total_refuse += pStats.refuse;
    oBucket.total_declare += paye;
    oBucket.reste_du += reste;
    oBucket.items.push(detailItem);

    const amt = amountMap.get(paye) || { montant: paye, nb_personnes: 0, nb_presidents: 0, nb_presentiel: 0, cumul_fcfa: 0, items: [] };
    amt.nb_personnes += 1;
    if (isPres) amt.nb_presidents += 1;
    else amt.nb_presentiel += 1;
    amt.cumul_fcfa += paye;
    amt.items.push(detailItem);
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
      total_recu: 0,
      total_refuse: 0,
      total_declare: 0,
      reste_du: 0,
      items: [],
    };
    pRow.nb_inscrits += 1;
    if (isValide) pRow.valides += 1;
    if (isAttente) pRow.en_attente += 1;
    if (isPep) pRow.pepinieres += 1;
    if (paye === 1) pRow.nb_1f += 1;
    if (paye >= REQUIRED_PAYMENT_AMOUNT) pRow.nb_5000f += 1;
    pRow.total_recu += pStats.recu;
    pRow.total_refuse += pStats.refuse;
    pRow.total_declare += paye;
    pRow.reste_du += reste;
    pRow.items.push(detailItem);
    presMap.set(presKey, pRow);

    const canal = labelCanal(i.created_by);
    const situation = labelSituation(i.created_by, i.workflow_status, i.statut);
    const etat = labelEtatPaiement(i.statut_paiement);
    const sitKey = `${canal}|${situation}|${etat}`;
    const sRow = situationMap.get(sitKey) || {
      canal,
      situation,
      etat,
      nb: 0,
      total_recu: 0,
      total_attente: 0,
      reste_du: 0,
      items: [],
    };
    sRow.nb += 1;
    sRow.total_recu += pStats.recu;
    sRow.total_attente += pStats.attente;
    sRow.reste_du += reste;
    sRow.items.push(detailItem);
    situationMap.set(sitKey, sRow);
  }

  // Rattacher les paiements refusés qui n'auraient pas d'inscription trouvée (sécurité)
  for (const p of safePaiem) {
    if (p.statut === "refuse" && !inscrById.has(p.inscription_id)) {
      g.total_refuse += Number(p.montant) || 0;
    }
  }

  const allAmounts = Array.from(new Set([...STANDARD_AMOUNTS, ...amountMap.keys()])).sort((a, b) => a - b);
  const amountRows = allAmounts.map((montant) => amountMap.get(montant) || { montant, nb_personnes: 0, nb_presidents: 0, nb_presentiel: 0, cumul_fcfa: 0, items: [] });

  const presidentRows = Array.from(presMap.values()).sort((a, b) => {
    if (a.is_presentiel !== b.is_presentiel) return a.is_presentiel ? 1 : -1;
    return b.nb_inscrits - a.nb_inscrits;
  });

  const situationRows = Array.from(situationMap.values()).sort((a, b) =>
    `${a.canal}|${a.situation}|${a.etat}`.localeCompare(`${b.canal}|${b.situation}|${b.etat}`)
  );

  const modeRows = Array.from(modeMap.values()).sort((a, b) => b.total - a.total);

  return {
    g,
    originRows: [originMap.presidents, originMap.presentiel],
    amountRows,
    presidentRows,
    situationRows,
    modeRows,
    caisseRecu,
    caisseAttente,
    caisseRefuse,
  };
}

export async function buildFinanceStatsWorkbookBuffer(data) {
  const { default: ExcelJS } = await import("exceljs");
  const { g, originRows, amountRows, presidentRows, situationRows, modeRows, caisseRecu, caisseAttente, caisseRefuse } = computeFinanceStats(data);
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

  // --- Onglet 1 : Synthèse Finance ---
  const ws1 = wb.addWorksheet("Synthèse Finance");
  ws1.columns = [
    { width: 32 }, { width: 13 }, { width: 12 }, { width: 12 },
    { width: 18 }, { width: 18 }, { width: 16 }, { width: 18 },
  ];
  ws1.mergeCells("A1:H1");
  const t1 = ws1.getCell("A1");
  t1.value = "SEFIMAP — RAPPORT STATISTIQUE DE LA CELLULE FINANCE";
  t1.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND_DARK } };
  t1.font = { bold: true, size: 14, color: { argb: "FFFFFFFF" } };
  t1.alignment = { vertical: "middle", horizontal: "center" };
  ws1.getRow(1).height = 32;

  ws1.mergeCells("A2:H2");
  const st1 = ws1.getCell("A2");
  st1.value = `Données en direct extraites le ${dateLabel} à ${timeLabel} — Montants refusés isolés et exclus des totaux encaissés`;
  st1.font = { italic: true, size: 9.5, color: { argb: "FF475569" } };
  st1.alignment = { vertical: "middle", horizontal: "center" };

  ws1.addRow([]);
  const sec1 = ws1.addRow(["1. INDICATEURS GLOBAUX", "Valeur", "Détail / Explication"]);
  ws1.mergeCells(`C${sec1.number}:H${sec1.number}`);
  styleHeaderRow(sec1, BRAND_MED);

  [
    ["Total inscrits (base complète)", g.total_inscrits, `${g.valides} validés • ${g.en_attente} en attente • ${g.pepinieres} pépinières`, "#,##0"],
    ["Inscrits via Présidents de section", g.via_presidents, `${fmtPct(g.via_presidents, g.total_inscrits)} du total`, "#,##0"],
    ["Inscrits en Présentiel / Guichet", g.via_presentiel, `${fmtPct(g.via_presentiel, g.total_inscrits)} du total`, "#,##0"],
    ["Montant total attendu (base 5 000 F)", g.total_attendu, `Taux de recouvrement encaissé : ${fmtPct(caisseRecu.total_fcfa, g.total_attendu)}`, '#,##0" FCFA"'],
    ["Montant reçu en caisse (validé)", caisseRecu.total_fcfa, `${caisseRecu.nb_versements} versements confirmés en caisse`, '#,##0" FCFA"'],
    ["Montant en attente de réception (dehors)", caisseAttente.total_fcfa, `${caisseAttente.nb_versements} versements déclarés par les présidents (non encore remis)`, '#,##0" FCFA"'],
    ["Total déclaré (Reçu + En attente)", g.total_declare, "Hors paiements refusés", '#,##0" FCFA"'],
    ["Montant des paiements refusés", caisseRefuse.total_fcfa, `${caisseRefuse.nb_versements} versements refusés (exclus des totaux encaissés)`, '#,##0" FCFA"'],
    ["Reste dû net à recouvrer", g.reste_du_net, `Reliquat abandonné (non dû) : ${fmt(g.total_non_du)}`, '#,##0" FCFA"'],
    ["Personnes soldées (5 000 FCFA)", g.nb_soldes_5000, `${fmtPct(g.nb_soldes_5000, g.total_inscrits)} des inscrits`, "#,##0"],
    ["Personnes à 1 FCFA", g.nb_1f, "Paiements symboliques à vérifier", "#,##0"],
    ["Personnes à 0 FCFA", g.nb_0f, "Aucun paiement déclaré", "#,##0"],
  ].forEach(([label, val, note, numFmt], idx) => {
    const r = ws1.addRow([label, val, note]);
    ws1.mergeCells(`C${r.number}:H${r.number}`);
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
  const sec2 = ws1.addRow(["2. RÉPARTITION PAR ORIGINE", "Inscrits", "Validés", "Attente", "Encaissé (reçu)", "En attente (dehors)", "Refusés", "Reste dû"]);
  styleHeaderRow(sec2, BRAND_MED);
  const oStart = sec2.number + 1;
  originRows.forEach((o, idx) => {
    const r = ws1.addRow([o.origine, o.nb_inscrits, o.valides, o.en_attente, o.total_recu, o.total_attente, o.total_refuse, o.reste_du]);
    r.eachCell((c, col) => {
      c.border = thinBorder;
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: idx % 2 === 0 ? "FFFFFFFF" : SLATE_BG } };
      c.alignment = { vertical: "middle", horizontal: col === 1 ? "left" : "right" };
      c.numFmt = col >= 5 ? '#,##0" FCFA"' : col >= 2 ? "#,##0" : "@";
    });
    r.getCell(1).font = { bold: true };
    if (o.total_refuse > 0) r.getCell(7).font = { color: { argb: "FFB91C1C" }, bold: true };
  });
  const oEnd = oStart + originRows.length - 1;
  const oTot = ws1.addRow([
    "TOTAL",
    { formula: `SUM(B${oStart}:B${oEnd})` },
    { formula: `SUM(C${oStart}:C${oEnd})` },
    { formula: `SUM(D${oStart}:D${oEnd})` },
    { formula: `SUM(E${oStart}:E${oEnd})` },
    { formula: `SUM(F${oStart}:F${oEnd})` },
    { formula: `SUM(G${oStart}:G${oEnd})` },
    { formula: `SUM(H${oStart}:H${oEnd})` },
  ]);
  oTot.eachCell((c, col) => {
    c.border = thinBorder;
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND_LIGHT } };
    c.font = { bold: true, color: { argb: BRAND_DARK } };
    c.alignment = { vertical: "middle", horizontal: col === 1 ? "left" : "right" };
    if (col >= 5) c.numFmt = '#,##0" FCFA"';
    else if (col >= 2) c.numFmt = "#,##0";
  });

  ws1.addRow([]);
  const sec3 = ws1.addRow(["3. ENCAISSEMENTS VALIDÉS PAR MODE DE PAIEMENT", "Nb versements", "Total encaissé", "Part (%)"]);
  ws1.mergeCells(`D${sec3.number}:H${sec3.number}`);
  styleHeaderRow(sec3, BRAND_MED);
  modeRows.forEach((m, idx) => {
    const r = ws1.addRow([m.mode, m.nb, m.total, caisseRecu.total_fcfa ? m.total / caisseRecu.total_fcfa : 0]);
    ws1.mergeCells(`D${r.number}:H${r.number}`);
    r.eachCell((c, col) => {
      c.border = thinBorder;
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: idx % 2 === 0 ? "FFFFFFFF" : SLATE_BG } };
      c.alignment = { vertical: "middle", horizontal: col === 1 ? "left" : "right" };
    });
    r.getCell(1).font = { bold: true };
    r.getCell(2).numFmt = "#,##0";
    r.getCell(3).numFmt = '#,##0" FCFA"';
    r.getCell(4).numFmt = "0.0%";
  });

  // --- Onglet 2 : Répartition par Montant ---
  const ws2 = wb.addWorksheet("Répartition par Montant");
  ws2.columns = [{ width: 22 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 14 }, { width: 22 }];
  ws2.mergeCells("A1:F1");
  const t2 = ws2.getCell("A1");
  t2.value = "NOMBRE DE PERSONNES PAR MONTANT EXACT PAYÉ (0 F à 5 000 F)";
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

  // --- Onglet 3 : Par Président & Situation des Dossiers ---
  const ws3 = wb.addWorksheet("Présidents & Situation");
  ws3.columns = [{ width: 28 }, { width: 20 }, { width: 10 }, { width: 10 }, { width: 10 }, { width: 10 }, { width: 16 }, { width: 16 }, { width: 16 }];
  ws3.mergeCells("A1:I1");
  const t3 = ws3.getCell("A1");
  t3.value = "DÉTAIL PAR PRÉSIDENT DE SECTION ET PRÉSENTIEL";
  t3.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND_DARK } };
  t3.font = { bold: true, size: 13, color: { argb: "FFFFFFFF" } };
  t3.alignment = { vertical: "middle", horizontal: "center" };
  ws3.getRow(1).height = 28;
  ws3.addRow([]);
  const h3 = ws3.addRow(["Origine / Président", "Zone", "Inscrits", "Validés", "À 1 F", "À 5 000 F", "Encaissé (reçu)", "Refusés", "Reste dû"]);
  styleHeaderRow(h3, BRAND_MED);
  const pStart = h3.number + 1;
  presidentRows.forEach((p, idx) => {
    const r = ws3.addRow([p.origine, p.zone, p.nb_inscrits, p.valides, p.nb_1f, p.nb_5000f, p.total_recu, p.total_refuse, p.reste_du]);
    r.eachCell((c, col) => {
      c.border = thinBorder;
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: p.is_presentiel ? "FFFEF3C7" : idx % 2 === 0 ? "FFFFFFFF" : SLATE_BG } };
      c.alignment = { vertical: "middle", horizontal: col <= 2 ? "left" : "right" };
      if (col >= 7) c.numFmt = '#,##0" FCFA"';
      else if (col >= 3) c.numFmt = "#,##0";
    });
    if (p.is_presentiel) r.getCell(1).font = { bold: true };
    if (p.total_refuse > 0) r.getCell(8).font = { color: { argb: "FFB91C1C" }, bold: true };
  });
  const pEnd = pStart + presidentRows.length - 1;
  const pTot = ws3.addRow(["TOTAL", "", { formula: `SUM(C${pStart}:C${pEnd})` }, { formula: `SUM(D${pStart}:D${pEnd})` }, { formula: `SUM(E${pStart}:E${pEnd})` }, { formula: `SUM(F${pStart}:F${pEnd})` }, { formula: `SUM(G${pStart}:G${pEnd})` }, { formula: `SUM(H${pStart}:H${pEnd})` }, { formula: `SUM(I${pStart}:I${pEnd})` }]);
  pTot.eachCell((c, col) => {
    c.border = thinBorder;
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND_LIGHT } };
    c.font = { bold: true, color: { argb: BRAND_DARK } };
    c.alignment = { vertical: "middle", horizontal: col <= 2 ? "left" : "right" };
    if (col >= 7) c.numFmt = '#,##0" FCFA"';
    else if (col >= 3) c.numFmt = "#,##0";
  });

  ws3.addRow([]);
  const shTitle = ws3.addRow(["SITUATION DES DOSSIERS (ÉTAT D'AVANCEMENT & PAIEMENT)"]);
  ws3.mergeCells(`A${shTitle.number}:G${shTitle.number}`);
  styleHeaderRow(shTitle, BRAND_DARK);

  const sh = ws3.addRow(["Canal d'inscription", "Situation du dossier", "État du paiement", "Nb dossiers", "Encaissé (reçu)", "En attente", "Reste dû"]);
  styleHeaderRow(sh, BRAND_MED);
  situationRows.forEach((s, idx) => {
    const r = ws3.addRow([s.canal, s.situation, s.etat, s.nb, s.total_recu, s.total_attente, s.reste_du]);
    r.eachCell((c, col) => {
      c.border = thinBorder;
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: idx % 2 === 0 ? "FFFFFFFF" : SLATE_BG } };
      c.alignment = { vertical: "middle", horizontal: col <= 3 ? "left" : "right" };
      if (col >= 5) c.numFmt = '#,##0" FCFA"';
      else if (col === 4) c.numFmt = "#,##0";
    });
  });

  return wb.xlsx.writeBuffer();
}

export async function buildFinanceStatsPdfDoc(data) {
  const { jsPDF } = await import("jspdf");
  const { g, originRows, amountRows, presidentRows, situationRows, modeRows, caisseRecu, caisseAttente, caisseRefuse } = computeFinanceStats(data);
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
    pdf.text("SEFIMAP • Rapport statistique pour la Cellule Finance (montants refusés isolés)", M, H - 5.5);
    pdf.text(`Page ${pageNo} / ${totalPages}`, W - M, H - 5.5, { align: "right" });
  };
  const drawSectionTitle = (text, y) => {
    pdf.setFillColor(236, 253, 245);
    pdf.rect(M, y, W - 2 * M, 7, "F");
    pdf.setFillColor(4, 120, 87);
    pdf.rect(M, y, 2.2, 7, "F");
    pdf.setTextColor(6, 78, 59);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9.2);
    pdf.text(text, M + 5, y + 4.8);
    return y + 9.5;
  };
  const drawTable = (headers, rows, colWidths, aligns, startY, opts = {}) => {
    const rowH = opts.rowH || 6.3;
    const fontSize = opts.fontSize || 7.6;
    const headerH = opts.headerH || 7;
    let y = startY;
    pdf.setFillColor(4, 120, 87);
    pdf.rect(M, y, W - 2 * M, headerH, "F");
    pdf.setTextColor(255, 255, 255);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(fontSize);
    let x = M;
    headers.forEach((h, i) => {
      const tx = aligns[i] === "right" ? x + colWidths[i] - 1.8 : aligns[i] === "center" ? x + colWidths[i] / 2 : x + 1.8;
      pdf.text(String(h), tx, y + headerH / 2 + 1.1, { align: aligns[i] === "left" ? "left" : aligns[i] });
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
      x = M;
      r.forEach((val, i) => {
        const isRedCol = opts.redCol === i && !isTotal && val !== "0 FCFA";
        if (isRedCol) pdf.setTextColor(185, 28, 28);
        else pdf.setTextColor(isTotal ? 6 : 30, isTotal ? 78 : 41, isTotal ? 59 : 59);
        const tx = aligns[i] === "right" ? x + colWidths[i] - 1.8 : aligns[i] === "center" ? x + colWidths[i] / 2 : x + 1.8;
        pdf.text(String(val), tx, y + rowH / 2 + 1.1, { align: aligns[i] === "left" ? "left" : aligns[i] });
        x += colWidths[i];
      });
      y += rowH;
    });
    return y;
  };

  // --- PAGE 1 ---
  drawHeader("SEFIMAP — Rapport Statistique Finance", "Synthèse des inscriptions, caisse réelle et répartition par montant payé");
  let y = 29;
  const cards = [
    { label: "TOTAL INSCRITS", val: fmtNum(g.total_inscrits), sub: `${g.valides} validés • ${g.en_attente} en attente • ${g.pepinieres} pép.`, accent: [6, 78, 59] },
    { label: "ENCAISSÉ EN CAISSE", val: fmt(caisseRecu.total_fcfa), sub: `${caisseRecu.nb_versements} versements validés (${fmtPct(caisseRecu.total_fcfa, g.total_attendu)})`, accent: [5, 150, 105] },
    { label: "EN ATTENTE (DEHORS)", val: fmt(caisseAttente.total_fcfa), sub: `${caisseAttente.nb_versements} versements à recevoir des présidents`, accent: [217, 119, 6] },
    { label: "TOTAL DÉCLARÉ NET", val: fmt(g.total_declare), sub: "Encaissé + En attente (hors refusés)", accent: [4, 120, 87] },
    { label: "PAIEMENTS REFUSÉS", val: fmt(caisseRefuse.total_fcfa), sub: `${caisseRefuse.nb_versements} versements refusés (exclus de la caisse)`, accent: [220, 38, 38] },
    { label: "RESTE DÛ À RECOUVRER", val: fmt(g.reste_du_net), sub: `Attendu : ${fmt(g.total_attendu)}`, accent: [51, 65, 85] },
  ];
  const cardGap = 4;
  const cardW = (W - 2 * M - 2 * cardGap) / 3;
  const cardH = 18.5;
  cards.forEach((c, idx) => {
    const cx = M + (idx % 3) * (cardW + cardGap);
    const cy = y + Math.floor(idx / 3) * (cardH + 3.2);
    pdf.setFillColor(248, 250, 252);
    pdf.setDrawColor(203, 213, 225);
    pdf.roundedRect(cx, cy, cardW, cardH, 1.5, 1.5, "FD");
    pdf.setFillColor(...c.accent);
    pdf.rect(cx, cy, cardW, 2, "F");
    pdf.setTextColor(100, 116, 139);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(6.8);
    pdf.text(c.label, cx + 3.2, cy + 6.2);
    pdf.setTextColor(15, 23, 42);
    pdf.setFontSize(11.5);
    pdf.text(c.val, cx + 3.2, cy + 12);
    pdf.setTextColor(71, 85, 105);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(6.4);
    pdf.text(c.sub, cx + 3.2, cy + 16.3);
  });

  y += 2 * cardH + 9;
  y = drawSectionTitle("1. RÉPARTITION PAR ORIGINE (HORS REFUSÉS EN CAISSE, REFUSÉS ISOLÉS EN COLONNE DÉDIÉE)", y);
  y = drawTable(
    ["Origine", "Inscr.", "Valid.", "Att.", "Encaissé (reçu)", "En attente", "Refusés", "Reste dû"],
    [
      ...originRows.map((o) => [
        o.origine, fmtNum(o.nb_inscrits), fmtNum(o.valides), fmtNum(o.en_attente),
        fmt(o.total_recu), fmt(o.total_attente), fmt(o.total_refuse), fmt(o.reste_du),
      ]),
      [
        "TOTAL", fmtNum(g.total_inscrits), fmtNum(g.valides), fmtNum(g.en_attente),
        fmt(g.total_recu), fmt(g.total_attente_dehors), fmt(g.total_refuse), fmt(g.reste_du_net),
      ],
    ],
    [40, 12, 12, 11, 31, 26, 26, 28],
    ["left", "right", "right", "right", "right", "right", "right", "right"],
    y,
    { boldLast: true, rowH: 6.8, fontSize: 7.2, redCol: 6 }
  );

  y += 7;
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
    { boldLast: true, rowH: 6.1, highlightRow: (r) => r[0] === "1 FCFA" }
  );

  y += 7;
  y = drawSectionTitle("3. ENCAISSEMENTS VALIDÉS PAR MODE DE PAIEMENT", y);
  y = drawTable(
    ["Mode de paiement", "Nb versements", "Total encaissé (FCFA)", "Part des encaissements"],
    [
      ...modeRows.map((m) => [m.mode, fmtNum(m.nb), fmt(m.total), fmtPct(m.total, caisseRecu.total_fcfa)]),
      ["TOTAL ENCAISSÉ EN CAISSE", fmtNum(caisseRecu.nb_versements), fmt(caisseRecu.total_fcfa), "100,0 %"],
    ],
    [60, 32, 50, 44],
    ["left", "right", "right", "right"],
    y,
    { boldLast: true, rowH: 6.4 }
  );

  y += 6;
  pdf.setFillColor(255, 251, 235);
  pdf.setDrawColor(217, 119, 6);
  pdf.roundedRect(M, y, W - 2 * M, 16, 1.5, 1.5, "FD");
  pdf.setTextColor(146, 64, 14);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.2);
  pdf.text("Points clés à retenir :", M + 4, y + 5.2);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.8);
  pdf.setTextColor(120, 53, 15);
  pdf.text(`• Concordance caisse : Encaissé (${fmt(caisseRecu.total_fcfa)}) + En attente (${fmt(caisseAttente.total_fcfa)}) = Total déclaré (${fmt(g.total_declare)}).`, M + 4, y + 9.8);
  pdf.text(`• ${g.nb_1f} personnes à 1 FCFA (guichet) • ${g.nb_0f} personnes à 0 FCFA (en attente) • ${caisseRefuse.nb_versements} paiements refusés (${fmt(caisseRefuse.total_fcfa)}) exclus.`, M + 4, y + 14);
  drawFooter(1, 2);

  // --- PAGE 2 ---
  pdf.addPage();
  drawHeader("SEFIMAP — Détail par Président & Situation des Dossiers", "Suivi clair par section et état réel d'avancement des paiements");
  let y2 = 29;
  y2 = drawSectionTitle("4. DÉTAIL PAR PRÉSIDENT DE SECTION (ET PRÉSENTIEL)", y2);
  y2 = drawTable(
    ["Origine / Président", "Total", "Valid.", "1 F", "5 000 F", "Encaissé", "Refusés", "Reste dû"],
    [
      ...presidentRows.map((p) => [
        p.origine.length > 26 ? `${p.origine.slice(0, 25)}…` : p.origine,
        fmtNum(p.nb_inscrits), fmtNum(p.valides), fmtNum(p.nb_1f), fmtNum(p.nb_5000f),
        fmt(p.total_recu), fmt(p.total_refuse), fmt(p.reste_du),
      ]),
      [
        "TOTAL", fmtNum(g.total_inscrits), fmtNum(g.valides), fmtNum(g.nb_1f), fmtNum(g.nb_soldes_5000),
        fmt(g.total_recu), fmt(g.total_refuse), fmt(g.reste_du_net),
      ],
    ],
    [48, 12, 12, 10, 15, 31, 28, 30],
    ["left", "right", "right", "right", "right", "right", "right", "right"],
    y2,
    { boldLast: true, rowH: 6.5, fontSize: 7.3, redCol: 6 }
  );

  y2 += 9;
  y2 = drawSectionTitle("5. SITUATION DES DOSSIERS (ÉTAT D'AVANCEMENT ET PAIEMENT)", y2);
  y2 = drawTable(
    ["Canal d'inscription", "Situation du dossier", "État paiement", "Nb", "Encaissé", "En attente", "Reste dû"],
    [
      ...situationRows.map((s) => [
        s.canal, s.situation, s.etat, fmtNum(s.nb),
        fmt(s.total_recu), fmt(s.total_attente), fmt(s.reste_du),
      ]),
      [
        "TOTAL", "", "", fmtNum(g.total_inscrits),
        fmt(g.total_recu), fmt(g.total_attente_dehors), fmt(g.reste_du_net),
      ],
    ],
    [31, 47, 28, 11, 25, 22, 22],
    ["left", "left", "left", "right", "right", "right", "right"],
    y2,
    { boldLast: true, rowH: 6.5, fontSize: 7.1 }
  );

  y2 += 9;
  y2 = drawSectionTitle("6. EXPLICATION DES COLONNES (POUR LECTURE RAPIDE)", y2);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(51, 65, 85);
  [
    "• Encaissé (reçu) : argent effectivement reçu et validé dans la caisse de la Cellule Finance.",
    "• En attente (dehors) : argent déclaré collecté par un président de section, pas encore remis physiquement en caisse.",
    "• Refusés : versements rejetés en caisse (absent, erreur de saisie, doublon) — totalement exclus des montants encaissés.",
    "• Reste dû : montant restant à payer pour atteindre les 5 000 FCFA de référence par inscrit.",
    "• Préinscrit (à compléter au Secrétariat) : participant déjà encaissé au guichet Finance, en attente de fiche complète au Secrétariat.",
  ].forEach((line) => {
    pdf.text(line, M, y2);
    y2 += 5.2;
  });

  drawFooter(2, 2);
  return pdf;
}

export async function exportFinanceStatsExcel(data) {
  const buffer = await buildFinanceStatsWorkbookBuffer(data);
  const now = new Date();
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
  const pdf = await buildFinanceStatsPdfDoc(data);
  const now = new Date();
  pdf.save(`rapport_statistique_finance_${now.toISOString().slice(0, 10)}.pdf`);
}
