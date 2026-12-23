import { localToday } from "../utils/journalDate";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Dna, Leaf, Sprout } from "lucide-react";
import { createStrain, getStrains } from "../api/strains";
import { createSeed } from "../api/seeds";
import { createGrow } from "../api/grows";
import FloweringTypeSelect from "../components/FloweringTypeSelect";
import SeedDecision from "../components/SeedDecision";
import type { Strain } from "../types";

export default function GrowWizard() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [strains, setStrains] = useState<Strain[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState("");
  const [name, setName] = useState("");
  const [type, setType] = useState<Strain["flowering_type"]>(null);
  const [quantity, setQuantity] = useState("1");
  const [addStock, setAddStock] = useState(false);
  const [growName, setGrowName] = useState("");
  const [date, setDate] = useState(localToday);
  const [deduct, setDeduct] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const strain = strains.find(s => s.id === selected);
  const add = !strain?.seed_count || addStock;

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const all: Strain[] = [];
      while (!cancelled) {
        const page = await getStrains(all.length, 500);
        all.push(...page.items);
        if (!page.items.length || all.length >= page.total) break;
      }
      if (!cancelled) {
        setStrains(all);
        setSelected(all.length ? "" : "new");
        setLoading(false);
      }
    }
    load().catch(e => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; };
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (step === 0) {
        if (selected === "new") {
          const created = await createStrain({ name: name.trim(), flowering_type: type });
          setStrains([...strains, created]);
          setSelected(created.id);
          setName("");
          setType(null);
        }
        setStep(1);
      } else if (strain && step === 1) {
        if (add) {
          const seed = await createSeed({ strain_id: strain.id, quantity: Number(quantity) });
          setStrains(strains.map(s => s.id === selected ? { ...s, seed_count: s.seed_count + seed.quantity } : s));
          setAddStock(false);
          setQuantity("1");
        }
        setStep(2);
      } else if (strain && deduct !== undefined) {
        const grow = await createGrow({
          strain_id: strain.id, name: growName.trim(), start_date: date,
          status: "ongoing", deduct_seed: deduct,
        });
        navigate("/grows/" + grow.id, { replace: true });
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : t("common.error");
      setError(message === "grow_start_conflict" ? t("wizard.conflict") : message);
    } finally {
      setBusy(false);
    }
  }

  const steps = [t("grows.strain"), t("seeds.title"), t("wizard.start")];
  const action = step === 2 ? "start" : step === 0 && selected === "new" ? "saveStrain"
    : step === 1 && add ? "saveStock" : "next";
  return (
    <div className="grow-wizard">
      <h1>{t("wizard.title")}</h1>
      <p>{t("wizard.intro")}</p>
      <ol>
        {[Dna, Sprout, Leaf].map((Icon, index) => (
          <li key={index} aria-current={index === step ? "step" : undefined}>
            <Icon size={20} aria-hidden="true" /> {index + 1}. {steps[index]}
          </li>
        ))}
      </ol>
      {error && <div role="alert" className="alert alert-error">{error}</div>}
      {loading ? !error && t("common.loading") : (
        <form className="form-card" onSubmit={submit}>
          <fieldset disabled={busy} className="wizard-fields">
            {step === 0 && <>
              <label>{t("wizard.choose")}
                <select className="select" required value={selected} onChange={e => {
                  setSelected(e.target.value); setAddStock(false); setGrowName(""); setQuantity("1");
                }}>
                  <option value="" disabled>{t("grows.select_strain")}</option>
                  <option value="new">+ {t("strains.create_title")}</option>
                  {strains.map(s => <option key={s.id} value={s.id}>
                    {[s.name, s.breeder, s.flowering_type].filter(Boolean).join(" · ")} ({s.seed_count})
                  </option>)}
                </select>
              </label>
              {selected === "new" && <>
                <label>{t("strains.name")}
                  <input className="input" required maxLength={128} value={name} onChange={e => setName(e.target.value)} />
                </label>
                <label>{t("strains.flowering_type")}
                  <FloweringTypeSelect value={type} onChange={setType} />
                </label>
              </>}
            </>}
            {strain && step > 0 && <h2>{strain.name} · {t("wizard.stock", { stock: strain.seed_count })}</h2>}
            {step === 1 && strain && <>
              {strain.seed_count > 0 && <label>
                <input type="checkbox" checked={addStock} onChange={e => setAddStock(e.target.checked)} />
                {" "}{t("wizard.addMore")}
              </label>}
              {add && <label>{t("wizard.quantity")}
                <input className="input" type="number" min={1} required value={quantity} onChange={e => setQuantity(e.target.value)} />
              </label>}
            </>}
            {step === 2 && strain && <>
              <label>{t("grows.name")}
                <input className="input" required maxLength={128} value={growName} onChange={e => setGrowName(e.target.value)} />
              </label>
              <label>{t("grows.start_date")}
                <input className="input" type="date" required value={date} onChange={e => setDate(e.target.value)} />
              </label>
              <SeedDecision stock={strain.seed_count} value={deduct} onChange={setDeduct} />
            </>}
            <div className="wizard-actions">
              {step > 0 && <button className="btn btn-secondary" type="button" onClick={() => {
                setStep(step - 1); setDeduct(undefined); setError("");
              }}>{t("common.back")}</button>}
              <button className="btn btn-primary" type="submit"
                disabled={step === 0 ? !selected || (selected === "new" && !name.trim()) : step === 2 && (!growName.trim() || deduct === undefined)}>
                {busy ? t("common.loading") : t("wizard." + action)}
              </button>
            </div>
          </fieldset>
        </form>
      )}
      {!busy && <Link to="/grows">{t("wizard.exit")}</Link>}
    </div>
  );
}
