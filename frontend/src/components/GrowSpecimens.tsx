import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { collection, type Item } from "../api/collection";

export default function GrowSpecimens({ strainId, growId }: { strainId: string; growId: string }) {
  const { t } = useTranslation();
  const [items, setItems] = useState<Pick<Item, "id" | "label">[]>([]);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    collection(strainId)
      .specimens(growId)
      .then((rows) => {
        if (active) setItems(rows);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [strainId, growId]);
  return (
    <div className="collection-actions grow-specimens">
      <Link to={"/collection/" + strainId}>{t("collection.title")}</Link>
      {error && <span role="alert">{t("refs.error")}</span>}
      {items.map((item) => (
        <Link
          className="btn btn-secondary btn-sm"
          key={item.id}
          to={"/collection/" + strainId + "?object=" + item.id}
        >
          {t("collection.specimen")} · {item.label} · {item.id.slice(0, 8)}
        </Link>
      ))}
    </div>
  );
}
