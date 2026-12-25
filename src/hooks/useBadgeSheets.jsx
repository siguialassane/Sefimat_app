import { createPortal, flushSync } from "react-dom";
import { useRef, useState } from "react";
import { A6_HEIGHT, A6_WIDTH, badgeSlot, BADGES_PER_BATCH, BADGES_PER_PAGE } from "@/lib/memberBadgeBatches";
import { notify } from "@/components/ui/toast";

export function useBadgeSheets(Badge, setBusy, scale = 2) {
    const batchRunning = useRef(false);
    const batchBadgeRef = useRef(null);
    const [batchMember, setBatchMember] = useState(null);
    const [batchTarget, setBatchTarget] = useState(null);
    const [progress, setProgress] = useState(null);
    const [completed, setCompleted] = useState({});

    const [completedRooms, setCompletedRooms] = useState({});

    async function exportSheets(groups, fileName, label, room = false) {
        const total = groups.reduce((sum, group) => sum + group.rows.length, 0);
        if (!total || batchRunning.current) return false;
        batchRunning.current = true;
        setBusy(true);
        const sheetCount = Math.ceil(total / BADGES_PER_PAGE);
        const reportProgress = done => setProgress({
            label: room ? `${label} · Feuille ${Math.min(Math.floor(done / BADGES_PER_PAGE) + 1, sheetCount)}/${sheetCount}` : label,
            done, total,
        });
        reportProgress(0);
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
            const newSheet = () => new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
            const pdf = newSheet();
            const width = pdf.internal.pageSize.getWidth();
            const height = pdf.internal.pageSize.getHeight();
            const addGuides = () => {
                pdf.setDrawColor(155);
                pdf.setLineWidth(0.15);
                pdf.line(width / 2, 0, width / 2, height);
                pdf.line(0, height / 2, width, height / 2);
            };
            let done = 0;
            for (const { rows } of groups) {
                if (!rows.length) continue;
                if (done) pdf.addPage();
                let page = 0;
                for (let index = 0; index < rows.length; index++) {
                    const member = rows[index];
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
                        scale, useCORS: true, backgroundColor: "#ffffff", logging: false, imageTimeout: 10000,
                    });
                    try {
                        if (!batchBadgeRef.current) throw new Error("L’onglet des badges a été fermé.");
                        const slot = badgeSlot(index, width, height);
                        if (slot.page > page) { pdf.addPage(); page = slot.page; }
                        pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG",
                            slot.x, slot.y, A6_WIDTH, A6_HEIGHT);
                        reportProgress(++done);
                    } finally { canvas.width = canvas.height = 0; }
                }
            }
            for (let i = 1; i <= pdf.getNumberOfPages(); i++) {
                pdf.setPage(i);
                addGuides();
            }
            pdf.save(fileName);
            return true;
        } catch (error) {
            const message = error.message || "Impossible de générer les badges.";
            notify.error(message);
        } finally {
            batchRunning.current = false;
            flushSync(() => { setBatchMember(null); setBatchTarget(null); });
            frame?.remove();
            setProgress(null);
            setBusy(false);
        }
    }

    function slug(name) {
        return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase();
    }

    async function downloadRoom(group) {
        const signature = group.rows.map(row => row.id).join(",");
        const fileName = `badges-seminaristes-${slug(group.name) || "dortoir"}.pdf`;
        if (await exportSheets([group], fileName, group.name, true)) {
            setCompletedRooms(prev => ({ ...prev, [group.name]: signature }));
        }
    }

    function roomProgress(group) {
        const signature = group.rows.map(row => row.id).join(",");
        return {
            complete: completedRooms[group.name] === signature,
            count: Math.ceil(group.rows.length / BADGES_PER_PAGE),
        };
    }

    async function downloadBatch(group, lot, prefix = "") {
        const rows = group.rows.slice(lot * BADGES_PER_BATCH, (lot + 1) * BADGES_PER_BATCH);
        const safeName = slug(group.name);
        const fileName = `badges-${prefix}${safeName || "cellule"}-lot-${lot + 1}.pdf`;
        if (await exportSheets([{ rows }], fileName, `${group.name} · Lot ${lot + 1}`)) {
            setCompleted(prev => ({ ...prev, [group.name]: [...new Set([...(prev[group.name] || []), lot])] }));
        }
    }

    const portal = batchTarget && batchMember && createPortal(<Badge member={batchMember} badgeRef={batchBadgeRef} />, batchTarget);
    return { progress, completed, portal, exportSheets, downloadBatch, downloadRoom, roomProgress };
}
