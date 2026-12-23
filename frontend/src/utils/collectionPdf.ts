import { finishPdf, tableStyle } from "./pdfStyle";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import type { TFunction } from "i18next";
import type { Strain } from "../types";

export function collectionPdf(
  rows: Strain[], stock: boolean, t: TFunction, locale: string,
  photos: ReadonlyMap<string, string>,
) {
  const photoSize = 18;
  const doc = new jsPDF({ orientation: "landscape", compress: true });
  const title = t("strains.collection");
  const percent = (n: number | null) => n == null ? "–" : n.toLocaleString(locale) + "%";
  const join = (...parts: (string | null)[]) => parts.filter(Boolean).join("\n") || "–";
  const total = rows.reduce((sum, s) => sum + s.seed_count, 0);
  const summary = rows.length + " " + t("strains.title") +
    (stock ? "   /   " + total + " " + t("strains.seeds") : "");
  autoTable(doc, {
    ...tableStyle,
    styles: { ...tableStyle.styles, fontSize: 9 },
    headStyles: { ...tableStyle.headStyles, fontSize: 8.5 },
    columnStyles: {
      0: { cellWidth: photos.size ? 70 : 52, fontStyle: "bold", textColor: "#14523d" },
      1: { cellWidth: 30 },
      2: { cellWidth: 50 },
      4: { cellWidth: 30 },
      5: { cellWidth: 26, halign: "center" },
      6: { cellWidth: 23, fontStyle: "bold", halign: "center" },
    },
    head: [[
      t("strains.name") + " / " + t("strains.breeder"), t("strains.flowering_type"),
      t("strains.genetics") + " / " + t("strains.genetic_origin"),
      t("strains.aroma"), "THC / CBD", { content: t("strains.bloom"), styles: { halign: "center" } },
      ...(stock ? [{ content: t("strains.stock"), styles: { halign: "center" as const } }] : []),
    ]],
    body: rows.map(s => [
      join(s.name, s.breeder), s.flowering_type || "–", join(s.genetics, s.genetic_origin),
      s.aroma || "–", percent(s.thc_content) + " / " + percent(s.cbd_content),
      String(s.flowering_weeks ?? "–"), ...(stock ? [String(s.seed_count)] : []),
    ]),
    didParseCell: ({ section, column, row, cell }) => {
      if (section !== "body" || column.index !== 0 || !photos.has(rows[row.index].id)) return;
      cell.styles.minCellHeight = photoSize + 4;
      cell.styles.cellPadding = { left: photoSize + 5, right: 3, top: 3, bottom: 3 };
    },
    didDrawCell: ({ section, column, row, cell }) => {
      if (section !== "body" || column.index !== 0 || row.index < 0) return;
      const photo = photos.get(rows[row.index].id);
      if (!photo) return;
      const { width, height } = doc.getImageProperties(photo);
      const scale = photoSize / Math.max(width, height);
      const x = cell.x + 2 + (photoSize - width * scale) / 2;
      const y = cell.y + (cell.height - height * scale) / 2;
      doc.addImage(photo, "JPEG", x, y, width * scale, height * scale);
    },
  });
  return finishPdf(doc, title, locale, summary);
}
