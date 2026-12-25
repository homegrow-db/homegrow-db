import { CircleHelp, X } from "lucide-react";
import { Link } from "react-router-dom";
import { useState } from "react";
import { useTranslation } from "react-i18next";

const HELP_DE = `
**1. Sorte wählen**
Öffne den Grow-Assistenten auf dem Dashboard oder unter Grows. Wähle eine Sorte aus oder speichere eine neue. Breeder, Genetik und Fotos kannst du unter Strains ergänzen.

**2. Samen eintragen**
Nutze deinen vorhandenen Bestand oder gib die Anzahl zusätzlicher Samen ein. Gespeicherte Einträge bleiben erhalten, wenn du den Assistenten verlässt.

**3. Grow starten**
Gib Namen und Startdatum ein. Entscheide, ob ein Samen automatisch abgezogen werden soll oder du den Bestand später unter Samen selbst korrigierst. Zum Start brauchst du in beiden Fällen mindestens einen Samen dieser Sorte.

**Später starten**
Unter Grows kannst du mit „Nur planen“ einen Grow ohne Abbuchung anlegen. Öffne den Eintrag und ändere den Status auf „Aktiv“, wenn du starten möchtest. Wähle die Buchungsart und speichere. Danach kannst du Wochen, Bilder und Ernte dokumentieren.

**Sammlung**
Wähle die Sorte und lege eine Akzession an. Füge pro Lieferung ein Los hinzu und verknüpfe den passenden Sameneintrag. Unter einem Los kannst du einzelne Exemplare anlegen und mehrere demselben Grow zuordnen. Wähle vor einer Beobachtung das Los oder das Exemplar. Die Zuordnung ändert keine Mengen.

**Quellen und Herkunftsgraph**
Erfasse unter Quellen den Beleg und die Originalaussage. Öffne die Sorte unter Strains und wähle unter „Herkunft und Quellen“ die Aktion „Herkunftsangabe dokumentieren“. Speichere alternative Angaben unter getrennten Hypothesen. Im Herkunftsgraphen führt ein Klick auf den Pfeil zurück zum Beleg.

**Terpene und Fragensuche**
Schlage unter Terpene den Stoff nach. Öffne die Sorte unter Strains, füge ein Terpenprofil mit Quelle hinzu und suche über den Stofffilter. Für direkte Treffer in „Fragen zu Strains und Forschung“ auf dem Dashboard ordnest du einer Hersteller- oder Erfahrungsaussage unter Quellen ein Thema zu und verknüpfst sie am Strain.

**Freitextsuche**

Nur das Suchfeld auf dem Dashboard durchsucht alle Textfelder vollständig:
\u2022 Strains: Name, Breeder, Genetik, Genetic Origin, Effekte, Aroma, Beschreibung
\u2022 Grows: Name, Notizen, Medium, Beleuchtung, Nährstoffe, Datum

Gib einfach einen Begriff ein - die Ergebnisse erscheinen sofort.
`;

const HELP_EN = `
**1. Choose a strain**
Open the Grow wizard on the dashboard or under Grows. Choose an existing strain or save a new one. You can add the breeder, genetics and photos under Strains.

**2. Record your seeds**
Use existing stock or enter the number of additional seeds. Saved entries are kept when you leave the wizard.

**3. Start the grow**
Enter a name and a start date. Choose automatic deduction of one seed or update the quantity yourself under Seeds. Both options require at least one seed of the selected strain.

**Plan for later**
Use Plan only under Grows. When ready, open the grow, change its status to ongoing, choose a stock option and save. You can then record journal entries, photos and the harvest.

**Collection**
Select a strain and create an accession. Add a lot for each delivery and link its seed record. Add individual specimens under the lot. Several can share a grow. Select the lot or specimen before recording an observation. Linking records leaves stock unchanged.

**Sources and provenance graph**
Save the source and original statement under Sources. Open the strain under Strains and choose Document provenance under Provenance and sources. Save conflicting accounts under separate hypotheses. Select an arrow in Provenance graph to check the source.

**Terpenes and research**
Look up the compound under Terpenes. Open the strain, add a terpene profile with its source and find it using Compound filters. For direct matches in Questions about strains and research on the dashboard, assign a topic to a breeder or personal statement under Sources and link it to the strain.

**Text search**
Use the dashboard to search across strains, grow names, notes, lighting and dates.
`;

export default function HelpButton() {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button className="help-btn" onClick={() => setOpen(true)} title={t("nav.help")}><CircleHelp size={20} aria-hidden="true" /></button>
      {open && (
        <div className="help-overlay" onClick={() => setOpen(false)}>
          <div className="help-modal" onClick={(e) => e.stopPropagation()}>
            <button className="help-close" aria-label={t("common.close")} onClick={() => setOpen(false)}><X size={19} aria-hidden="true" /></button>
            <div className="help-content">
              <Link className="btn btn-primary" to="/wizard" onClick={() => setOpen(false)}>{t("wizard.title")}</Link>
              {(i18n.language.startsWith("de") ? HELP_DE : HELP_EN).split("\n").map((line, i) => {
                if (line.startsWith("**") && line.endsWith("**")) {
                  return <h2 key={i}>{line.slice(2, -2)}</h2>;
                }
                if (line.startsWith("- ")) {
                  return <li key={i} style={{ marginLeft: 20 }}>{line.slice(2)}</li>;
                }
                if (line.trim() === "") return <br key={i} />;
                return <p key={i}>{line}</p>;
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
