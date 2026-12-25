/* eslint-disable react-refresh/only-export-components */
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./button";

export const DEFAULT_PAGE_SIZE = 15;

export function usePagination(items, pageSize = DEFAULT_PAGE_SIZE) {
    const [rawPage, setRawPage] = useState(1);
    const totalItems = Array.isArray(items) ? items.length : 0;
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const page = Math.min(Math.max(1, rawPage), totalPages);

    const pageItems = useMemo(() => {
        if (!Array.isArray(items)) return [];
        const start = (page - 1) * pageSize;
        return items.slice(start, start + pageSize);
    }, [items, page, pageSize]);

    const setPage = (next) => {
        setRawPage((prev) => {
            const current = Math.min(Math.max(1, prev), totalPages);
            const value = typeof next === "function" ? next(current) : next;
            return Math.min(Math.max(1, value), totalPages);
        });
    };

    const startIndex = totalItems === 0 ? 0 : (page - 1) * pageSize + 1;
    const endIndex = Math.min(page * pageSize, totalItems);

    return {
        page,
        setPage,
        totalPages,
        totalItems,
        pageSize,
        startIndex,
        endIndex,
        pageItems,
    };
}

export function TablePagination({
    page,
    totalPages,
    totalItems,
    startIndex,
    endIndex,
    onPageChange,
    className = "",
}) {
    if (!totalItems || totalPages <= 1) return null;

    return (
        <div
            className={`flex flex-wrap items-center justify-between gap-3 border-t border-border-light dark:border-border-dark px-4 py-3 text-sm ${className}`}
        >
            <p className="text-text-secondary">
                Affichage <span className="font-semibold text-text-main dark:text-white">{startIndex}–{endIndex}</span> sur{" "}
                <span className="font-semibold text-text-main dark:text-white">{totalItems}</span>
            </p>
            <div className="flex items-center gap-2">
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onPageChange(page - 1)}
                    disabled={page <= 1}
                    className="gap-1"
                >
                    <ChevronLeft className="h-4 w-4" />
                    Précédent
                </Button>
                <span className="px-2 text-xs font-medium text-text-secondary whitespace-nowrap">
                    Page {page} / {totalPages}
                </span>
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onPageChange(page + 1)}
                    disabled={page >= totalPages}
                    className="gap-1"
                >
                    Suivant
                    <ChevronRight className="h-4 w-4" />
                </Button>
            </div>
        </div>
    );
}
