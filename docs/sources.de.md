# Quellen und Aussagen

Unter **Quellen** findest du deine privaten Quellen und die öffentlich kuratierten Fachquellen der Installation. Die Suche filtert nach Titel.

1. Erfasse Titel und Quellenart. Externe Angaben benötigen eine HTTP(S)-URL oder eine private Dokumentreferenz. Bei eigener Dokumentation genügt der Titel. Eine Dokumentreferenz ist ein Textverweis. Die Anwendung lädt weder Dateien noch Webseiten automatisch.
2. Öffne die Quelle und erfasse unter **Meine Aussagen** den Originalwortlaut und möglichst eine Belegstelle. Jede Aussage ist privat und ungeprüft. Eine Quellenangabe bestätigt weder Herkunft noch Wirkung.
3. Öffne einen Strain und wähle unter **Quellen und Aussagen** eine Aussage aus. **Verknüpfen** ordnet sie dem Strain zu. **Verknüpfung lösen** erhält die Aussage und alle früheren Fassungen.
4. Über **Korrigieren** entsteht eine neue Fassung. Frühere Fassungen bleiben abrufbar. Die Aussage verweist weiterhin auf die zitierte Quellenfassung, bis du bei einer Korrektur ausdrücklich die aktuelle Fassung auswählst. Widersprechende Aussagen bitte getrennt erfassen.

Nur Administratoren können öffentliche Fachquellen anlegen und korrigieren. Alle angemeldeten Nutzer sehen auch deren frühere Fassungen. Die Sichtbarkeit ist nach der Anlage unveränderlich. Private Notizen und Dokumentverweise sind bei öffentlichen Quellen gesperrt.

## Sicherung und Wiederherstellung

Der bestehende Backup-Zugang bleibt auf Administratoren beschränkt. Ein Export umfasst das Konto des angemeldeten Administrators. Seit Version 2 enthält das Backup private Quellen, Aussagen, Fassungen, Zuordnungen und deren Änderungsereignisse. Referenzierte öffentliche Quellen sind als Kopie enthalten. Ein Import verwendet identische öffentliche Fassungen weiter und legt fehlende oder abweichende Quellen privat an. Der Export ist keine vollständige Sicherung der gesamten Installation.

Version 3 sichert zusätzlich [Terpenprofile](chemical-profiles.de.md). Versionen 1 und 2 können nur eingespielt werden, wenn keine Profile vorliegen. Ein Backup der Version 1 kann in ein Konto ohne private Quellen oder Aussagen eingespielt werden. Andernfalls wird der Import vor dem Löschen abgelehnt. Alte Anwendungsversionen verstehen das neue Format nicht.

## Technische Prüfung

Die neue Alembic-Revision `d360531af2d1` baut auf `a47e24693fb1` auf. Bei einer von Alembic verwalteten Installation muss das Upgrade vor dem ersten Start der neuen Anwendung erfolgen. Die Migration ergänzt sechs Tabellen. Das Downgrade verweigert das Löschen befüllter Quellendaten.

Bei Docker-Installationen ohne Revision ergänzt der bisherige Startmechanismus fehlende Tabellen über SQLAlchemy. Er setzt keinen Alembic-Stand. Die historische Erstmigration erzeugt keine Basistabellen. Keinen Versionsstand allein aufgrund der Tabellennamen setzen. Vor einer späteren Bereitstellung sind die tatsächliche Zieldatenbank, eine geprüfte vollständige Sicherung einschließlich Dateien und der Wiederherstellungsweg zu klären. Der kontobezogene ZIP-Export allein reicht dafür nicht.

Lokale Tests mit synthetischen Daten:

- Im Backend mit aktivierter Projektumgebung `python -m pytest -q tests/test_sources.py tests/test_source_migration.py` ausführen.
- Im Frontend nach `npm ci` mit `npm run test:sources` den Build und die Browserpfade ausführen. Standardmäßig werden ein lokal installiertes Chrome und `backend/.venv/bin/python` verwendet. Bei Bedarf `CHROME_CHANNEL` und `PYTHON` setzen. Der Test verbindet Chrome über eine lokale Prozessleitung mit FastAPI und einer SQLite-In-Memory-Datenbank. Er benötigt keine laufende Installation.
- Der bestehende MCP-Adapter wurde mit dem Python-Paket `mcp==1.30.0` geprüft. Mit `2.4.1` fehlt dem Server beim Import die Methode `list_tools`. Die Versionsangabe des separaten MCP-Projekts ist nach oben offen.

Version 4 sichert zusätzlich die thematische Einordnung von Aussagen und zurückgezogene Quellen. Wie diese Angaben in der Suche verwendet werden, erklärt [Evidenzkarten und Fragensuche](evidence.de.md).

Unter [Sortenherkunft dokumentieren](provenance.de.md) erfährst du, wie du Originalaussagen mit einer Sorte verbindest und alternative Angaben getrennt prüfst.
