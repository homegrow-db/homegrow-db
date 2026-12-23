import JournalDate from "../components/JournalDate";
import { displayDate, localToday } from "../utils/journalDate";
import { ArrowLeft, Check, ChevronLeft, ChevronRight, FileDown, Pencil, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  getGrow,
  updateGrow,
  getGrowWeeks,
  createGrowWeek,
  updateGrowWeek,
  deleteGrowWeek,
  getGrowHarvest,
  createGrowHarvest,
  updateGrowHarvest,
  deleteGrowHarvest,
  uploadGrowWeekImage,
  uploadGrowHarvestImage,
  getGrowImages,
  getGrowImageUrl,
} from "../api/grows";
import { getStrain } from "../api/strains";
import type { Grow, GrowWeek, GrowHarvest, GrowImage, Strain } from "../types";
import { growPdf } from "../utils/growPdf";
import SeedDecision from "../components/SeedDecision";
import ConfirmModal from "../components/ConfirmModal";

type WeekForm = {
  entry_date: string;
  notes: string;
  fertilizer: string;
  watering: string;
  light_intensity: string;
  light_cycle: string;
  temperature: string;
};

const emptyWeekForm: WeekForm = {
  entry_date: "",
  notes: "",
  fertilizer: "",
  watering: "",
  light_intensity: "",
  light_cycle: "",
  temperature: "",
};

type HarvestForm = {
  harvest_date: string;
  weight: string;
  notes: string;
};

const emptyHarvestForm: HarvestForm = {
  harvest_date: "",
  weight: "",
  notes: "",
};

function Lightbox({
  image,
  images,
  onClose,
  onNavigate,
  getImageUrl,
}: {
  image: GrowImage;
  images: GrowImage[];
  onClose: () => void;
  onNavigate: (img: GrowImage) => void;
  getImageUrl: (id: string) => string;
}) {
  const { t } = useTranslation();
  const currentIndex = images.findIndex((img) => img.id === image.id);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") {
        const prev = images[currentIndex - 1];
        if (prev) onNavigate(prev);
      } else if (e.key === "ArrowRight") {
        const next = images[currentIndex + 1];
        if (next) onNavigate(next);
      } else if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [images, currentIndex, onNavigate, onClose]);

  return (
    <div className="lightbox-overlay" onClick={onClose}>
      <button className="lightbox-close" aria-label={t("common.close")} onClick={onClose}><X size={19} aria-hidden="true" /></button>
      {currentIndex > 0 && (
        <button className="lightbox-nav lightbox-prev" aria-label={t("common.previous_image")} onClick={(e) => { e.stopPropagation(); onNavigate(images[currentIndex - 1]); }}><ChevronLeft size={28} aria-hidden="true" /></button>
      )}
      {currentIndex < images.length - 1 && (
        <button className="lightbox-nav lightbox-next" aria-label={t("common.next_image")} onClick={(e) => { e.stopPropagation(); onNavigate(images[currentIndex + 1]); }}><ChevronRight size={28} aria-hidden="true" /></button>
      )}
      <img src={getImageUrl(image.id)} alt={image.file_name}
        className="lightbox-image" onClick={(e) => e.stopPropagation()} />
      <div className="lightbox-counter">{currentIndex + 1} / {images.length}</div>
    </div>
  );
}

