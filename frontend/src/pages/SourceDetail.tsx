import { api } from "../api/client";
import { useState, useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { references, type Source, type Statement } from "../api/sources";
import { useAuth } from "../context/AuthContext";
import SourceEditor from "../components/SourceEditor";
import AssertionEditor from "../components/AssertionEditor";

function Citation({ item }: { item: Source }) {
  const { t } = useTranslation();
  return (
    <div className="citation">
      <strong>{item.title}</strong>
      <small>
        {t("refs." + item.source_type)} · {t("refs." + item.visibility)} · v{item.version} ·{" "}
        {new Date(item.created_at + "Z").toLocaleString()}
      </small>
      {item.url && (
        <a href={item.url} target="_blank" rel="noopener noreferrer">
          {item.url}
        </a>
      )}
      {item.document_ref && (
        <p>
          {t("refs.document")} · {item.document_ref}
        </p>
      )}
      {item.locator && (
        <p>
          {t("refs.locator")} · {item.locator}
        </p>
      )}
      {item.retrieved_at && (
        <p>
          {t("refs.retrieved")} · {item.retrieved_at}
        </p>
      )}
      {item.notes && <p>{item.notes}</p>}
    </div>
  );
}

function StatementCard({
  item,
  source,
  saved,
}: {
  item: Statement;
  source: Source;
  saved: (item: Statement) => void;
}) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [versions, setVersions] = useState<Statement[]>([]);
  const [error, setError] = useState(false);
  function show(a: Statement) {
    return (
      <div className="citation" key={a.version}>
        <p>{a.raw_statement}</p>
        {a.effect && (
          <small>
            {t("research." + a.effect)} · {t("research." + a.polarity)}
          </small>
        )}
        <small>
          {t("refs.unreviewed")} · v{a.version} · {new Date(a.created_at + "Z").toLocaleString()}
        </small>
        <small>
          {a.source_title} · v{a.source_version} {a.locator && " · " + a.locator}
        </small>
      </div>
    );
  }
  return (
    <article className="statement-card">
      {show(item)}
      <button
        disabled={!!source.withdrawn_at}
        className="btn btn-secondary btn-sm statement-edit"
        onClick={() => setEditing(!editing)}
      >
        {t(editing ? "refs.cancel" : "refs.correct")}
      </button>
      {editing && <AssertionEditor source={source} current={item} saved={saved} />}
      {item.version > 1 && (
        <details
          onToggle={(e) => {
            if (e.currentTarget.open)
              references
                .versions(item.id)
                .then(setVersions)
                .catch(() => setError(true));
          }}
        >
          <summary>{t("refs.history")}</summary>
          {error && <p role="alert">{t("refs.error")}</p>}
          {versions.slice(1).map(show)}
        </details>
      )}
    </article>
  );
}

export default function SourceDetail() {
  const { id = "" } = useParams();
  const { t } = useTranslation();
  const { user } = useAuth();
  const [history, setHistory] = useState<Source[]>([]);
  const [items, setItems] = useState<Statement[]>([]);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    Promise.all([references.history(id), references.statements(id)])
      .then(([sources, rows]) => {
        if (active) {
          setHistory(sources);
          setItems(rows);
          setError(false);
          setEditing(false);
        }
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [id]);
  const source = history[0];
  const saved = (a: Statement) => setItems((old) => [a, ...old.filter((v) => v.id !== a.id)]);
  return (
    <div className="references">
      <Link className="btn btn-secondary" to="/library">
        ← {t("nav.sources")}
      </Link>
      {error ? (
        <p role="alert">{t("refs.error")}</p>
      ) : (
        source?.id === id && (
          <div className="reference-grid">
            <section className="form-card">
              <h2>{t("refs.reference")}</h2>
              <Citation item={source} />
              {!source.withdrawn_at && (source.visibility === "private" || user?.is_superuser) && (
                <button className="btn btn-secondary btn-sm" onClick={() => setEditing(!editing)}>
                  {t(editing ? "refs.cancel" : "refs.correct")}
                </button>
              )}
              {editing && (
                <SourceEditor
                  source={source}
                  saved={(s) => {
                    setHistory([s, ...history]);
                    setEditing(false);
                  }}
                />
              )}
              {source.withdrawn_at ? (
                <p>{t("research.withdrawn")}</p>
              ) : (
                (source.visibility === "private" || user?.is_superuser) && (
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={async () => {
                      if (!confirm(t("research.confirm"))) return;
                      try {
                        await api.post("/sources/" + source.id + "/withdraw", {
                          expected_version: source.version,
                        });
                        setEditing(false);
                        setHistory(await references.history(source.id));
                      } catch {
                        setError(true);
                      }
                    }}
                  >
                    {t("research.withdraw")}
                  </button>
                )
              )}
              {history.length > 1 && (
                <details>
                  <summary>{t("refs.history")}</summary>
                  {history.slice(1).map((s) => (
                    <Citation key={s.version} item={s} />
                  ))}
                </details>
              )}
            </section>
            <section className="form-card">
              <h2>{t("refs.statements")}</h2>
              <p>{t("refs.hint")}</p>
              {!source.withdrawn_at && <AssertionEditor source={source} saved={saved} />}
              {items.map((a) => (
                <StatementCard key={a.id + ":" + a.version} item={a} source={source} saved={saved} />
              ))}
            </section>
          </div>
        )
      )}
    </div>
  );
}
