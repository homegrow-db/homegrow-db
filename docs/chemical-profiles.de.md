# Terpenprofile erfassen und filtern

## Ein Profil anlegen

1. Prüfe, ob der [Stoffkatalog](compounds.de.md) freigegeben ist. Lege unter [Quellen](sources.de.md) die verwendete Quelle an. Für einen Laborbericht kannst du eine private Dokumentreferenz verwenden.
2. Öffne unter **Strains** eine Sorte und wähle **Terpenprofil hinzufügen**. Wähle die passende Quellenfassung. Falls du die Quelle in einem neuen Tab angelegt hast, wähle **Quellen und Stoffe neu laden**.
3. Lege den Geltungsbereich fest. Eine allgemeine Sortenangabe gilt als qualitative Aussage. Für Laborberichte wählst du **Nur Probe** oder **Nur Charge** und gibst die Kennung aus dem Bericht ein. Diese Kennungen sind Textreferenzen und verändern weder Bestand noch Grow-Daten.
4. Übernimm die Originalbezeichnung, das Datum und die vorhandenen Angaben zum Bericht. Wähle pro Befund einen Stoff aus dem Katalog. Für einen Sammelpeak oder einen unklaren Namen wählst du **Unaufgelöster Analyt**. Diese Angabe bleibt im privaten Profil und wird keinem einzelnen Isomer zugerechnet.
5. Ergänze weitere Befunde aus derselben Quelle und Probe über **Weiterer Befund**. Speichere für jede andere Charge oder Probe ein separates Profil.
6. Über **Korrigieren** entsteht eine neue Fassung. Frühere Fassungen behalten die damalige Quellenreferenz. **Profil entfernen** blendet das Profil aus der Ansicht und den Filtern aus. Seine Historie bleibt im Backup und über die autorisierte Historienroute erhalten.

## Messwerte

Für Messbefunde sind eine Laborquelle, Matrix und Bezugsbasis erforderlich. Eine unbekannte Basis kann ausdrücklich als unbekannt erfasst werden. Nur quantifizierte Befunde haben einen Messwert. Originalbefunde können als Text erhalten bleiben. Messwert, Nachweisgrenze (LOD) und Bestimmungsgrenze (LOQ) nutzen dieselbe Einheit und Basis. Dezimalstellen bleiben erhalten. Die Oberfläche akzeptiert Punkt oder Komma, die API Dezimaltext mit Punkt und bis zu 18 Nachkommastellen.

Ein fehlender Eintrag ist unbekannt. „Nicht nachgewiesen“, „nicht untersucht“, „unter Bestimmungsgrenze“ und „ungültig“ bleiben getrennt. Es werden keine Nullwerte ergänzt. Freitexte, Aromabeschreibungen und Wirkungsangaben erzeugen keine Stoffzuordnung.

## Strains filtern

Unter **Strains → Stofffilter** lassen sich mehrere Stoffe auswählen. **Alle im selben Profil** verlangt eine gemeinsame Quelle und denselben Profilkontext. **Mindestens einer** findet Sorten mit wenigstens einem passenden Befund. Standardmäßig zählen qualitative Vorkommensangaben, quantifizierte Befunde und Nachweise unter der Bestimmungsgrenze. Ein ausdrücklich gewählter Befundstatus ersetzt diese Vorauswahl.

Der Familienfilter erweitert die Suche ausschließlich über die im Katalog hinterlegten Gruppen. Ein Treffer für unspezifiziertes Limonen belegt kein bestimmtes Isomer. Der Mengenbereich setzt einen exakten Stoff, dieselbe Einheit, Matrix und bekannte Bezugsbasis voraus. Die Grenzen sind einschließlich. Es gibt keine automatische Umrechnung.

**Ohne dokumentiertes Terpenprofil** sucht nach fehlenden aktiven Profilen. **Nur mit Samenbestand** lässt sich damit kombinieren. Der PDF-Export übernimmt die angewendete Auswahl. Private Laborangaben werden dadurch nicht in die Sortenübersicht gedruckt.

## Sicherung und Betrieb

Backup-Version 3 enthält die privaten Profile, Befunde, Fassungen und Quellenverweise. Bei der Wiederherstellung müssen die referenzierten Stoff-IDs im Zielkatalog vorhanden sein. Ein unvollständiges Profilarchiv oder ein älteres Backup, das vorhandene Profile löschen würde, wird vor dem Ersetzen der Daten abgewiesen.

Die additive Alembic-Revision `a6c841ad90f3` folgt auf `51c024ead1ac`. Der bestehende Docker-Start ohne Alembic legt fehlende Tabellen weiterhin an. Das Downgrade verweigert das Löschen vorhandener Profile.

Die API verwendet `/strains/{strain_id}/chemical-profiles` für Liste und Anlage. Für Korrekturen und Entfernen ist die erwartete Versionsnummer erforderlich. Filter für `GET /strains` akzeptieren wiederholte `compound_ids` und `compound_match=all` oder `any`. Die Tests laufen im Backend mit `python -m pytest -q tests/test_chemical_profiles.py tests/test_source_migration.py` und im Frontend mit `npm run test:sources`.
