import { markdownToText } from "./markdownToText";
import { finishPdf, ink, margin, pdfDate, tableStyle } from "./pdfStyle";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import type { TFunction } from "i18next";
import type { Grow, GrowWeek, GrowHarvest, GrowImage, Strain } from "../types";
import { getGrowImageUrl } from "../api/grows";
import { loadImageDataUrl } from "./loadImageDataUrl";

const MAX_BYTES = 10_000_000;
const PER_PAGE = 4;

export async function growPdf(
  grow: Grow,
  strain: Strain | null,
  weeks: GrowWeek[],
  harvest: GrowHarvest | null,
  images: GrowImage[],
  t: TFunction,
  onProgress: (done: number) => void,
  locale: string,
) {
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const heading = (title: string, columns = 2) => [{
    content: title, colSpan: columns,
    styles: { fillColor: ink, textColor: "#ffffff", fontSize: 11 },
  }];
  autoTable(doc, {
    ...tableStyle,
    head: [heading(t("grows.overview"))],
    body: [
      [t("grows.name"), grow.name],
      [t("grows.status"), t(`grows.status_${grow.status}`)],
      [t("grows.strain"), strain?.name ?? grow.strain_id],
      [t("grows.start_date"), pdfDate(grow.start_date, locale)],
      [t("grows.end_date"), pdfDate(grow.end_date, locale)],
      [t("grows.medium"), grow.medium ?? "-"],
      [t("grows.lighting"), grow.lighting ?? "-"],
      [t("grows.nutrients"), grow.nutrients ?? "-"],
      [t("grows.notes"), markdownToText(grow.notes) || "-"],
    ],
  });

  function nextSection() {
    const end = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
    if (end + 48 < doc.internal.pageSize.getHeight() - margin.bottom) return end + 9;
    doc.addPage();
    return margin.top;
  }

  if (weeks.length > 0) {
    autoTable(doc, {
      ...tableStyle,
      startY: nextSection(),
      head: [heading(t("grows.journal"), 7), [t("grows.week"), t("grows.notes"), t("grows.fertilizer"), t("grows.watering"), t("grows.light_intensity"), t("grows.light_cycle"), t("grows.temperature")]],
      body: weeks.map((w) => [
        w.entry_date ? `${w.week_number}.\n${pdfDate(w.entry_date, locale)}` : `${w.week_number}.`,
        markdownToText(w.notes) || "-",
        w.fertilizer ?? "-",
        w.watering ?? "-",
        w.light_intensity ?? "-",
        w.light_cycle ?? "-",
        w.temperature ?? "-",
      ]),
      styles: { ...tableStyle.styles, fontSize: 8.5, cellPadding: 2 },
      headStyles: { ...tableStyle.headStyles, fontSize: 8 },
      columnStyles: {
        0: { cellWidth: 27, halign: "center", fontStyle: "bold", textColor: ink },
        1: { cellWidth: 32 },
        2: { cellWidth: 24 },
        3: { cellWidth: 25 },
        4: { cellWidth: 26 },
        5: { cellWidth: 24 },
      },
    });
  }

  if (harvest) {
    autoTable(doc, {
      ...tableStyle,
      startY: nextSection(),
      head: [heading(t("grows.harvest"))],
      body: [
        [t("grows.harvest_date"), pdfDate(harvest.harvest_date, locale)],
        [t("grows.weight"), harvest.weight != null ? `${harvest.weight.toLocaleString(locale)} ${t("common.grams")}` : "-"],
        [t("grows.notes"), markdownToText(harvest.notes) || "-"],
      ],
    });
  }

  const entries = new Map(weeks.map(w => [w.id, w]));
  const photos = images.map(image => ({
    image,
    entry: image.grow_week_id ? entries.get(image.grow_week_id) : undefined,
  })).sort((a, b) =>
    Number(Boolean(a.image.grow_harvest_id)) - Number(Boolean(b.image.grow_harvest_id)) ||
    (a.entry?.week_number ?? 0) - (b.entry?.week_number ?? 0) ||
    (a.entry?.entry_date ?? "").localeCompare(b.entry?.entry_date ?? "") ||
    a.image.created_at.localeCompare(b.image.created_at)
  );

  // Reserve room for PDF objects and page headers in addition to the actual text.
  const textPages = doc.getNumberOfPages();
  function finish() {
    finishPdf(doc, grow.name, locale, page => page <= textPages
      ? t("grows.journal") : t("grows.gallery") + "  /  " + photos.length);
    return doc.output("blob");
  }
  if (!photos.length) {
    const blob = finish();
    return blob.size <= MAX_BYTES ? { blob, missing: 0 } : null;
  }
  const textBytes = doc.output("blob").size + textPages * 2048;
  if (textBytes > MAX_BYTES) return null;
  const pages = Math.ceil(photos.length / PER_PAGE);
  const budget = MAX_BYTES - textBytes - pages * 2048 - photos.length * 512;
  if (budget < photos.length * 1024) return null;
  const perPhoto = Math.floor(budget / photos.length);
  let missing = 0;

  // Decode one photo at a time to keep large camera originals out of memory.
  for (const [index, { image, entry }] of photos.entries()) {
    const slot = index % PER_PAGE;
    if (slot === 0) doc.addPage();
    const x = 14 + (slot % 2) * 94;
    const y = margin.top + Math.floor(slot / 2) * 120;
    const label = image.grow_harvest_id ? t("grows.harvest")
      : entry ? t("grows.week_number", { number: entry.week_number }) : t("grows.gallery");
    doc.setFont("helvetica", "bold").setFontSize(10).setTextColor(ink).text(label, x, y + 4);
    doc.setFont("helvetica", "normal").setFontSize(9).text(pdfDate(entry?.entry_date ?? image.created_at, locale), x + 88, y + 4, { align: "right" });
    doc.setFillColor("#f2f6f3").rect(x, y + 8, 88, 104, "F");

    const thumb = getGrowImageUrl(image.id, "thumb");
    const url = perPhoto < 65_000 ? thumb : getGrowImageUrl(image.id);
    let photo = await loadImageDataUrl(url, 1024, perPhoto);
    if (!photo && url !== thumb) photo = await loadImageDataUrl(thumb, 512, perPhoto);
    if (photo) {
      const { width, height } = doc.getImageProperties(photo);
      const scale = Math.min(88 / width, 104 / height);
      const w = width * scale;
      const h = height * scale;
      doc.addImage(photo, "JPEG", x + (88 - w) / 2, y + 8 + (104 - h) / 2, w, h, image.id);
    } else {
      missing++;
      doc.text(t("common.no_image"), x + 44, y + 60, { align: "center" });
    }
    onProgress(index + 1);
  }

  const blob = finish();
  return blob.size <= MAX_BYTES ? { blob, missing } : null;
}
