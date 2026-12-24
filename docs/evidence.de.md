# Evidenzkarten und Fragensuche

Öffne im Dashboard **Fragen zu Strains und Forschung** und gib etwa „Welcher Strain hat eine beruhigende Wirkung?“ ein. Unter **Warum gefunden?** siehst du, wie die Zuordnung zustande kommt. Die normale Freitextsuche bleibt separat verfügbar.

## Eine Sortenaussage einordnen

1. Öffne unter [Quellen](sources.de.md) eine Herstellerangabe oder eigene Erfahrung.
2. Erfasse die Aussage und möglichst die genaue Fundstelle. Wähle das Thema und gib an, ob die Quelle es ausdrücklich zuschreibt oder verneint. Bestehende Aussagen kannst du über **Korrigieren** ergänzen.
3. Verknüpfe die Aussage mit dem Strain. Die Suche zeigt den Wortlaut, die Quellenfassung und die Version der Aussage. Mehrere Belege für eine Sorte zählen pro Bereich einmal.

Unmarkierte Freitexte werden nicht automatisch eingeordnet. Um eine Zuordnung zu entfernen, wähle **Keine Zuordnung** oder löse die Verknüpfung am Strain. Das Zurückziehen einer ganzen Quelle schließt alle ihre Fassungen von aktuellen Recherchetreffern aus. Die Historie bleibt erhalten.

## Forschung zu Stoffen prüfen

Nach der Freigabe des [Stoffkatalogs](compounds.de.md) können Administratoren unter **Terpene → Stoff → Forschung und Wirkung → Evidenzkarten prüfen und ergänzen** die Literatur öffnen, die Angaben prüfen und die Karten für alle Nutzer freigeben. Die vier Vorschläge für D-Limonen und Linalool basieren auf den Abstracts von [Spindle et al.](https://pubmed.ncbi.nlm.nih.gov/38498958/), [Linck et al.](https://pubmed.ncbi.nlm.nih.gov/18824339/) und [Kuroda et al.](https://pubmed.ncbi.nlm.nih.gov/15976995/). Zwei Karten derselben Arbeit beschreiben unterschiedliche Vergleiche.

Eigene Karten erfordern eine öffentliche Literaturquelle mit URL. Dokumentiere Modell, Material, Endpunkt, Ergebnis, Richtung, Fundstelle und Grenzen. Kennzeichne Sekundärquellen. Wähle **Nur als Kontext anzeigen**, wenn etwa die genaue chemische Identität für einen Treffer fehlt. Zum Korrigieren eine fehlerhafte Karte zurückziehen und eine neue veröffentlichen.

**Explorative Stoffbezüge** erfordern einen positiven Befund für den exakten Stoff in einem [Terpenprofil](chemical-profiles.de.md) und eine freigegebene Karte zum gewählten Thema. Auch Nullbefunde und gegenteilige Ergebnisse bleiben sichtbar. Die Suche unterscheidet Sortenangabe, Charge und Probe. Mehrere Stoffe mit „Alle“ müssen im selben Profil vorkommen. Tier- und In-vitro-Befunde erscheinen nur mit **Präklinische Hinweise anzeigen**. Eine Studie zu einem Stoff belegt keine Wirkung einer konkreten Sorte.

## Grenzen und Datenhaltung

Die lokale, regelbasierte Suche erkennt deutsche und englische Begriffe für Beruhigung, Schlaf, Sedierung, Angst, Entzündung und Schmerz. Bei „beruhigend oder schlaffördernd“ wählst du ein Thema. Bei „nicht beruhigend“ kannst du ausdrücklich verneinte Aussagen suchen oder zusätzlich Sorten mit gegenteiligen Angaben ausschließen. Fehlende Angaben gelten nie als Verneinung. Es gibt keine Rangfolge nach Wirkstärke.

Die Abfrage über `GET /search/explain` verwendet das angemeldete Konto und sendet keine Fragen an externe KI-Dienste. Persönliche Backups ab Version 4 enthalten die Zuordnungen und den Rückzugsstatus der gesicherten Quellen. Öffentliche Evidenzkarten gehören zum gemeinsamen Katalog. Für einen vollständigen Umzug einschließlich dieser Karten ist eine Datenbanksicherung erforderlich.
