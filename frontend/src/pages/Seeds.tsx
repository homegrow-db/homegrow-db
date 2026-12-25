import { displayDate } from "../utils/journalDate";
import SearchBar from "../components/SearchBar";
import ViewToggle, { type View } from "../components/ViewToggle";
import { useSearch } from "../hooks/useSearch";
import StrainThumbnail from "../components/StrainThumbnail";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowUp, FileDown, Pencil, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { seedPdf } from "../utils/seedPdf";
import { getSeeds, createSeed, updateSeed, deleteSeed } from "../api/seeds";
import { useStrainOptions } from "../hooks/useStrainOptions";
import type { Seed } from "../types";
import ConfirmModal from "../components/ConfirmModal";

export default function Seeds() {
  const { t, i18n } = useTranslation();
  const [seeds, setSeeds] = useState<Seed[]>([]);
  const [view, setView] = useState<View>("grid");
  const [total, setTotal] = useState(0);
  const [form, setForm] = useState({ strain_id: "", quantity: 1 });
  const { search, input } = useSearch();
  const [error, setError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [editSource, setEditSource] = useState("");
  const [editQuantity, setEditQuantity] = useState("1");
  const validQuantity = /^\d+$/.test(editQuantity) && Number.isSafeInteger(Number(editQuantity));
  const [sortBy, setSortBy] = useState("");
  const [sortOrder, setSortOrder] = useState("desc");
  const request = useRef(0);
  const strains = useStrainOptions(setError);

  const load = useCallback(async (search?: string) => {
    try {
      const current = ++request.current;
      const s = await getSeeds({ search, sortBy: sortBy || undefined, sortOrder });
      if (current !== request.current) return;
      setSeeds(s.items);
      setTotal(s.total);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t("common.error"));
    }
  }, [sortBy, sortOrder, t]);

  const handleSort = (field: string) => {
    if (sortBy === field) {
      setSortOrder((o) => (o === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortOrder("asc");
    }
  };

  const refresh = useCallback(() => load(search || undefined), [load, search]);
  useEffect(() => { void refresh(); }, [refresh]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createSeed(form);
      setForm({ strain_id: "", quantity: 1 });
      await refresh();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t("common.error"));
    }
  };

  const handleEdit = (s: Seed) => {
    setEditId(s.id);
    setEditSource(s.source ?? "");
    setEditQuantity(String(s.quantity));
  };

  const handleSaveEdit = async () => {
    if (!editId || !validQuantity) return;
    try {
      await updateSeed(editId, { source: editSource || null, quantity: Number(editQuantity) });
      setEditId(null);
      await refresh();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t("common.error"));
    }
  };

  const handleDelete = async (id: string) => {
    setDeleteTarget(id);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteSeed(deleteTarget);
      await refresh();
    } catch (e: unknown) {
      setError(e instanceof Error && e.message === "Collection reference" ? t("collection.protected") : e instanceof Error ? e.message : t("common.error"));
    } finally {
      setDeleteTarget(null);
    }
  };

  const strainMap = new Map(strains.map((s) => [s.id, s.name]));

  const emptyLabel = search ? t("dashboard.no_results") : t("seeds.no_seeds");
  const quantityField = (
    <input className="input" type="number" min={0} required aria-label={t("seeds.quantity")}
      value={editQuantity} onChange={event => setEditQuantity(event.target.value)} />
  );
  const sourceField = (
    <input className="input" aria-label={t("seeds.source")} value={editSource}
      onChange={event => setEditSource(event.target.value)} autoFocus
      onKeyDown={event => {
        if (event.key === "Enter") void handleSaveEdit();
        if (event.key === "Escape") setEditId(null);
      }} />
  );
  const editActions = (
    <>
      <button className="btn btn-primary btn-sm" disabled={!validQuantity} onClick={handleSaveEdit}>{t("common.save")}</button>
      <button className="btn btn-secondary btn-sm" onClick={() => setEditId(null)}>{t("common.cancel")}</button>
    </>
  );
  const actions = (seed: Seed) => (
    <div className="seed-actions">
      <button className="btn-icon" onClick={() => handleEdit(seed)} title={t("common.edit")}><Pencil size={16} aria-hidden="true" /></button>
      <button className="btn-icon btn-icon-danger" onClick={() => handleDelete(seed.id)} title={t("common.delete")}><Trash2 size={17} aria-hidden="true" /></button>
    </div>
  );

  const sortArrow = (field: string) => {
    if (sortBy !== field) return null;
    const Icon = sortOrder === "asc" ? ArrowUp : ArrowDown;
    return <Icon size={14} aria-hidden="true" />;
  };

  return (
    <div className="search-page">
      <div className="page-header">
        <h1>{t("seeds.title")} ({total})</h1>
        <div className="page-tools">
          <button className="btn btn-secondary" onClick={() => seedPdf(seeds, strainMap, t, i18n.language).save(`seeds-${new Date().toISOString().slice(0, 10)}.pdf`)}>
            <FileDown size={17} aria-hidden="true" /> {t("seeds.pdf_export")}
          </button>
          <ViewToggle view={view} onChange={setView} />
        </div>
      </div>
      <SearchBar placeholder={t("seeds.search_placeholder")} {...input} />
      {error && <div className="alert alert-error">{error}</div>}
      <div className="form-card">
        <form className="inline-form" onSubmit={handleCreate}>
          <select
            className="select"
            value={form.strain_id}
            onChange={(e) => setForm({ ...form, strain_id: e.target.value })}
            required
            style={{ minWidth: 200 }}
          >
            <option value="">{t("seeds.select_strain")}</option>
            {strains.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <input
            className="input"
            type="number"
            value={form.quantity}
            onChange={(e) => setForm({ ...form, quantity: parseInt(e.target.value) || 1 })}
            min={1}
            style={{ width: 80 }}
          />
          <button type="submit" className="btn btn-primary">
            <Plus size={17} aria-hidden="true" /> {t("seeds.create")}
          </button>
        </form>
      </div>
      {seeds.length === 0 ? (
        <p className="seed-empty">{emptyLabel}</p>
      ) : view === "grid" ? (
        <div className="strain-grid">
          {seeds.map(seed => (
            <article key={seed.id} className="strain-tile seed-tile">
              <Link to={`/strains/${seed.strain_id}`}>
                <StrainThumbnail id={seed.strain_id} />
                <div className="strain-tile-body">
                  <h3>{strainMap.get(seed.strain_id) ?? seed.strain_id}</h3>
                  {seed.source && <div className="meta">{t("seeds.source")}: {seed.source}</div>}
                  {seed.purchase_date && <div className="meta">{t("seeds.purchase_date")}: {displayDate(seed.purchase_date, i18n.language)}</div>}
                </div>
              </Link>
              {editId === seed.id ? (
                <div className="seed-editor">
                  <label>{t("seeds.quantity")}{quantityField}</label>
                  <label>{t("seeds.source")}{sourceField}</label>
                  <div className="seed-actions">{editActions}</div>
                </div>
              ) : (
                <div className="strain-tile-footer">
                  <span className="seed-badge">{t("seeds.quantity")}: {seed.quantity}</span>
                  {actions(seed)}
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th className="sortable" onClick={() => handleSort("strain_name")}>
                  {t("seeds.strain")} {sortArrow("strain_name")}
                </th>
                <th className="sortable" onClick={() => handleSort("quantity")}>
                  {t("seeds.quantity")} {sortArrow("quantity")}
                </th>
                <th className="sortable" onClick={() => handleSort("source")}>
                  {t("seeds.source")} {sortArrow("source")}
                </th>
                <th style={{ width: 100 }}>{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {seeds.map(s => (
                <tr key={s.id}>
                  <td style={{ fontWeight: 500, cursor: "pointer" }} onClick={() => handleEdit(s)} title={t("common.edit")}>{strainMap.get(s.strain_id) ?? s.strain_id}</td>
                  <td>
                    {editId === s.id ? quantityField : (
                      <span style={{ cursor: "pointer" }} onClick={() => handleEdit(s)} title={t("common.edit")}>{s.quantity}</span>
                    )}
                  </td>
                  <td>
                    {editId === s.id ? sourceField : (
                      <span style={{ cursor: "pointer" }} onClick={() => handleEdit(s)} title={t("common.edit")}>{s.source || "–"}</span>
                    )}
                  </td>
                  <td>{editId === s.id ? <div className="seed-actions">{editActions}</div> : actions(s)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ConfirmModal
        open={deleteTarget !== null}
        title={t("seeds.delete_confirm_title")}
        message={t("seeds.delete_confirm_msg")}
        confirmLabel={t("common.delete")}
        cancelLabel={t("common.cancel")}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
