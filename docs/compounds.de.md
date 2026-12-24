# Terpene und Terpenoide

## Erste Freigabe

Öffne als Administrator **Terpene → Vorschau öffnen**. Klappe die Einträge auf und prüfe Bezeichnungen, Stoffklasse, Isomerangaben, Aromabeschreibungen und Quellen. **Katalog d4-v1 freigeben** veröffentlicht die Liste und zwei Fachquellen für alle angemeldeten Nutzer dieser Installation. Das Öffnen der Vorschau speichert nichts. Die Freigabe ist dauerhaft und kann im Web nicht zurückgenommen werden.

Die Freigabe legt 25 Einträge aus dem bereitgestellten Recherchekatalog D4 und eine übergeordnete Identität für Limonen ohne Isomerangabe an. Diese Liste ist eine Auswahl. Es gibt keine automatische Zuordnung zu Strains, Samen, Grows oder Messwerten.

## Recherche

- Suche nach der deutschen oder internationalen Bezeichnung oder einem Synonym wie „Eucalyptol“. „alpha pinene“ und „α-Pinen“ finden denselben Stoff.
- Kombiniere Stoffklasse und Identität. „Teilweise spezifiziert“ bedeutet beispielsweise, dass α- und β-Pinen unterschieden sind, aber das jeweilige Enantiomer offenbleibt.
- Öffne eine Stoffkarte. Über **Limonen-Einträge vergleichen** lassen sich die allgemeine und die D-Form zusammen anzeigen. Bei einem unspezifischen Bericht bleibt die genaue Form unbekannt.
- Ein fehlender Aromabeleg lässt den Geruch offen. Ein Hinweis zur Stoffgruppe ist keine Messung eines einzelnen Isomers. Wirkungen werden in dieser Etappe nicht bewertet.
- Unter **Zur Quelle** findest du die zitierte Versionsnummer. Wurde die Quelle inzwischen korrigiert, steht die ursprüngliche Fassung unter **Frühere Fassungen**.

## Datenbasis und Betrieb

Die Auswahl folgt D4, Einträge T01 bis T25. Als Literaturbezug dienen [Cannabinoids, Phenolics, Terpenes and Alkaloids of Cannabis](https://pmc.ncbi.nlm.nih.gov/articles/PMC8125862/) und [The Cannabis Terpenes](https://www.mdpi.com/1420-3049/25/24/5792), insbesondere die Abschnitte 4.1 und 4.2 zum Aroma. Die Angaben dokumentieren Literaturbezüge und keine Laborbefunde für einzelne Sorten oder Chargen. Ungeprüfte Strukturkennungen bleiben leer.

Die Alembic-Revision `51c024ead1ac` folgt auf `d360531af2d1`. Das Schema enthält zunächst keine Stoffdaten. Bei Installationen ohne Alembic erzeugt der vorhandene Startmechanismus die Tabellen. Der Import akzeptiert nur die gebündelte Version und ist bei Wiederholung idempotent. Ein Downgrade mit befülltem Katalog wird abgelehnt. Der gemeinsame Katalog gehört zur Installation. Für eine vollständige Sicherung ist die Datenbank erforderlich, ein persönlicher ZIP-Export reicht nicht aus.

Tests im Backend mit `python -m pytest -q tests/test_compounds.py tests/test_source_migration.py` und im Frontend mit `npm run test:sources`. Die Browserprüfung verwendet die isolierte Testumgebung aus der [Quellenverwaltung](sources.de.md).
