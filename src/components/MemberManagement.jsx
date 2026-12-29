import { useBadgeSheets } from "@/hooks/useBadgeSheets";
import { BadgeLots, BadgeProgress } from "@/components/BadgeLots";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, Copy, Download, RefreshCw, Trash2 } from "lucide-react";
import { supabase as memberClient, SUPABASE_SCHEMA } from "@/lib/supabase";
import { GuestBadge } from "@/components/GuestBadge";
import { GUEST_BADGES } from "@/lib/guestBadges";
import { MemberBadge } from "@/components/MemberBadge";
import { A6_HEIGHT, A6_WIDTH, groupBadgeMembers, memberGroupName } from "@/lib/memberBadgeBatches";
import { COMMISSIONS } from "@/lib/commissions";
import { fetchAllMembers, makeMembersPdf, findPossibleDuplicates } from "@/lib/membersPdf";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { notify } from "@/components/ui/toast";
import { useAuth } from "@/contexts";

export function MemberManagement({ guests = false }) {
    const { table, bucket, registrationPath } = guests ? GUEST_BADGES : {
        table: "membres_organisation", bucket: "photos-membres", registrationPath: "/inscription-membre",
    };
    const Badge = guests ? GuestBadge : MemberBadge;
    const groupName = guests ? (guest) => guest.fonction : memberGroupName;
    const { userRole } = useAuth();
    const canDelete = userRole === "manager" || userRole === "secretaire";
    const [members, setMembers] = useState([]);
    const [selected, setSelected] = useState(null);
    const [search, setSearch] = useState("");
    const [busy, setBusy] = useState(false);
    const [exporting, setExporting] = useState(false);
    const badgeRef = useRef(null);
    const { portal, progress, downloadBatch, completed: completedLots } = useBadgeSheets(Badge, setBusy);
    const siteOrigin = import.meta.env.VITE_PUBLIC_SITE_URL ||
        (["localhost", "127.0.0.1", "::1"].includes(window.location.hostname)
            ? "https://sefimat-app.vercel.app" : window.location.origin);
    const registrationLink = `${siteOrigin.replace(/\/$/, "")}${registrationPath}`;

    const load = useCallback(async (forceSigned = false) => {
        let rows;
        try { rows = await fetchAllMembers(memberClient, "*", table); }
        catch (error) { notify.error(error.message, { title: "Chargement impossible" }); return; }
        rows.sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
        const paths = rows.map((item) => {
            if (guests) return item.photo_path;
            try { return decodeURIComponent(new URL(item.photo_url).pathname.split("/").pop()); }
            catch { return ""; }
        });
        const validPaths = paths.filter(Boolean);

        // Réutiliser les URLs signées en cache (12 h) pour éviter de casser le cache navigateur à chaque chargement
        const cacheKey = `sefimap-signed-urls-${bucket}`;
        let cachedMap = {};
        if (!forceSigned) {
            try {
                const raw = sessionStorage.getItem(cacheKey);
                if (raw) {
                    const parsed = JSON.parse(raw);
                    if (parsed?.expiresAt && parsed.expiresAt > Date.now() && parsed.urls) {
                        cachedMap = parsed.urls;
                    }
                }
            } catch { /* ignore */ }
        }
        const missingPaths = validPaths.filter((p) => !cachedMap[p]);
        const signedByPath = new Map(Object.entries(cachedMap));

        if (missingPaths.length > 0) {
            const { data: signedPhotos, error: photoError } = await memberClient.storage
                .from(bucket)
                .createSignedUrls(missingPaths, 86400);
            if (photoError) notify.error("Les photos n'ont pas pu être chargées.");
            for (const photo of signedPhotos || []) {
                if (photo?.path && photo?.signedUrl) {
                    signedByPath.set(photo.path, photo.signedUrl);
                }
            }
            try {
                sessionStorage.setItem(cacheKey, JSON.stringify({
                    expiresAt: Date.now() + 12 * 60 * 60 * 1000,
                    urls: Object.fromEntries(signedByPath),
                }));
            } catch { /* quota */ }
        }

        const membersWithPhotos = rows.map((item, index) => ({ ...item, photo_path: paths[index], photo_url: signedByPath.get(paths[index]) || "" }));
        setMembers(membersWithPhotos);
        setSelected((old) => membersWithPhotos.find((item) => item.id === old?.id) || membersWithPhotos[0] || null);
    }, [table, bucket, guests]);

    useEffect(() => {
        const initialLoad = setTimeout(() => load(false), 0);
        let debounceTimer = null;
        const channel = memberClient.channel(table)
            .on("postgres_changes", { event: "*", schema: SUPABASE_SCHEMA, table }, () => {
                if (debounceTimer) clearTimeout(debounceTimer);
                debounceTimer = setTimeout(() => load(false), 1200);
            })
            .subscribe();
        return () => {
            clearTimeout(initialLoad);
            if (debounceTimer) clearTimeout(debounceTimer);
            memberClient.removeChannel(channel);
        };
    }, [load, table]);

    const remove = async (member) => {
        if (!window.confirm(`Supprimer l'inscription de ${member.nom} ${member.prenom} ?`)) return;
        setBusy(true);
        const { error, data } = await memberClient.from(table).delete().eq("id", member.id).select("id");
        if (error || !data?.length) notify.error(error?.message || "Suppression non autorisée.");
        else {
            const { error: photoError } = member.photo_path
                ? await memberClient.storage.from(bucket).remove([member.photo_path])
                : { error: null };
            if (photoError) notify.warning("Inscription supprimée, mais la photo n'a pas pu être supprimée du stockage.");
            else notify.success("Inscription et photo supprimées.");
            await load();
        }
        setBusy(false);
    };
    const download = async () => {
        if (!badgeRef.current || !selected) return;
        setBusy(true);
        try {
            const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas"), import("jspdf")]);
            const canvas = await html2canvas(badgeRef.current, { scale: 3, useCORS: true, backgroundColor: "#ffffff" });
            const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: guests ? "a4" : "a6" });
            pdf.addImage(canvas.toDataURL("image/jpeg", 0.95), "JPEG", 0, 0, A6_WIDTH, A6_HEIGHT);
            pdf.save(`badge-${guests ? "invite" : "membre"}-${selected.nom}-${selected.prenom}.pdf`);
        } catch (error) { notify.error(error.message || "Impossible de générer le badge."); }
        finally { setBusy(false); }
    };
    const downloadMembers = async () => {
        setExporting(true);
        try {
            const rows = await fetchAllMembers(memberClient);
            const pdf = await makeMembersPdf(rows);
            pdf.save(`membres-et-recapitulatif-${new Date().toISOString().slice(0, 10)}.pdf`);
            notify.success(`${rows.length} membre(s) inclus dans la liste complète.`, { title: "PDF téléchargé" });
        } catch (error) { notify.error(error.message || "Veuillez réessayer.", { title: "Téléchargement impossible" }); }
        finally { setExporting(false); }
    };
    const copyLink = async () => {
        try { await navigator.clipboard.writeText(registrationLink); notify.success("Lien copié."); }
        catch { notify.error("Impossible de copier le lien. Sélectionnez-le pour le copier."); }
    };
    const duplicates = findPossibleDuplicates(members);
    const filtered = members.filter((member) => `${member.nom} ${member.prenom} ${groupName(member)}`.toLowerCase().includes(search.toLowerCase()));

    const allGroups = groupBadgeMembers(members, groupName);
    const visibleIds = new Set(filtered.map(({ id }) => id));
    const visibleGroups = allGroups.filter((group) => group.rows.some(({ id }) => visibleIds.has(id)));

    const commissionCounts = members.reduce((counts, member) => {
        const name = member.commission || "Non renseignée";
        counts.set(name, (counts.get(name) || 0) + 1);
        return counts;
    }, new Map());
    const commissionStats = [
        ...COMMISSIONS.map((commission) => ({ ...commission, count: commissionCounts.get(commission.nom) || 0 })),
        ...[...commissionCounts.entries()]
            .filter(([name]) => !COMMISSIONS.some((commission) => commission.nom === name))
            .map(([nom, count]) => ({ nom, count, couleur: "#64748b" })),
    ];

    return (
        <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="text-2xl font-bold text-text-main dark:text-white">{guests ? "Badges des invités" : "Badges des membres"}</h2><p className="text-sm text-text-secondary mt-1">{guests ? "Partagez le lien d’inscription pour préparer les badges par fonction." : "Partagez le lien d’inscription, puis préparez les badges des commissions."}</p></div>{!guests && <Button onClick={downloadMembers} disabled={exporting} className="gap-2"><Download className="h-4 w-4" />{exporting ? "Préparation du PDF…" : "Télécharger la liste complète (PDF)"}</Button>}</div>
            <Card className="p-4 flex flex-col sm:flex-row gap-3 items-start sm:items-center"><Input readOnly value={registrationLink} aria-label={guests ? "Lien d’inscription des invités" : "Lien d’inscription des membres"} /><Button variant="outline" onClick={copyLink} className="gap-2 shrink-0"><Copy className="h-4 w-4" /> Copier le lien</Button></Card>
            {!guests && <Card className="p-5">
                <details className="group">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 [&::-webkit-details-marker]:hidden">
                        <div>
                            <h3 className="font-semibold text-text-main dark:text-white">Membres par commission</h3>
                            <p className="text-sm text-text-secondary mt-1">Répartition de tous les membres inscrits</p>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                            <span className="text-sm font-semibold text-text-secondary">{members.length} membre{members.length !== 1 ? "s" : ""} au total</span>
                            <ChevronDown className="h-5 w-5 text-text-secondary transition-transform group-open:rotate-180" aria-hidden="true" />
                        </div>
                    </summary>
                    <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                        {commissionStats.map((commission) => (
                            <div key={commission.nom} className="flex items-center gap-3 rounded-lg border border-border-light dark:border-border-dark px-3 py-2.5">
                                <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: commission.couleur }} aria-hidden="true" />
                                <span className="text-sm text-text-main dark:text-white flex-1 min-w-0">{commission.nom}</span>
                                <span className="text-sm font-bold text-text-main dark:text-white tabular-nums">{commission.count}</span>
                            </div>
                        ))}
                    </div>
                </details>
            </Card>}
            {portal}
            {
                <div className="grid lg:grid-cols-2 gap-6">
                    <Card className="overflow-hidden">
                        <div className="p-4 space-y-3">
                            <div className="flex items-center justify-between">
                                <h3 className="font-semibold">{guests ? "Invités" : "Membres"} ({filtered.length})</h3>
                                <Button variant="outline" size="sm" onClick={load} disabled={busy} aria-label="Actualiser la liste"><RefreshCw className="h-4 w-4" /></Button>
                            </div>
                            <Input placeholder={guests ? "Rechercher un invité ou une fonction" : "Rechercher un membre ou une commission"} disabled={busy} value={search} onChange={(e) => setSearch(e.target.value)} />
                            <p className="text-xs text-text-secondary">PDF A4 : 4 badges A6 par page. Imprimez à 100 % (taille réelle). Les lots incluent {guests ? "tous les invités de la fonction" : "tous les membres de la commission"}.</p>
                        </div>
                        <BadgeProgress progress={progress} />
                        <div className="divide-y divide-border-light dark:divide-border-dark max-h-[600px] overflow-y-auto">
                            {visibleGroups.length === 0 && <p className="p-5 text-text-secondary text-sm">{guests ? "Aucun invité trouvé." : "Aucun membre trouvé."}</p>}
                            {visibleGroups.map((group) => {
                                return <section key={group.name}>
                                    <BadgeLots group={group} busy={busy} completedLots={completedLots}
                                        downloadBatch={(g, lot) => downloadBatch(g, lot, guests ? "invites-" : "")} />
                                    {group.rows.filter(({ id }) => visibleIds.has(id)).map((member) => <div key={member.id} className="p-4 flex items-center gap-3 border-t border-border-light dark:border-border-dark">
                                        <button type="button" onClick={() => setSelected(member)} disabled={busy} className="flex items-center gap-3 text-left flex-1 min-w-0">
                                            {member.photo_url ? <img src={member.photo_url} alt="" loading="lazy" className="h-11 w-11 rounded-full object-cover bg-gray-100" /> : <span className="h-11 w-11 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center shrink-0">{member.nom?.charAt(0)}</span>}
                                            <span className="min-w-0"><span className="block font-semibold truncate">{member.nom} {member.prenom}</span><span className="block text-xs text-text-secondary truncate">{groupName(member)}</span>{duplicates.has(member.id) && <span className="mt-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">Doublon possible</span>}</span>
                                        </button>
                                        {canDelete && <Button variant="outline" size="sm" onClick={() => remove(member)} disabled={busy} aria-label={`Supprimer ${member.nom} ${member.prenom}`}><Trash2 className="h-4 w-4 text-red-600" /></Button>}
                                    </div>)}
                                </section>;
                            })}
                        </div>
                    </Card>
                    <Card className="p-5"><h3 className="font-semibold mb-4">Prévisualisation</h3>{selected ? <><div className="overflow-x-auto"><Badge member={selected} badgeRef={badgeRef} /></div><div className="text-sm text-text-secondary mt-4 space-y-1"><p>{selected.telephone}</p><p>{selected.email}</p></div><Button className="mt-4 gap-2" onClick={download} disabled={busy}><Download className="h-4 w-4" /> Télécharger le badge PDF</Button></> : <p className="text-text-secondary">Sélectionnez une personne pour voir son badge.</p>}</Card>
                </div>
            }
        </div>
    );
}
