import { markdownToText } from "./markdownToText";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import type { TFunction } from "i18next";
import type { Strain } from "../types";
import { finishPdf, ink, muted, pale, tableStyle } from "./pdfStyle";
import { loadImageDataUrl } from "./loadImageDataUrl";

export async function strainPdf(strain: Strain, url: string | null, t: TFunction, locale: string) {
  const doc = new jsPDF({ compress: true });
  const image = url && await loadImageDataUrl(url);
  const percent = (n: number | null) => n == null ? "–" : n.toLocaleString(locale) + "%";
  const metrics = [
    ["THC", percent(strain.thc_content)], ["CBD", percent(strain.cbd_content)],
    [t("strains.bloom"), String(strain.flowering_weeks ?? "–")],
    [t("strains.seeds"), String(strain.seed_count)], [t("strains.grows"), String(strain.grow_count)],
  ];
  const width = image ? 98 : 182;
  const details = [
    [t("strains.name"), strain.name],
    [t("strains.breeder"), strain.breeder],
    [t("strains.genetics"), strain.genetics],
    [t("strains.genetic_origin"), strain.genetic_origin],
    [t("strains.aroma"), strain.aroma],
    [t("strains.effects"), strain.effects],
    [t("strains.description"), markdownToText(strain.description)],
  ].filter(row => row[1]);

  if (image) {
    const { width: w, height: h } = doc.getImageProperties(image);
    const scale = 78 / Math.max(w, h);
    doc.setFillColor(pale).roundedRect(118, 43, 78, 78, 2, 2, "F");
    doc.addImage(image, "JPEG", 157 - w * scale / 2, 82 - h * scale / 2, w * scale, h * scale);
  }
  metrics.forEach(([label, value], i) => {
    const y = 43 + i * 16;
    doc.setFillColor(i < 2 ? pale : "#f6f7f3").roundedRect(14, y, width, 14, 2, 2, "F");
    doc.setFont("helvetica", "bold").setFontSize(9).setTextColor(muted);
    doc.text(label, 19, y + 8.5);
    doc.setFont("times", "bold").setFontSize(16).setTextColor(ink);
    doc.text(value, 9 + width, y + 9, { align: "right" });
  });
  autoTable(doc, {
    ...tableStyle,
    startY: 131,
    head: [[{ content: t("strains.strain_details"), colSpan: 2 }]],
    body: details,
    styles: { ...tableStyle.styles, fontSize: 10, cellPadding: 4 },
  });
  return finishPdf(doc, strain.name, locale, strain.flowering_type ?? t("strains.title"));
}
