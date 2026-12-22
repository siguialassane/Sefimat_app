// Serveur temporaire en mémoire pour tester le parcours sans toucher aux vraies données.
import http from 'node:http';
const host='127.0.0.1', port=54389;
const section={id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',nom_complet:'Président test',zone:'Section test',lien_unique:'SECTIONTEST'};
const profile={user_id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',nom:'Test',prenom:'Scientifique',telephone:'2250100000000',role:process.env.MOCK_ROLE || 'scientifique',statut:'actif'};
const user={id:profile.user_id,phone:profile.telephone,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}};
const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
const access=`${encode({alg:'none',typ:'JWT'})}.${encode({sub:user.id,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600,session_id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'})}.test`;
const session={access_token:access,refresh_token:'mock-refresh',token_type:'bearer',expires_in:3600,user};
let records=process.env.MOCK_ROLE === 'financier' ? [{id:'dddddddd-dddd-4ddd-8ddd-dddddddddddd',nom:'TEST',prenom:'Séminariste',reference_id:'SEFI-TEST',sexe:'femme',montant_valide:1200,montant_total_paye:1200,lieu_habitation:'Abidjan',numero_parent:'0102030405',created_at:'2026-12-01T10:00:00Z',created_by:'president',chef_quartier_id:section.id}] : [];
const send=(res,status,body,headers={})=>{res.writeHead(status,{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS','content-type':'application/json',...headers});res.end(JSON.stringify(body));};
http.createServer(async(req,res)=>{
 if(req.method==='OPTIONS') return send(res,200,{});
 const url=new URL(req.url,`http://${host}:${port}`);
 if(url.pathname.startsWith('/storage/v1/object/photos-participants/') && req.method==='POST') { for await (const chunk of req) { void chunk; } return send(res,200,{Key:url.pathname.slice('/storage/v1/object/'.length),Id:'mock-photo'}); }
 let raw='';for await(const chunk of req) raw+=chunk;let body={};try{body=raw?JSON.parse(raw):{}}catch{ return send(res,400,{message:'JSON invalide'}); }
 if(url.pathname==='/auth/v1/token')return send(res,200,session);
 if(url.pathname==='/auth/v1/user')return send(res,200,user);
 if(url.pathname==='/auth/v1/logout')return send(res,200,{});
 if(url.pathname==='/rest/v1/comptes_bureau')return send(res,200,req.headers.accept?.includes('object')?profile:[profile]);
 if(url.pathname==='/rest/v1/chefs_quartier')return send(res,200,[section]);
 if(url.pathname==='/rest/v1/rpc/inscrire_section'){
   const p=body.p_data||{};if(req.headers['x-section-token']!=='SECTIONTEST'||!p.nom||!p.prenom||!p.age||!p.nom_parent||!p.numero_parent)return send(res,400,{message:'Données obligatoires manquantes'});
   const id='dddddddd-dddd-4ddd-8ddd-dddddddddddd'; records=[{...p,id,chef_quartier_id:section.id,chef_quartier:section,created_by:'president',workflow_status:'pending_finance',dossier_complet:true,a_completer_scientifique:true,statut:'en_attente',reference_id:'SEFI-TEST',montant_total_paye:p.montant_paye||0}];return send(res,200,{id});
 }
 if(url.pathname==='/rest/v1/rpc/completer_dossier_scientifique'){
   if(!records.length||body.p_id!==records[0].id)return send(res,404,{message:'Dossier introuvable'});
   records[0]={...records[0],...body.p_data,a_completer_scientifique:!body.p_data.completion_scientifique};return send(res,200,{completion_scientifique:!!body.p_data.completion_scientifique});
 }
 if(url.pathname==='/rest/v1/inscriptions')return send(res,200,records);
 if(url.pathname==='/rest/v1/paiements' && process.env.MOCK_ROLE === 'financier')return send(res,200,[{id:'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',inscription_id:records[0].id,statut:'validé',montant:1200,mode_paiement:'especes',date_paiement:'2026-12-01T12:00:00Z'}]);
 if(url.pathname.startsWith('/rest/v1/'))return send(res,200,[]);
 return send(res,404,{message:'Non trouvé'});
}).listen(port,host,()=>console.log(`Serveur de test local prêt sur ${port}`));
