import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import type { TFunction } from "i18next";
import type { Strain } from "../types";

export function collectionPdf(
  rows: Strain[], stock: boolean, t: TFunction, locale: string,
  photos: ReadonlyMap<string, string>,
) {
  const photoSize = 18;
  const doc = new jsPDF({ orientation: "landscape" });
  const title = t("strains.collection");
  const date = new Date().toLocaleDateString(locale, { dateStyle: "long" });
  const percent = (n: number | null) => n == null ? "–" : n.toLocaleString(locale) + "%";
  const join = (...parts: (string | null)[]) => parts.filter(Boolean).join("\n") || "–";
  const total = rows.reduce((sum, s) => sum + s.seed_count, 0);
  const summary = rows.length + " " + t("strains.title") +
    (stock ? "   /   " + total + " " + t("strains.seeds") : "");
  doc.setProperties({ title });
  autoTable(doc, {
    margin: { top: 36, left: 13, right: 13, bottom: 16 },
    rowPageBreak: "avoid",
    theme: "plain",
    styles: { fontSize: 9, cellPadding: 3, textColor: "#253e36", valign: "middle" },
    headStyles: { fillColor: "#dcefe5", textColor: "#174b39", fontSize: 8.5 },
    alternateRowStyles: { fillColor: "#f2f7f4" },
    columnStyles: {
      0: { cellWidth: photos.size ? 70 : 52, fontStyle: "bold", textColor: "#14523d" },
      1: { cellWidth: 30 },
      2: { cellWidth: 55 },
      4: { cellWidth: 27 },
      5: { cellWidth: 26 },
      6: { cellWidth: 23, fontStyle: "bold" },
    },
    head: [[
      t("strains.name") + " / " + t("strains.breeder"), t("strains.flowering_type"),
      t("strains.genetics") + " / " + t("strains.genetic_origin"),
      t("strains.aroma"), "THC / CBD", t("strains.bloom"),
      ...(stock ? [t("strains.stock")] : []),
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
    willDrawPage: () => {
      doc.setFillColor("#103f32").rect(0, 0, 297, 31, "F");
      doc.setFont("helvetica", "bold").setTextColor("#a6e2bd").setFontSize(9);
      doc.text("HOMEGROW DB", 13, 11);
      doc.text(date, 284, 11, { align: "right" });
      doc.setTextColor("#ffffff").setFontSize(21).text(title, 13, 23);
      doc.setFontSize(12).text(summary, 284, 23, { align: "right" });
    },
  });
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setDrawColor("#c5ddd2").line(13, 197, 284, 197);
    doc.setFont("helvetica", "normal").setFontSize(9).setTextColor("#416958");
    doc.text("Homegrow DB   /   " + title, 13, 203);
    doc.text(page + " / " + pages, 284, 203, { align: "right" });
  }
  return doc;
}
