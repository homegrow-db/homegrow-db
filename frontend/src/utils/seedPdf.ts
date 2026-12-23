import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import type { TFunction } from "i18next";
import type { Seed } from "../types";
import { finishPdf, ink, pdfDate, tableStyle } from "./pdfStyle";

export function seedPdf(seeds: Seed[], names: Map<string, string>, t: TFunction, locale: string) {
  const doc = new jsPDF({ compress: true });
  const count = seeds.reduce((sum, seed) => sum + seed.quantity, 0);
  const strains = new Set(seeds.map(seed => seed.strain_id)).size;
  autoTable(doc, {
    ...tableStyle,
    head: [[t("seeds.strain"), { content: t("seeds.quantity"), styles: { halign: "center" } }, t("seeds.source"), t("seeds.purchase_date")]],
    body: seeds.map(s => [
      names.get(s.strain_id) ?? s.strain_id, String(s.quantity),
      s.source || "–", pdfDate(s.purchase_date, locale),
    ]),
    columnStyles: {
      0: { fontStyle: "bold", textColor: ink, cellWidth: 58 },
      1: { fontStyle: "bold", textColor: ink, cellWidth: 24, halign: "center" },
      3: { cellWidth: 36 },
    },
  });
  return finishPdf(doc, t("seeds.title"), locale,
    `${strains} ${t("strains.title")}  /  ${count} ${t("strains.seeds")}`);
}
