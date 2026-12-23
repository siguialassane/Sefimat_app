export const BADGES_PER_PAGE = 4;
export const BADGES_PER_BATCH = 8;
export const A6_WIDTH = 105;
export const A6_HEIGHT = 148;

const collator = new Intl.Collator("fr", { sensitivity: "base", numeric: true });
export const memberGroupName = (member) => member.commission?.trim() || "Non renseignée";

export function groupBadgeMembers(members, groupName = memberGroupName) {
    const groups = new Map();
    for (const member of members) {
        const name = groupName(member);
        if (!groups.has(name)) groups.set(name, []);
        groups.get(name).push(member);
    }
    return [...groups].sort(([a], [b]) => collator.compare(a, b)).map(([name, rows]) => ({
        name,
        rows: rows.sort((a, b) => collator.compare(a.nom || "", b.nom || "") ||
            collator.compare(a.prenom || "", b.prenom || "") ||
            collator.compare(String(a.id), String(b.id))),
    }));
}

export function badgeSlot(index, pageWidth, pageHeight) {
    const slot = index % BADGES_PER_PAGE;
    return {
        page: Math.floor(index / BADGES_PER_PAGE),
        x: (slot % 2) * pageWidth / 2,
        y: Math.floor(slot / 2) * pageHeight / 2 + (pageHeight / 2 - A6_HEIGHT) / 2,
    };
}
