import { useEffect, useEffectEvent } from "react";

// Les liens de section utilisent un jeton transmis en HTTP. Actualiser avec
// le même client conserve le périmètre de lecture de la section.
export function useSectionRefresh(sectionId, reload) {
    const refresh = useEffectEvent(() => reload(true));
    useEffect(() => {
        if (!sectionId) return;
        const refreshVisible = () => {
            if (document.visibilityState === "visible") refresh();
        };
        const timer = window.setInterval(refreshVisible, 15000);
        document.addEventListener("visibilitychange", refreshVisible);
        return () => {
            window.clearInterval(timer);
            document.removeEventListener("visibilitychange", refreshVisible);
        };
    }, [sectionId]);
}
