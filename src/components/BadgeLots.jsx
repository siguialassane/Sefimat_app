import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BADGES_PER_BATCH } from "@/lib/memberBadgeBatches";

export function BadgeLots({ group, busy, completedLots, downloadBatch }) {
    const lots = Math.ceil(group.rows.length / BADGES_PER_BATCH);
    return (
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
        </div>
    );
}

export function BadgeProgress({ progress }) {
    if (!progress) return null;
    return <div className="px-4 py-2 space-y-1 bg-gray-50 dark:bg-gray-800" role="status" aria-live="polite">
        <p className="text-sm">{progress.label} : {progress.done}/{progress.total} badges préparés</p>
        <progress className="w-full accent-primary" aria-label="Progression de l’export" value={progress.done} max={progress.total} />
    </div>;
}
