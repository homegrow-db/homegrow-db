import type { jsPDF } from "jspdf";
import type { UserOptions } from "jspdf-autotable";

export const ink = "#123e32";
export const muted = "#49685f";
export const pale = "#eef5ef";
export const margin = { top: 43, left: 14, right: 14, bottom: 19 };

export const tableStyle: UserOptions = {
  margin,
  theme: "plain",
  rowPageBreak: "avoid",
  styles: { fontSize: 9.5, cellPadding: 3, textColor: "#213b34", valign: "middle" },
  headStyles: { fillColor: "#dcece1", textColor: ink, fontSize: 9, fontStyle: "bold" },
  alternateRowStyles: { fillColor: "#f3f7f4" },
  columnStyles: { 0: { fontStyle: "bold", textColor: ink, cellWidth: 42 } },
};

export function pdfDate(date: string | null, locale: string) {
  if (!date) return "–";
  return new Date(date.slice(0, 10) + "T00:00:00Z").toLocaleDateString(locale, {
    timeZone: "UTC", day: "2-digit", month: "short", year: "numeric",
  });
}

function mark(doc: jsPDF, x: number, y: number, size: number, color: string) {
  doc.setFillColor(color);
  // Two leaves and the stem, in the same 40-unit grid as the app logo.
  doc.lines([[-1,-17,3,-31,18,-32],[0,14,-7,21,-16,21],[0,11]], x, y, [size,size], "F", true);
  doc.lines([[-11,-1,-15,-8,-15,-18],[11,0,16,7,15,18]],
    x - 3 * size, y - 7 * size, [size,size], "F", true);
}

// Draw after pagination so tables, continuation pages and photos share one page count.
export function finishPdf(doc: jsPDF, title: string, locale: string, summary: string | ((page: number) => string) = "") {
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const pages = doc.getNumberOfPages();
  const date = new Date().toLocaleDateString(locale, { dateStyle: "long" });
  doc.setProperties({ title, creator: "Homegrow DB" });
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setFillColor(ink).rect(0, 0, width, 35, "F");
    mark(doc, width - 49, 34, 1, "#1c4b3b");
    mark(doc, 17, 13, 0.18, "#cfeda4");
    doc.setFont("helvetica", "bold").setFontSize(8.5).setTextColor("#cfeda4");
    doc.text("HOMEGROW DB", 23, 12, { charSpace: 0.35 });
    doc.setFont("helvetica", "normal").setTextColor("#e2eee7").setFontSize(9);
    doc.text(date, width - 14, 12, { align: "right" });
    doc.setFont("helvetica", "bold").setFontSize(10);
    const detail = typeof summary === "function" ? summary(page) : summary;
    doc.text(detail, width - 14, 26, { align: "right" });
    const space = width - 36 - doc.getTextWidth(detail);
    doc.setFont("times", "bold").setFontSize(25).setTextColor("#ffffff");
    doc.setFontSize(Math.max(15, Math.min(25, 25 * space / Math.max(1, doc.getTextWidth(title)))));
    const label = title.replace(/\s+/g, " ").trim();
    doc.text(doc.getTextWidth(label) > space ? doc.splitTextToSize(label, space - 6)[0] + "…" : label, 14, 27);
    doc.setDrawColor("#bfd5c8").setLineWidth(0.3).line(14, height - 14, width - 14, height - 14);
    doc.setFont("helvetica", "normal").setFontSize(8.5).setTextColor(muted);
    doc.text("Homegrow DB", 14, height - 8);
    doc.setFont("helvetica", "bold").setTextColor(ink);
    doc.text(`${page}  /  ${pages}`, width - 14, height - 8, { align: "right" });
  }
  return doc;
}
