import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { BookOpen } from "lucide-react";
import { references, type Source } from "../api/sources";
import SourceEditor from "../components/SourceEditor";
import SearchBar from "../components/SearchBar";

export default function Sources() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [skip, setSkip] = useState(0);
  const [rows, setRows] = useState<Source[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      references
        .search(q, skip)
        .then((page) => {
          if (active) {
            setRows(page.items);
            setTotal(page.total);
            setError(false);
          }
        })
        .catch(() => {
          if (active) setError(true);
        });
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [q, skip]);
  return (
    <div className="search-page references">
      <div className="page-header">
        <h1>
          {t("nav.sources")} ({total})
        </h1>
      </div>
      <SearchBar
        placeholder={t("refs.search")}
        value={q}
        onChange={(v) => {
          setQ(v);
          setSkip(0);
        }}
        onSubmit={() => setSkip(0)}
      />
      <div className="reference-grid">
        <section className="form-card">
          <h2>{t("refs.library")}</h2>
          {error ? <p role="alert">{t("refs.error")}</p> : rows.length === 0 && <p>{t("refs.empty")}</p>}
          {rows.map((s) => (
            <Link className="reference-row" key={s.id} to={"/library/" + s.id}>
              <BookOpen size={19} />
              <span>
                <strong>{s.title}</strong>
                <small>
                  {t("refs." + s.source_type)} · {t("refs." + s.visibility)} · v{s.version}
                  {s.withdrawn_at && " · " + t("research.withdrawn")}
                </small>
              </span>
            </Link>
          ))}
          {skip > 0 && (
            <button className="btn btn-secondary" onClick={() => setSkip(skip - 20)}>
              {t("refs.prev")}
            </button>
          )}
          {skip + 20 < total && (
            <button className="btn btn-secondary" onClick={() => setSkip(skip + 20)}>
              {t("refs.next")}
            </button>
          )}
        </section>
        <SourceEditor saved={(s) => navigate("/library/" + s.id)} />
      </div>
    </div>
  );
}
