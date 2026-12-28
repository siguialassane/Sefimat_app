import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { presidentRegistrationWithPaymentSchema as schema } from '../src/lib/presidentRegistration.js';
import { buildFinanceRows, createFinanceWorkbook, loadFinanceRegister, FINANCE_HEADERS } from '../src/lib/financeRegister.js';
const person = { nom:'KONE', prenom:'Awa', age:'12', nomParent:'KONE', numeroParent:'0102030405', sexe:'', niveauEtude:'', modePaiement:'especes' };
for (const amount of ['', undefined, '0', '-1', '5001', '1.5']) assert.equal(schema.safeParse({...person,montantPaye:amount}).success, false, `Montant invalide ${amount}`);
for (const amount of ['1','1200','5000']) assert.equal(schema.safeParse({...person,montantPaye:amount}).success, true);
let data = { inscriptions: [{id:'1', nom:'KONE', prenom:'Awa', reference_id:'ABC-001', sexe:'femme', montant_valide:1200, lieu_habitation:'Abidjan', numero_parent:'0102030405', verification_finance:true, code_finance:'104'}, {id:'2', nom:'TRAORE', prenom:'Ali', reference_id:'ABC-002', montant_valide:0, verification_finance:false}], paiements: [{id:'1', inscription_id:'1', statut:'validé', mode_paiement:'especes', date_paiement:'2026-12-01T12:00:00Z'}, {id:'2', inscription_id:'1', statut:'attente', mode_paiement:'virement'}] };
const client = { from(table) { return { select() { return { order() { return { range(start,end) { return Promise.resolve({data:data[table].slice(start,end+1),error:null}); } }; } }; } }; } };
let rows = await loadFinanceRegister(client);
assert.deepEqual(rows[0], ['01/12/2026','KONE','Awa','ABC-001','Femme',5000,1200,3800,'Espèces','Non soldé','Abidjan','0102030405','','OK','104']);
assert.equal(rows[1][13], '');
assert.equal(rows[1][14], '');
assert.equal(rows.length, 2); assert.equal(rows[1][7],5000); assert.equal(rows[1][9],'Non soldé');
data.inscriptions[0].montant_valide=5000; data.inscriptions[0].nom='KONE MODIFIÉ'; data.inscriptions.push({id:'3',nom:'NOUVEAU',montant_valide:0});
rows = await loadFinanceRegister(client);
assert.equal(rows.length,3); assert.equal(rows[0][1],'KONE MODIFIÉ'); assert.equal(rows[0][7],0); assert.equal(rows[0][9],'Soldé');
const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await createFinanceWorkbook(rows)); const sheet=wb.getWorksheet('Séminaristes');
assert.deepEqual(sheet.getRow(3).values.slice(1), FINANCE_HEADERS); assert.equal(sheet.getCell('D4').value,'ABC-001'); assert.equal(sheet.getCell('F4').value,5000); assert.equal(sheet.getCell('G4').value,5000); assert.equal(sheet.getCell('H4').value,0); assert.equal(sheet.getCell('J4').value,'Soldé'); assert.equal(sheet.getCell('M4').value,''); assert.equal(sheet.getCell('N4').value,'OK'); assert.equal(sheet.getCell('O4').value,'104'); assert.equal(sheet.columnCount,15);
const many = Array.from({length:1001},(_,n)=>({id:String(n),nom:'TEST',montant_valide:0})); data={inscriptions:many,paiements:[]}; assert.equal((await loadFinanceRegister(client)).length,1001);
assert.throws(()=>buildFinanceRows(null, []));
// Exclusion des dossiers rejetés et des paiements refusés
const filteredRows = buildFinanceRows(
  [
    { id: 'ok', nom: 'VALIDE', montant_valide: 3000, statut: 'valide' },
    { id: 'rej1', nom: 'REJETE1', montant_valide: 5000, statut: 'rejete' },
    { id: 'rej2', nom: 'REJETE2', montant_valide: 5000, statut_workflow: 'finance_rejected' },
    { id: 'rej3', nom: 'REJETE3', montant_valide: 5000, statut_paiement: 'refuse' },
  ],
  [
    { id: 'p1', inscription_id: 'ok', statut: 'validé', mode_paiement: 'especes', date_paiement: '2026-12-01T12:00:00Z' },
    { id: 'p2', inscription_id: 'ok', statut: 'refuse', mode_paiement: 'virement', date_paiement: '2026-12-02T12:00:00Z' },
  ]
);
assert.equal(filteredRows.length, 1);
assert.equal(filteredRows[0][1], 'VALIDE');
assert.equal(filteredRows[0][8], 'Espèces');
console.log('Montants obligatoires, export complet actualisé, pagination et fichier Excel : OK');

