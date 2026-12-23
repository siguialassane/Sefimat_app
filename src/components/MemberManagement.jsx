import { createPortal, flushSync } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, Copy, Download, RefreshCw, Trash2 } from "lucide-react";
import { supabase as memberClient } from "@/lib/supabase";
import { GuestBadge } from "@/components/GuestBadge";
import { GUEST_BADGES } from "@/lib/guestBadges";
import { MemberBadge } from "@/components/MemberBadge";
import { A6_HEIGHT, A6_WIDTH, BADGES_PER_BATCH, badgeSlot, groupBadgeMembers, memberGroupName } from "@/lib/memberBadgeBatches";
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
    const batchBadgeRef = useRef(null);
    const batchRunning = useRef(false);
    const [batchMember, setBatchMember] = useState(null);
    const [batchTarget, setBatchTarget] = useState(null);
    const [batchProgress, setBatchProgress] = useState(null);
    const [completedLots, setCompletedLots] = useState({});
    const siteOrigin = import.meta.env.VITE_PUBLIC_SITE_URL ||
        (["localhost", "127.0.0.1", "::1"].includes(window.location.hostname)
            ? "https://sefimat-app.vercel.app" : window.location.origin);
    const registrationLink = `${siteOrigin.replace(/\/$/, "")}${registrationPath}`;

    const load = async () => {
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
        const { data: signedPhotos, error: photoError } = validPaths.length
            ? await memberClient.storage.from(bucket).createSignedUrls(validPaths, 3600)
            : { data: [] };
        if (photoError) notify.error("Les photos n'ont pas pu être chargées.");
        const signedByPath = new Map((signedPhotos || []).map((photo) => [photo.path, photo.signedUrl]));
        const membersWithPhotos = rows.map((item, index) => ({ ...item, photo_path: paths[index], photo_url: signedByPath.get(paths[index]) || "" }));
        setMembers(membersWithPhotos);
        setSelected((old) => membersWithPhotos.find((item) => item.id === old?.id) || membersWithPhotos[0] || null);
    };

    useEffect(() => {
        const initialLoad = setTimeout(load, 0);
        const channel = memberClient.channel(table)
            .on("postgres_changes", { event: "*", schema: "public", table }, () => { load(); })
            .subscribe();
        return () => { clearTimeout(initialLoad); memberClient.removeChannel(channel); };
    }, []);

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
    const downloadBatch = async (group, lot) => {
        if (busy || batchRunning.current) return;
        const rows = group.rows.slice(lot * BADGES_PER_BATCH, (lot + 1) * BADGES_PER_BATCH);
        if (!rows.length) return;
        batchRunning.current = true;
        setBusy(true);
        setBatchProgress({ name: group.name, lot, done: 0, total: rows.length });
        let frame;
        try {
            const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas"), import("jspdf")]);
            // Isoler le badge évite de recopier et charger toute la page à chaque capture.
            frame = document.createElement("iframe");
            frame.title = "Préparation des badges";
            frame.tabIndex = -1;
            frame.setAttribute("aria-hidden", "true");
            Object.assign(frame.style, { position: "fixed", left: "-10000px", top: "0", width: "350px", height: "493px", border: "0" });
            document.body.appendChild(frame);
            const frameDocument = frame.contentDocument;
            if (!frameDocument?.body) throw new Error("Préparation du document impossible.");
            frameDocument.body.style.margin = "0";
            const target = frameDocument.createElement("div");
            frameDocument.body.appendChild(target);
            flushSync(() => setBatchTarget(target));
            const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
            const width = pdf.internal.pageSize.getWidth();
            const height = pdf.internal.pageSize.getHeight();
            let page = 0;
            for (const [index, member] of rows.entries()) {
                // Yield between captures so the progress bar can paint and the page stays responsive.
                await new Promise((resolve) => setTimeout(resolve, 30));
                flushSync(() => setBatchMember(member));
                const node = batchBadgeRef.current;
                if (!node) throw new Error("L’onglet des badges a été fermé.");
                let imageTimer;
                try {
                    await Promise.race([
                        Promise.all([...node.querySelectorAll("img")].map((img) => img.decode())),
                        new Promise((_, reject) => {
                            imageTimer = setTimeout(() => reject(new Error("Délai dépassé")), 10000);
                        }),
                    ]);
                } catch {
                    throw new Error(`Image du badge indisponible pour ${member.nom} ${member.prenom}. Actualisez la liste puis réessayez.`);
                } finally { clearTimeout(imageTimer); }
                const canvas = await html2canvas(node, {
                    scale: 2, useCORS: true, backgroundColor: "#ffffff", logging: false, imageTimeout: 10000,
                });
                try {
                    if (!batchBadgeRef.current) throw new Error("L’onglet des badges a été fermé.");
                    const slot = badgeSlot(index, width, height);
                    if (slot.page > page) { pdf.addPage(); page = slot.page; }
                    pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG",
                        slot.x, slot.y, A6_WIDTH, A6_HEIGHT);
                    setBatchProgress({ name: group.name, lot, done: index + 1, total: rows.length });
                } finally { canvas.width = canvas.height = 0; }
            }
            for (let i = 1; i <= pdf.getNumberOfPages(); i++) {
                pdf.setPage(i);
                pdf.setDrawColor(155);
                pdf.setLineWidth(0.15);
                pdf.line(width / 2, 0, width / 2, height);
                pdf.line(0, height / 2, width, height / 2);
            }
            const safeName = group.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
                .replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase();
            pdf.save(`badges-${guests ? "invites-" : ""}${safeName || "cellule"}-lot-${lot + 1}.pdf`);
            setCompletedLots((prev) => ({ ...prev, [group.name]: [...new Set([...(prev[group.name] || []), lot])] }));
        } catch (error) {
            notify.error(error.message || "Impossible de générer ce lot. Réessayez.");
        } finally {
            batchRunning.current = false;
            flushSync(() => { setBatchMember(null); setBatchTarget(null); });
            frame?.remove();
            setBatchProgress(null);
            setBusy(false);
        }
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
            {batchTarget && batchMember && createPortal(
                <Badge member={batchMember} badgeRef={batchBadgeRef} />,
                batchTarget
            )}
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
                        <div className="divide-y divide-border-light dark:divide-border-dark max-h-[600px] overflow-y-auto">
                            {visibleGroups.length === 0 && <p className="p-5 text-text-secondary text-sm">{guests ? "Aucun invité trouvé." : "Aucun membre trouvé."}</p>}
                            {visibleGroups.map((group) => {
                                const lots = Math.ceil(group.rows.length / BADGES_PER_BATCH);
                                const progress = batchProgress?.name === group.name ? batchProgress : null;
                                return <section key={group.name}>
                                    <div className="bg-gray-50 dark:bg-gray-800 p-4 space-y-2">
                                        <h4 className="font-semibold">{group.name} <span className="text-sm text-text-secondary">({group.rows.length})</span></h4>
                                        <div className="flex flex-wrap gap-2">
                                            {Array.from({ length: lots }, (_, lot) => {
                                                const first = lot * BADGES_PER_BATCH + 1;
                                                const last = Math.min((lot + 1) * BADGES_PER_BATCH, group.rows.length);
                                                const completed = completedLots[group.name]?.includes(lot);
                                                return <Button key={lot} variant="outline" size="sm" disabled={busy}
                                                    onClick={() => downloadBatch(group, lot)} className="gap-2">
                                                    <Download className="h-4 w-4" />
                                                    {completed ? "Retélécharger" : "Télécharger"} le lot {lot + 1} ({first} à {last})
                                                </Button>;
                                            })}
                                        </div>
                                        {progress && <div className="space-y-1" role="status" aria-live="polite">
                                            <p className="text-xs">Lot {progress.lot + 1} : {progress.done}/{progress.total} badges préparés</p>
                                            <progress className="w-full" aria-label={`Progression du lot ${progress.lot + 1}`}
                                                value={progress.done} max={progress.total} />
                                        </div>}
                                    </div>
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
