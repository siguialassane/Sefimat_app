import { useRef, useState } from "react";
import { Download, IdCard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { notify } from "@/components/ui/toast";

const TYPES = ["VISITEUR", "FORMATEUR", "FORMATRICE", "LECTEUR", "LECTRICE", "CONFÉRENCIER", "AÎNÉ", "AÎNÉE"];
const WIDTH = 350;
const HEIGHT = WIDTH * 1280 / 1066;

export function OtherBadgeManagement() {
  const [type, setType] = useState("");
  const [busy, setBusy] = useState(false);
  const badgeRef = useRef(null);
  const imageRef = useRef(null);
  async function download() {
    if (!type || !badgeRef.current) return;
    setBusy(true);
    try {
      if (!imageRef.current?.complete || !imageRef.current.naturalWidth) throw new Error("Le modèle n’a pas pu être chargé. Réessayez.");
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas"), import("jspdf")]);
      const canvas = await html2canvas(badgeRef.current, { scale: 3, useCORS: true, backgroundColor: "#ffffff" });
      const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
      pdf.addImage(canvas.toDataURL("image/png"), "PNG", 0, 0, 105, 148);
      pdf.save(`badge-${type.toLocaleLowerCase("fr").normalize("NFD").replace(/[\u0300-\u036f]/g, "")}.pdf`);
    } catch (error) { notify.error(error.message || "Impossible de générer le badge."); }
    finally { setBusy(false); }
  }
  return <div className="p-4 md:p-8 max-w-5xl mx-auto space-y-6">
    <header><h2 className="text-2xl font-bold text-text-main dark:text-white">Autres badges</h2><p className="mt-1 text-sm text-text-secondary">Choisissez le type de badge à générer.</p></header>
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start">
      <Card className="p-5 space-y-4"><div><Label htmlFor="other-badge-type">Type de badge</Label><Select id="other-badge-type" value={type} onChange={e => setType(e.target.value)} className="mt-2"><option value="">Choisissez un type</option>{TYPES.map(value => <option key={value} value={value}>{value}</option>)}</Select></div><Button onClick={download} disabled={!type || busy} className="w-full sm:w-auto"><Download className="h-4 w-4" />{busy ? "Génération…" : "Télécharger le badge PDF"}</Button></Card>
      <Card className="p-5"><h3 className="font-semibold text-text-main dark:text-white">Prévisualisation</h3><div className="mt-4 overflow-x-auto">{type ? <div ref={badgeRef} style={{ width: WIDTH, height: HEIGHT, position: "relative", overflow: "hidden", background: "#fff", fontFamily: "Arial, sans-serif" }}>
        <img ref={imageRef} src="/images/badge-autres-modele.png" alt="" style={{ width: "100%", height: "100%", display: "block" }} />
        <div style={{ position: "absolute", left: 0, right: 0, top: "83.3%", height: "14.6%", background: "#fff", display: "flex", alignItems: "center", justifyContent: "center", color: "#000", fontWeight: 800, fontSize: type.length > 10 ? 28 : 34, letterSpacing: type.length > 10 ? 1 : 4, textAlign: "center" }}>{type}</div>
      </div> : <div className="flex min-h-48 items-center justify-center gap-2 text-sm text-text-secondary"><IdCard className="h-5 w-5" aria-hidden="true" />Sélectionnez un type pour voir le badge.</div>}</div></Card>
    </div>
  </div>;
}
