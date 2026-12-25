import Provenance from "../components/Provenance";
import ChemicalProfiles from "../components/ChemicalProfiles";
import StrainSources from "../components/StrainSources";
import { MarkdownText } from "../components/MarkdownEditor";
import { ArrowLeft, FileDown, Pencil, X } from "lucide-react";
import { strainPdf } from "../utils/strainPdf";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { Strain } from "../types";
import { getStrain, getStrainImageUrl } from "../api/strains";

export default function StrainView() {
  const { t, i18n } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [strain, setStrain] = useState<Strain | null>(null);
  const [error, setError] = useState("");
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  const [fullUrl, setFullUrl] = useState<string | null>(null);
  const [imageError, setImageError] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!id) return;
    setThumbUrl(getStrainImageUrl(id, "thumb"));
    setFullUrl(getStrainImageUrl(id));
    setImageError(false);
    getStrain(id)
      .then(setStrain)
      .catch((e: Error) => setError(e.message));
  }, [id]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxOpen(false);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [lightboxOpen]);

  const show = (value: string | number | null | undefined) =>
    value != null && value !== "" ? String(value) : "-";

  const handleExportPDF = async () => {
    if (!strain) return;
    setExporting(true);
    try {
      const doc = await strainPdf(strain, imageError ? null : fullUrl, t, i18n.language);
      const slug = strain.name.replace(/[^a-zA-Z0-9]/g, "-").toLowerCase();
      doc.save(`strain-${slug}-${new Date().toISOString().slice(0, 10)}.pdf`);
    } finally {
      setExporting(false);
    }
  };

  if (!strain && !error) return <p style={{ padding: 32, color: "var(--neutral-400)" }}>{t("common.loading")}</p>;
  if (!strain) return <div className="alert alert-error">{error}</div>;

  return (
    <div>
      <div className="page-header">
        <div>
          <button className="btn btn-secondary btn-sm" onClick={() => navigate("/strains")} style={{ marginBottom: 8 }}>
            <ArrowLeft size={17} aria-hidden="true" /> {t("common.back")}
          </button>
          <h1>{strain.name}</h1>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span className="seed-badge">{strain.seed_count} {t("strains.seeds")}</span>
          <span className="seed-badge">{strain.grow_count} {t("strains.grows")}</span>
          <button className="btn btn-secondary" onClick={handleExportPDF} disabled={exporting}>
            <FileDown size={17} aria-hidden="true" /> {exporting ? t("common.loading") : t("strains.export_pdf")}
          </button>
          <button className="btn btn-primary" onClick={() => navigate(`/strains/${strain.id}/edit`)}>
            <Pencil size={16} aria-hidden="true" /> {t("common.edit")}
          </button>
        </div>
      </div>

      <div className="detail-layout">
        <div style={{ flex: 1 }}>
          <div className="form-card">
            <h2 style={{ marginBottom: 16 }}>{t("strains.general_info")}</h2>
            <div className="detail-grid">
              <div className="form-row">
                <label className="label">{t("strains.breeder")}</label>
                <div className="input" style={{ background: "var(--neutral-50)" }}>{show(strain.breeder)}</div>
              </div>
              <div className="form-row">
                <label className="label">{t("strains.genetics")}</label>
                <div className="input" style={{ background: "var(--neutral-50)" }}>{show(strain.genetics)}</div>
              </div>
              <div className="form-row">
                <label className="label">{t("strains.flowering_type")}</label>
                <div className="input" style={{ background: "var(--neutral-50)" }}>{show(strain.flowering_type)}</div>
              </div>
            </div>
          </div>

          <div className="form-card">
            <h2 style={{ marginBottom: 16 }}>{t("strains.strain_details")}</h2>
            {(strain.genetic_origin || strain.aroma || strain.effects) && <p className="profile-note">{t("profiles.legacy")}</p>}
            <div className="detail-grid">
              <div className="form-row">
                <label className="label">{t("strains.genetic_origin")}</label>
                <div className="input" style={{ background: "var(--neutral-50)", minHeight: 60 }}>{show(strain.genetic_origin)}</div>
              </div>
              <div className="form-row">
                <label className="label">{t("strains.aroma")}</label>
                <div className="input" style={{ background: "var(--neutral-50)", minHeight: 60 }}>{show(strain.aroma)}</div>
              </div>
            </div>
            <div className="form-row">
              <label className="label">{t("strains.effects")}</label>
              <div className="input" style={{ background: "var(--neutral-50)", minHeight: 60 }}>{show(strain.effects)}</div>
            </div>
            <div className="form-row">
              <label className="label">{t("strains.description")}</label>
              <div className="input" style={{ background: "var(--neutral-50)", minHeight: 60 }}>{strain.description ? <MarkdownText value={strain.description} /> : "–"}</div>
            </div>
          </div>

          <div className="form-card">
            <h2 style={{ marginBottom: 16 }}>{t("strains.thc")} / {t("strains.cbd")} &amp; {t("strains.flowering_weeks")}</h2>
            <div className="detail-grid">
              <div className="form-row">
                <label className="label">{t("strains.thc")}</label>
                <div className="input" style={{ background: "var(--neutral-50)" }}>{strain.thc_content != null ? `${strain.thc_content}%` : "-"}</div>
              </div>
              <div className="form-row">
                <label className="label">{t("strains.cbd")}</label>
                <div className="input" style={{ background: "var(--neutral-50)" }}>{strain.cbd_content != null ? `${strain.cbd_content}%` : "-"}</div>
              </div>
              <div className="form-row">
                <label className="label">{t("strains.flowering_weeks")}</label>
                <div className="input" style={{ background: "var(--neutral-50)" }}>{show(strain.flowering_weeks)}</div>
              </div>
              <div></div>
            </div>
          </div>
        </div>

        <div className="form-card" style={{ width: 300, flexShrink: 0 }}>
          <h2 style={{ marginBottom: 16 }}>{t("strains.images_gallery")}</h2>
          {thumbUrl && !imageError ? (
            <img
              src={thumbUrl}
              alt={strain.name}
              onError={() => setImageError(true)}
              onClick={() => setLightboxOpen(true)}
              title={t("strains.image_zoom")}
              style={{ width: "100%", borderRadius: "var(--radius-sm)", cursor: "zoom-in" }}
            />
          ) : (
            <div
              style={{
                width: "100%", height: 200, borderRadius: "var(--radius-sm)",
                background: "var(--neutral-100)", display: "flex", alignItems: "center",
                justifyContent: "center", color: "var(--neutral-400)", fontSize: "0.9rem",
              }}
            >
              {t("common.no_image")}
            </div>
          )}
        </div>
      </div>

      <Link className="btn btn-secondary collection-link" to={"/collection/" + strain.id}>{t("collection.title")}</Link>
      <Provenance key={"origin-"+strain.id} strain={strain} />
      <ChemicalProfiles key={"profiles-"+strain.id} id={strain.id} />
      <StrainSources key={strain.id} id={strain.id} />
      {lightboxOpen && (
        <div className="lightbox-overlay" onClick={() => setLightboxOpen(false)}>
          <button className="lightbox-close" aria-label={t("common.close")} onClick={() => setLightboxOpen(false)}><X size={19} aria-hidden="true" /></button>
          <img src={fullUrl ?? undefined} alt={strain.name} onClick={(e) => e.stopPropagation()} className="lightbox-image" />
        </div>
      )}
    </div>
  );
}