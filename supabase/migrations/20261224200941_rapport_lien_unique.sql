create or replace function public.rapport_acces(action text, numero text, secret text default '', invitation_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c private.rapport_cellules; token uuid;
begin
 select * into c from private.rapport_cellules where telephone=numero for update;
 if not found then return jsonb_build_object('erreur','Accès non reconnu.'); end if;
 if action='identifier' then
   return jsonb_build_object('nom',c.responsable,'cellule',c.cellule,'active',c.mot_de_passe is not null);
 elsif action='activer' then
   if c.mot_de_passe is not null then
     return jsonb_build_object('erreur','Ce compte possède déjà un mot de passe. Connectez-vous.');
   end if;
   if secret is null or length(secret)<8 or octet_length(secret)>72 then
     return jsonb_build_object('erreur','Choisissez un mot de passe de 8 caractères minimum et de 72 octets maximum.');
   end if;
   update private.rapport_cellules set mot_de_passe=extensions.crypt(secret,extensions.gen_salt('bf',10)), invitation=null where id=c.id;
 elsif action='connexion' then
   if c.echecs>=8 and c.dernier_echec>now()-interval '15 minutes' then return jsonb_build_object('erreur','Réessayez dans 15 minutes.'); end if;
   if c.mot_de_passe is null or secret is null or octet_length(secret)>72 or extensions.crypt(secret,c.mot_de_passe) is distinct from c.mot_de_passe then
     update private.rapport_cellules set echecs=case when dernier_echec>now()-interval '15 minutes' then echecs+1 else 1 end, dernier_echec=now() where id=c.id;
     return jsonb_build_object('erreur','Accès non reconnu.');
   end if;
 else raise exception 'Action inconnue'; end if;
 update private.rapport_cellules set echecs=0 where id=c.id;
 delete from private.rapport_sessions where expiration<now();
 insert into private.rapport_sessions(cellule) values(c.id) returning jeton into token;
 return jsonb_build_object('jeton',token);
end $$;
