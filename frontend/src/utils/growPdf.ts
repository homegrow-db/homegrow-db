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
) {
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const dateStr = new Date().toLocaleDateString();

  doc.setFontSize(18);
  doc.text(t("grows.title"), 14, 20);
  doc.setFontSize(10);
  doc.text(dateStr, 14, 28);
  doc.setFontSize(14);
  doc.text(grow.name, 14, 38);

  autoTable(doc, {
    startY: 44,
    body: [
      [t("grows.status"), t(`grows.status_${grow.status}`)],
      [t("grows.strain"), strain?.name ?? grow.strain_id],
      [t("grows.start_date"), grow.start_date],
      [t("grows.end_date"), grow.end_date ?? "-"],
      [t("grows.medium"), grow.medium ?? "-"],
      [t("grows.lighting"), grow.lighting ?? "-"],
      [t("grows.nutrients"), grow.nutrients ?? "-"],
      [t("grows.notes"), grow.notes ?? "-"],
    ],
    theme: "plain",
    styles: { fontSize: 9 },
    columnStyles: { 0: { fontStyle: "bold", cellWidth: 40 } },
  });

  function section(title: string) {
    const end = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
    const y = end > 245 ? 20 : end + 16;
    if (end > 245) doc.addPage();
    doc.setFontSize(14).text(title, 14, y);
    return y + 6;
  }

  if (weeks.length > 0) {
    autoTable(doc, {
      startY: section(t("grows.journal")),
      head: [[t("grows.week"), t("grows.notes"), t("grows.fertilizer"), t("grows.watering"), t("grows.light_intensity"), t("grows.light_cycle"), t("grows.temperature")]],
      body: weeks.map((w) => [
        `${w.week_number}.`,
        w.notes ?? "-",
        w.fertilizer ?? "-",
        w.watering ?? "-",
        w.light_intensity ?? "-",
        w.light_cycle ?? "-",
        w.temperature ?? "-",
      ]),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [76, 175, 80] },
      alternateRowStyles: { fillColor: [245, 245, 248] },
    });
  }

  if (harvest) {
    autoTable(doc, {
      startY: section(t("grows.harvest")),
      body: [
        [t("grows.harvest_date"), harvest.harvest_date],
        [t("grows.weight"), harvest.weight != null ? `${harvest.weight}${t("common.grams")}` : "-"],
        [t("grows.notes"), harvest.notes ?? "-"],
      ],
      theme: "plain",
      styles: { fontSize: 9 },
      columnStyles: { 0: { fontStyle: "bold", cellWidth: 40 } },
    });
  }

  const weekNumbers = new Map(weeks.map(w => [w.id, w.week_number]));
  const photos = images.map(image => ({
    image,
    week: image.grow_week_id ? weekNumbers.get(image.grow_week_id) : undefined,
  })).sort((a, b) =>
    Number(Boolean(a.image.grow_harvest_id)) - Number(Boolean(b.image.grow_harvest_id)) ||
    (a.week ?? 0) - (b.week ?? 0) ||
    a.image.created_at.localeCompare(b.image.created_at)
  );

  // Reserve room for PDF objects and page headers in addition to the actual text.
  const textPdf = doc.output("blob");
  const textBytes = textPdf.size;
  if (textBytes > MAX_BYTES) return null;
  if (!photos.length) return { blob: textPdf, missing: 0 };
  const pages = Math.ceil(photos.length / PER_PAGE);
  const budget = MAX_BYTES - textBytes - pages * 2048 - photos.length * 512;
  if (budget < photos.length * 1024) return null;
  const perPhoto = Math.floor(budget / photos.length);
  let missing = 0;

  // Decode one photo at a time to keep large camera originals out of memory.
  for (const [index, { image, week }] of photos.entries()) {
    const slot = index % PER_PAGE;
    if (slot === 0) {
      doc.addPage();
      doc.setFillColor("#164635").rect(0, 0, 210, 24, "F");
      doc.setFont("helvetica", "bold").setFontSize(13).setTextColor("#ffffff");
      doc.text(t("grows.gallery"), 14, 15);
      doc.setFontSize(10).text(`${Math.floor(index / PER_PAGE) + 1} / ${pages}`, 196, 15, { align: "right" });
    }
    const x = 14 + (slot % 2) * 94;
    const y = 33 + Math.floor(slot / 2) * 128;
    const label = image.grow_harvest_id ? t("grows.harvest")
      : week != null ? t("grows.week_number", { number: week }) : t("grows.gallery");
    doc.setFontSize(10).setTextColor("#164635").text(`${label}  ·  ${image.created_at.slice(0, 10)}`, x, y + 4);
    doc.setFillColor("#f2f6f3").rect(x, y + 8, 88, 110, "F");

    const thumb = getGrowImageUrl(image.id, "thumb");
    const url = perPhoto < 65_000 ? thumb : getGrowImageUrl(image.id);
    let photo = await loadImageDataUrl(url, 1024, perPhoto);
    if (!photo && url !== thumb) photo = await loadImageDataUrl(thumb, 512, perPhoto);
    if (photo) {
      const { width, height } = doc.getImageProperties(photo);
      const scale = Math.min(88 / width, 110 / height);
      const w = width * scale;
      const h = height * scale;
      doc.addImage(photo, "JPEG", x + (88 - w) / 2, y + 8 + (110 - h) / 2, w, h, image.id);
    } else {
      missing++;
      doc.text(t("common.no_image"), x + 44, y + 63, { align: "center" });
    }
    onProgress(index + 1);
  }

  const blob = doc.output("blob");
  return blob.size <= MAX_BYTES ? { blob, missing } : null;
}