export default function GrowDetail() {
  const { t, i18n } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [grow, setGrow] = useState<Grow | null>(null);
  const [strain, setStrain] = useState<Strain | null>(null);
  const [growForm, setGrowForm] = useState({
    name: "", status: "planned", start_date: "", end_date: "",
    medium: "", lighting: "", nutrients: "", notes: "",
  });
  const [weeks, setWeeks] = useState<GrowWeek[]>([]);
  const [harvest, setHarvest] = useState<GrowHarvest | null>(null);
  const [pdfProgress, setPdfProgress] = useState<number | null>(null);
  const [images, setImages] = useState<GrowImage[]>([]);
  const [editingWeekId, setEditingWeekId] = useState<string | null>(null);
  const [weekForm, setWeekForm] = useState<WeekForm>(emptyWeekForm);
  const [showAddWeek, setShowAddWeek] = useState(false);
  const [newWeekForm, setNewWeekForm] = useState<WeekForm>(emptyWeekForm);
  const [harvestForm, setHarvestForm] = useState<HarvestForm>(emptyHarvestForm);
  const [showHarvestForm, setShowHarvestForm] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ type: "week" | "harvest"; id?: string } | null>(null);
  const [uploadingWeekId, setUploadingWeekId] = useState<string | null>(null);
  const [uploadingHarvest, setUploadingHarvest] = useState(false);
  const [newWeekFiles, setNewWeekFiles] = useState<File[]>([]);
  const [newHarvestFiles, setNewHarvestFiles] = useState<File[]>([]);
  const [lightboxImage, setLightboxImage] = useState<GrowImage | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [g, w, imgs] = await Promise.all([
        getGrow(id),
        getGrowWeeks(id),
        getGrowImages(id),
      ]);
      setGrow(g);
      setGrowForm({
        name: g.name, status: g.status, start_date: g.start_date,
        end_date: g.end_date ?? "", medium: g.medium ?? "",
        lighting: g.lighting ?? "", nutrients: g.nutrients ?? "",
        notes: g.notes ?? "",
      });
      setWeeks(w);
      setImages(imgs);

      try {
        const h = await getGrowHarvest(id);
        setHarvest(h);
        setHarvestForm({
          harvest_date: h.harvest_date,
          weight: h.weight?.toString() ?? "",
          notes: h.notes ?? "",
        });
      } catch {
        setHarvest(null);
      }

      try {
        const s = await getStrain(g.strain_id);
        setStrain(s);
      } catch {
        // strain might be deleted
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t("common.error"));
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const [deduct, setDeduct] = useState<boolean>();
  const [savingGrow, setSavingGrow] = useState(false);
  const firstStart = grow && !grow.has_started && growForm.status === "ongoing";
  const handleSaveGrow = async () => {
    if (!id || !grow || savingGrow || (firstStart && deduct === undefined)) return;
    setSavingGrow(true);
    setError(""); setSaved(false);
    try {
      const updated = await updateGrow(id, {
        deduct_seed: firstStart ? deduct : undefined,
        name: growForm.name,
        status: growForm.status as Grow["status"],
        start_date: growForm.start_date,
        end_date: growForm.end_date || null,
        medium: growForm.medium || null,
        lighting: growForm.lighting || null,
        nutrients: growForm.nutrients || null,
        notes: growForm.notes || null,
      });
      setGrow(updated);
      if (updated.start_date !== grow.start_date) setWeeks(await getGrowWeeks(id));
      setDeduct(undefined);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : t("common.error");
      setError(message === "grow_start_conflict" ? t("wizard.conflict")
        : message === "start_after_journal_entry" ? t("grows.start_after_entry") : message);
    } finally {
      setSavingGrow(false);
    }
  };

  const handleAddWeek = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setError("");
    try {
      const week = await createGrowWeek(id, {
        entry_date: newWeekForm.entry_date,
        notes: newWeekForm.notes || null,
        fertilizer: newWeekForm.fertilizer || null,
        watering: newWeekForm.watering || null,
        light_intensity: newWeekForm.light_intensity || null,
        light_cycle: newWeekForm.light_cycle || null,
        temperature: newWeekForm.temperature || null,
      });
      for (const file of newWeekFiles) {
        await uploadGrowWeekImage(id, week.id, file);
      }
      setNewWeekForm(emptyWeekForm);
      setNewWeekFiles([]);
      setShowAddWeek(false);
      const [w, imgs] = await Promise.all([getGrowWeeks(id), getGrowImages(id)]);
      setWeeks(w);
      setImages(imgs);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t("common.error"));
    }
  };

  const startEditWeek = (week: GrowWeek) => {
    setEditingWeekId(week.id);
    setWeekForm({
      entry_date: week.entry_date ?? "",
      notes: week.notes ?? "",
      fertilizer: week.fertilizer ?? "",
      watering: week.watering ?? "",
      light_intensity: week.light_intensity ?? "",
      light_cycle: week.light_cycle ?? "",
      temperature: week.temperature ?? "",
    });
  };

  const cancelEditWeek = () => {
    setEditingWeekId(null);
    setWeekForm(emptyWeekForm);
  };

  const saveEditWeek = async () => {
    if (!id || !editingWeekId) return;
    setError("");
    try {
      await updateGrowWeek(id, editingWeekId, {
        entry_date: weekForm.entry_date || undefined,
        notes: weekForm.notes || null,
        fertilizer: weekForm.fertilizer || null,
        watering: weekForm.watering || null,
        light_intensity: weekForm.light_intensity || null,
        light_cycle: weekForm.light_cycle || null,
        temperature: weekForm.temperature || null,
      });
      setEditingWeekId(null);
      setWeekForm(emptyWeekForm);
      const w = await getGrowWeeks(id);
      setWeeks(w);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t("common.error"));
    }
  };

  const handleDeleteWeek = async () => {
    if (!deleteTarget || deleteTarget.type !== "week" || !deleteTarget.id || !id) return;
    try {
      await deleteGrowWeek(id, deleteTarget.id);
      const w = await getGrowWeeks(id);
      setWeeks(w);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t("common.error"));
    }
  };

  const handleCreateHarvest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setError("");
    try {
      const h = await createGrowHarvest(id, {
        harvest_date: harvestForm.harvest_date || undefined,
        weight: harvestForm.weight ? parseFloat(harvestForm.weight) : null,
        notes: harvestForm.notes || undefined,
      });
      for (const file of newHarvestFiles) {
        await uploadGrowHarvestImage(id, file);
      }
      setHarvest(h);
      setHarvestForm({
        harvest_date: h.harvest_date,
        weight: h.weight?.toString() ?? "",
        notes: h.notes ?? "",
      });
      setNewHarvestFiles([]);
      setShowHarvestForm(false);
      const imgs = await getGrowImages(id);
      setImages(imgs);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t("common.error"));
    }
  };

  const handleUpdateHarvest = async () => {
    if (!id || !harvest) return;
    setError("");
    try {
      const h = await updateGrowHarvest(id, {
        harvest_date: harvestForm.harvest_date || undefined,
        weight: harvestForm.weight ? parseFloat(harvestForm.weight) : null,
        notes: harvestForm.notes || undefined,
      });
      setHarvest(h);
      setShowHarvestForm(false);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t("common.error"));
    }
  };

  const handleDeleteHarvest = async () => {
    if (!id) return;
    try {
      await deleteGrowHarvest(id);
      setHarvest(null);
      setHarvestForm(emptyHarvestForm);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t("common.error"));
    }
  };

  const handleWeekImageUpload = async (weekId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !id) return;
    setUploadingWeekId(weekId);
    setError("");
    try {
      await uploadGrowWeekImage(id, weekId, file);
      const imgs = await getGrowImages(id);
      setImages(imgs);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t("common.upload_failed"));
    } finally {
      setUploadingWeekId(null);
    }
  };

  const handleHarvestImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !id) return;
    setUploadingHarvest(true);
    setError("");
    try {
      await uploadGrowHarvestImage(id, file);
      const imgs = await getGrowImages(id);
      setImages(imgs);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t("common.upload_failed"));
    } finally {
      setUploadingHarvest(false);
    }
  };

  const exportPdf = async () => {
    if (!grow) return;
    setError("");
    setPdfProgress(0);
    try {
      const result = await growPdf(grow, strain, weeks, harvest, images, t, setPdfProgress, i18n.language);
      if (!result) {
        setError(t("grows.pdf_too_large"));
        return;
      }
      const link = document.createElement("a");
      link.href = URL.createObjectURL(result.blob);
      link.download = `grow-${grow.name.replace(/[^a-zA-Z0-9]/g, "-")}-${new Date().toISOString().slice(0, 10)}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
      if (result.missing) setError(t("grows.pdf_missing", { count: result.missing }));
    } catch {
      setError(t("grows.pdf_error"));
    } finally {
      setPdfProgress(null);
    }
  };

  const weekImages = (weekId: string) =>
    images.filter((img) => img.grow_week_id === weekId);

  const harvestImages = () =>
    images.filter((img) => img.grow_harvest_id !== null);

  if (!grow && !error) return <p style={{ padding: 32, color: "var(--neutral-400)" }}>{t("common.loading")}</p>;
  if (!grow) return <div className="alert alert-error">{error}</div>;

  return (
    <div>
      <div className="page-header">
        <div>
          <button className="btn btn-secondary btn-sm" onClick={() => navigate("/grows")} style={{ marginBottom: 8 }}>
            <ArrowLeft size={17} aria-hidden="true" /> {t("common.back")}
          </button>
          <h1>{grow.name}</h1>
          <span className={`badge badge-${grow.status}`} style={{ marginLeft: 8, verticalAlign: "middle" }}>
            {t(`grows.status_${grow.status}`)}
          </span>
          {strain && (
            <span style={{ marginLeft: 12, color: "var(--neutral-500)", fontSize: "0.9rem" }}>
              {strain.name}
            </span>
          )}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button className="btn btn-secondary" disabled={pdfProgress !== null} onClick={exportPdf}>
            <FileDown size={17} aria-hidden="true" />
            {pdfProgress === null ? t("grows.pdf_export") : `PDF · ${pdfProgress}/${images.length}`}
          </button>
          <button className="btn btn-primary" onClick={handleSaveGrow} disabled={savingGrow || !!(firstStart && deduct === undefined)}>
            {saved ? <><Check size={17} aria-hidden="true" /> {t("common.saved")}</> : t("common.save")}
          </button>
        </div>
      </div>
      {error && <div className="alert alert-error">{error}</div>}

      <div className="form-card">
        <h2 style={{ marginBottom: 16 }}>{t("grows.overview")}</h2>
        <div className="detail-grid">
          <div className="form-row">
            <label className="label">{t("grows.name")}</label>
            <input className="input" value={growForm.name} onChange={(e) => setGrowForm({ ...growForm, name: e.target.value })} />
          </div>
          <div className="form-row">
            <label className="label">{t("grows.status")}</label>
            <select className="select" value={growForm.status} onChange={(e) => { setDeduct(undefined); setGrowForm({ ...growForm, status: e.target.value }); }}>
              <option value="planned">{t("grows.status_planned")}</option>
              <option value="ongoing">{t("grows.status_ongoing")}</option>
              <option value="completed">{t("grows.status_completed")}</option>
              <option value="failed">{t("grows.status_failed")}</option>
            </select>
          </div>
          {firstStart && <div style={{ gridColumn: "1 / -1" }}>
            <SeedDecision stock={strain?.seed_count ?? 0} value={deduct} onChange={setDeduct} />
          </div>}
          <div className="form-row">
            <label className="label">{t("grows.start_date")}</label>
            <input className="input" type="date" value={growForm.start_date} onChange={(e) => setGrowForm({ ...growForm, start_date: e.target.value })} />
          </div>
          <div className="form-row">
            <label className="label">{t("grows.end_date")}</label>
            <input className="input" type="date" value={growForm.end_date} onChange={(e) => setGrowForm({ ...growForm, end_date: e.target.value })} />
          </div>
          <div className="form-row">
            <label className="label">{t("grows.medium")}</label>
            <input className="input" value={growForm.medium} onChange={(e) => setGrowForm({ ...growForm, medium: e.target.value })} placeholder={t("grows.medium_placeholder")} />
          </div>
          <div className="form-row">
            <label className="label">{t("grows.lighting")}</label>
            <input className="input" value={growForm.lighting} onChange={(e) => setGrowForm({ ...growForm, lighting: e.target.value })} placeholder={t("grows.lighting_placeholder")} />
          </div>
          <div className="form-row">
            <label className="label">{t("grows.nutrients")}</label>
            <input className="input" value={growForm.nutrients} onChange={(e) => setGrowForm({ ...growForm, nutrients: e.target.value })} placeholder={t("grows.nutrients_placeholder")} />
          </div>
        </div>
        <div className="form-row">
          <label className="label">{t("grows.notes")}</label>
          <textarea className="textarea" value={growForm.notes} onChange={(e) => setGrowForm({ ...growForm, notes: e.target.value })} rows={3} />
        </div>
      </div>

      {images.length > 0 && (
        <div className="form-card" style={{ padding: 0, overflow: "hidden" }}>
          <div className="cover-image">
            <img src={getGrowImageUrl(images[0].id, "thumb")} alt=""
              onClick={() => setLightboxImage(images[0])}
              style={{ width: "100%", display: "block", cursor: "pointer" }} />
          </div>
          {images.length > 1 && (
            <div style={{ padding: 12 }}>
              <div className="image-grid">
                {images.slice(1).map((img) => (
                  <img key={img.id} src={getGrowImageUrl(img.id, "thumb")} alt=""
                    onClick={() => setLightboxImage(img)}
                    className="image-grid-thumb" />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="form-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <h2 style={{ margin: 0 }}>{t("grows.journal")}</h2>
          <button className="btn btn-secondary btn-sm" onClick={() => {
            if (!showAddWeek) {
              const today = localToday();
              setNewWeekForm({ ...emptyWeekForm, entry_date: today < grow.start_date ? grow.start_date : today });
            }
            setNewWeekFiles([]);
            setShowAddWeek(!showAddWeek);
          }}>
            {showAddWeek ? t("common.cancel") : `+ ${t("grows.add_week")}`}
          </button>
        </div>

        {showAddWeek && (
          <form onSubmit={handleAddWeek} style={{ marginBottom: 20, padding: 16, background: "var(--neutral-50)", borderRadius: "var(--radius-sm)" }}>
            <div className="detail-grid">
              <JournalDate start={grow.start_date} value={newWeekForm.entry_date}
                  onChange={entry_date => setNewWeekForm({ ...newWeekForm, entry_date })} />
              <div className="form-row">
                <label className="label">{t("grows.fertilizer")}</label>
                  <input className="input" value={newWeekForm.fertilizer}
                  onChange={(e) => setNewWeekForm({ ...newWeekForm, fertilizer: e.target.value })} placeholder={t("grows.fertilizer_placeholder")} />
              </div>
              <div className="form-row">
                <label className="label">{t("grows.watering")}</label>
                <input className="input" value={newWeekForm.watering}
                  onChange={(e) => setNewWeekForm({ ...newWeekForm, watering: e.target.value })} placeholder={t("grows.watering_placeholder")} />
              </div>
              <div className="form-row">
                <label className="label">{t("grows.light_intensity")}</label>
                <input className="input" value={newWeekForm.light_intensity}
                  onChange={(e) => setNewWeekForm({ ...newWeekForm, light_intensity: e.target.value })} placeholder={t("grows.light_intensity_placeholder")} />
              </div>
              <div className="form-row">
                <label className="label">{t("grows.light_cycle")}</label>
                <input className="input" value={newWeekForm.light_cycle}
                  onChange={(e) => setNewWeekForm({ ...newWeekForm, light_cycle: e.target.value })} placeholder={t("grows.light_cycle_placeholder")} />
              </div>
              <div className="form-row">
                <label className="label">{t("grows.temperature")}</label>
                <input className="input" value={newWeekForm.temperature}
                  onChange={(e) => setNewWeekForm({ ...newWeekForm, temperature: e.target.value })} placeholder={t("grows.temperature_placeholder")} />
              </div>
            </div>
            <div className="form-row">
              <label className="label">{t("grows.notes")}</label>
              <textarea className="textarea" value={newWeekForm.notes}
                onChange={(e) => setNewWeekForm({ ...newWeekForm, notes: e.target.value })} rows={2} />
            </div>
            <div className="form-row">
              <label className="label">{t("grows.images")}</label>
              <input className="input" type="file" accept="image/*" multiple
                onChange={(e) => setNewWeekFiles(Array.from(e.target.files || []))} />
            </div>
            <button type="submit" className="btn btn-primary" style={{ marginTop: 8 }}>{t("grows.add_week")}</button>
          </form>
        )}

        {weeks.length === 0 && !showAddWeek && (
          <p style={{ color: "var(--neutral-400)", textAlign: "center", padding: 24 }}>
            {t("grows.no_weeks")}
          </p>
        )}

        {weeks.map((week) => (
          <div key={week.id} style={{
            border: "1px solid var(--neutral-200)",
            borderRadius: "var(--radius-sm)",
            padding: 16, marginBottom: 12,
          }}>
            {editingWeekId === week.id ? (
              <form onSubmit={event => { event.preventDefault(); void saveEditWeek(); }}>
                <div className="detail-grid">
                  <JournalDate start={grow.start_date} value={weekForm.entry_date} legacyWeek={week.entry_date ? undefined : week.week_number}
                  onChange={entry_date => setWeekForm({ ...weekForm, entry_date })} />
                  <div className="form-row">
                    <label className="label">{t("grows.fertilizer")}</label>
                    <input className="input" value={weekForm.fertilizer}
                      onChange={(e) => setWeekForm({ ...weekForm, fertilizer: e.target.value })} />
                  </div>
                  <div className="form-row">
                    <label className="label">{t("grows.watering")}</label>
                    <input className="input" value={weekForm.watering}
                      onChange={(e) => setWeekForm({ ...weekForm, watering: e.target.value })} />
                  </div>
                  <div className="form-row">
                    <label className="label">{t("grows.light_intensity")}</label>
                    <input className="input" value={weekForm.light_intensity}
                      onChange={(e) => setWeekForm({ ...weekForm, light_intensity: e.target.value })} />
                  </div>
                  <div className="form-row">
                    <label className="label">{t("grows.light_cycle")}</label>
                    <input className="input" value={weekForm.light_cycle}
                      onChange={(e) => setWeekForm({ ...weekForm, light_cycle: e.target.value })} />
                  </div>
                  <div className="form-row">
                    <label className="label">{t("grows.temperature")}</label>
                    <input className="input" value={weekForm.temperature}
                      onChange={(e) => setWeekForm({ ...weekForm, temperature: e.target.value })} />
                  </div>
                </div>
                <div className="form-row">
                  <label className="label">{t("grows.notes")}</label>
                  <textarea className="textarea" value={weekForm.notes}
                    onChange={(e) => setWeekForm({ ...weekForm, notes: e.target.value })} rows={2} />
                </div>
                <div style={{ marginTop: 8, display: "flex", gap: 8 }}>
                  <button className="btn btn-primary btn-sm" type="submit">{t("common.save")}</button>
                  <button className="btn btn-secondary btn-sm" type="button" onClick={cancelEditWeek}>{t("common.cancel")}</button>
                </div>
              </form>
            ) : (
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
                  <h3 style={{ margin: 0, fontSize: "1rem" }}>{t("grows.week_number", { number: week.week_number })}
                    {week.entry_date && <time dateTime={week.entry_date}> · {displayDate(week.entry_date, i18n.language)}</time>}
                  </h3>
                  <div style={{ display: "flex", gap: 4 }}>
                    <button className="btn-icon" onClick={() => startEditWeek(week)} title={t("common.edit")}><Pencil size={16} aria-hidden="true" /></button>
                    <button className="btn-icon btn-icon-danger" onClick={() => setDeleteTarget({ type: "week", id: week.id })} title={t("common.delete")}><Trash2 size={17} aria-hidden="true" /></button>
                  </div>
                </div>
                <div className="detail-grid" style={{ fontSize: "0.9rem" }}>
                  {week.fertilizer && <div><strong>{t("grows.fertilizer")}:</strong> {week.fertilizer}</div>}
                  {week.watering && <div><strong>{t("grows.watering")}:</strong> {week.watering}</div>}
                  {week.light_intensity && <div><strong>{t("grows.light_intensity")}:</strong> {week.light_intensity}</div>}
                  {week.light_cycle && <div><strong>{t("grows.light_cycle")}:</strong> {week.light_cycle}</div>}
                  {week.temperature && <div><strong>{t("grows.temperature")}:</strong> {week.temperature}</div>}
                </div>
                {week.notes && <p style={{ margin: "8px 0 0", color: "var(--neutral-600)" }}>{week.notes}</p>}

                {weekImages(week.id).length > 0 && (
                  <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                    {weekImages(week.id).map((img) => (
                      <img key={img.id} src={getGrowImageUrl(img.id, "thumb")}
                        alt={img.file_name} style={{ width: 80, height: 80, objectFit: "cover", borderRadius: "var(--radius-sm)" }} />
                    ))}
                  </div>
                )}
                <label className="btn btn-secondary btn-sm" style={{ cursor: "pointer", marginTop: 8, display: "inline-block" }}>
                  {uploadingWeekId === week.id ? "..." : t("grows.upload_image")}
                  <input type="file" accept="image/*" onChange={(e) => handleWeekImageUpload(week.id, e)} style={{ display: "none" }} disabled={uploadingWeekId === week.id} />
                </label>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="form-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <h2 style={{ margin: 0 }}>{t("grows.harvest")}</h2>
          {harvest ? (
            <div style={{ display: "flex", gap: 4 }}>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowHarvestForm(!showHarvestForm)}>
                {showHarvestForm ? t("common.cancel") : t("common.edit")}
              </button>
              <button className="btn btn-secondary btn-sm btn-icon-danger" style={{ border: "1px solid var(--danger)" }} onClick={() => setDeleteTarget({ type: "harvest" })}>
                <Trash2 size={17} aria-hidden="true" /> {t("common.delete")}
              </button>
            </div>
          ) : (
            <button className="btn btn-secondary btn-sm" onClick={() => setShowHarvestForm(!showHarvestForm)}>
              {showHarvestForm ? t("common.cancel") : `+ ${t("grows.add_harvest")}`}
            </button>
          )}
        </div>

        {showHarvestForm && (
          <form onSubmit={harvest ? handleUpdateHarvest : handleCreateHarvest} style={{ marginBottom: 20, padding: 16, background: "var(--neutral-50)", borderRadius: "var(--radius-sm)" }}>
            <div className="detail-grid">
              <div className="form-row">
                <label className="label">{t("grows.harvest_date")}</label>
                <input className="input" type="date" value={harvestForm.harvest_date}
                  onChange={(e) => setHarvestForm({ ...harvestForm, harvest_date: e.target.value })} required />
              </div>
              <div className="form-row">
                <label className="label">{t("grows.weight")} ({t("common.grams")})</label>
                <input className="input" type="number" step="0.1" min="0" value={harvestForm.weight}
                  onChange={(e) => setHarvestForm({ ...harvestForm, weight: e.target.value })} />
              </div>
            </div>
            <div className="form-row">
              <label className="label">{t("grows.notes")}</label>
              <textarea className="textarea" value={harvestForm.notes}
                onChange={(e) => setHarvestForm({ ...harvestForm, notes: e.target.value })} rows={2} />
            </div>
            {!harvest && (
              <div className="form-row">
                <label className="label">{t("grows.images")}</label>
                <input className="input" type="file" accept="image/*" multiple
                  onChange={(e) => setNewHarvestFiles(Array.from(e.target.files || []))} />
              </div>
            )}
            <button type="submit" className="btn btn-primary" style={{ marginTop: 8 }}>
              {harvest ? t("common.save") : t("grows.add_harvest")}
            </button>
          </form>
        )}

        {harvest && !showHarvestForm && (
          <div>
            <div className="detail-grid" style={{ fontSize: "0.9rem" }}>
              <div><strong>{t("grows.harvest_date")}:</strong> {harvest.harvest_date}</div>
              {harvest.weight != null && <div><strong>{t("grows.weight")}:</strong> {harvest.weight}{t("common.grams")}</div>}
            </div>
            {harvest.notes && <p style={{ margin: "8px 0 0", color: "var(--neutral-600)" }}>{harvest.notes}</p>}

            {harvestImages().length > 0 && (
              <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                {harvestImages().map((img) => (
                  <img key={img.id} src={getGrowImageUrl(img.id)}
                    alt={img.file_name} style={{ width: 80, height: 80, objectFit: "cover", borderRadius: "var(--radius-sm)" }} />
                ))}
              </div>
            )}
            <label className="btn btn-secondary btn-sm" style={{ cursor: "pointer", marginTop: 8, display: "inline-block" }}>
              {uploadingHarvest ? "..." : t("grows.upload_image")}
              <input type="file" accept="image/*" onChange={handleHarvestImageUpload} style={{ display: "none" }} disabled={uploadingHarvest} />
            </label>
          </div>
        )}

        {!harvest && !showHarvestForm && (
          <p style={{ color: "var(--neutral-400)", textAlign: "center", padding: 24 }}>
            {t("grows.no_harvest")}
          </p>
        )}
      </div>

      {images.length > 0 && (
        <div className="form-card">
          <h2 style={{ marginBottom: 16 }}>{t("grows.gallery")}</h2>
          <div className="image-grid">
            {images.map((img) => (
              <img key={img.id} src={getGrowImageUrl(img.id, "thumb")} alt={img.file_name}
                onClick={() => setLightboxImage(img)}
                className="image-grid-thumb" />
            ))}
          </div>
        </div>
      )}

      {lightboxImage && <Lightbox
        image={lightboxImage}
        images={images}
        onClose={() => setLightboxImage(null)}
        onNavigate={setLightboxImage}
        getImageUrl={getGrowImageUrl}
      />}

      <ConfirmModal
        open={deleteTarget !== null}
        title={deleteTarget?.type === "week" ? t("grows.edit_week") : t("grows.edit_harvest")}
        message={deleteTarget?.type === "week" ? t("grows.delete_confirm_msg") : t("grows.delete_confirm_msg")}
        confirmLabel={t("common.delete")}
        cancelLabel={t("common.cancel")}
        onConfirm={deleteTarget?.type === "week" ? handleDeleteWeek : handleDeleteHarvest}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
