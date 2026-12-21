import assert from "node:assert/strict";
import test from "node:test";
import { A6_HEIGHT, A6_WIDTH, badgeSlot, BADGES_PER_BATCH, groupBadgeMembers } from "../src/lib/memberBadgeBatches.js";

test("groups by commission, sorts by surname then first name and keeps members without one", () => {
    const members = [
        { id: 1, nom: "Zadi", commission: "Accueil" },
        { id: 2, nom: "Coulibaly", commission: "Logistique" },
        { id: 3, nom: "Ahua", prenom: "Zita", commission: "Accueil" },
        { id: 4, nom: "Ahua", prenom: "Anne", commission: " Accueil " },
        { id: 5, nom: "Issa", commission: null },
    ];
    assert.deepEqual(groupBadgeMembers(members).map(({name, rows}) => [name, rows.map(({id}) => id)]),
        [["Accueil", [4, 3, 1]], ["Logistique", [2]], ["Non renseignée", [5]]]);
    assert.deepEqual(members.map(({id}) => id), [1, 2, 3, 4, 5]);
});

test("puts 4 A6 cards in distinct quadrants and starts a new sheet at the fifth badge", () => {
    const slots = Array.from({length: 5}, (_, i) => badgeSlot(i, 210, 297));
    assert.deepEqual(slots, [
        {page: 0, x: 0, y: 0.25}, {page: 0, x: 105, y: 0.25},
        {page: 0, x: 0, y: 148.75}, {page: 0, x: 105, y: 148.75},
        {page: 1, x: 0, y: 0.25},
    ]);
    assert.ok(slots.every(({x, y}) => x + A6_WIDTH <= 210 && y + A6_HEIGHT <= 297));
    assert.deepEqual([0, 1, 2].map(i => Array.from({length: 20}).slice(i * BADGES_PER_BATCH, (i + 1) * BADGES_PER_BATCH).length), [8, 8, 4]);
});
