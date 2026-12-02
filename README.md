# Azahar Web – iPad Edition

Die Startseite nutzt jetzt die schnellere Engine aus [Shubin123/azahar_web](https://github.com/Shubin123/azahar_web) (ARM-Code wird zur Laufzeit in WebAssembly kompiliert, Threads, WebGL2). Die geteilte Online-Spielebibliothek und der KI-Spieler sind entfernt; es werden nur eigene, selbst erstellte Spieldateien geladen.

Die alte Version liegt weiter unter `/classic/`.


Diese Version basiert auf dem vom Nutzer bereitgestellten Azahar-Web-Projekt. Sie enthält den vorhandenen Libretro-WebAssembly-Core, eine Touch-Steuerung und eine Browser-Oberfläche für Spielauswahl, Grafikprofile und Speicherstände.

## Installation mit GitHub Pages

1. ZIP entpacken.
2. Alle enthaltenen Dateien und Ordner in den Root eines neuen GitHub-Repositories hochladen. Den versteckten Ordner `.github` unbedingt mitnehmen.
3. Den Branch `main` verwenden.
4. GitHub → **Settings → Pages** → **Source: GitHub Actions** auswählen.
5. Unter **Actions** kontrollieren, dass der Workflow „Deploy static content to Pages“ erfolgreich ist.
6. Die von GitHub angezeigte Pages-Adresse auf dem iPad in Safari öffnen.

## Spielen

1. Warten, bis „Core ready“ angezeigt wird.
2. Auf **ROM** tippen und eine eigene, rechtmäßig erstellte, entschlüsselte 3DS-Spielkopie auswählen.
3. Unterstützte Endungen dieses Cores: `.3ds`, `.cci`, `.zcci`, `.cxi`, `.zcxi`, `.app`. Homebrew zusätzlich: `.3dsx`, `.z3dsx`, `.elf`, `.axf`.
4. Auf **Start** tippen.

`.cia` kann dieses Frontend nicht installieren oder direkt starten. Eine Dateiendung umzubenennen konvertiert das Format nicht. Der Core benötigt entschlüsselte Spieldateien; manche Spiele benötigen außerdem Mii-Daten aus dem eigenen 3DS. Es gibt keine mitgelieferten Spiele, Firmware oder Schlüssel.

## Grafikprofile

Die Schaltfläche **Grafik** bietet drei Profile:

- **Leistung:** 1x-Auflösung mit Hardware-Shadern. Kann schneller sein, kann aber Grafikfehler verursachen.
- **Ausgewogen:** 1x-Auflösung, Hardware-Shader aus. Das ist die konservative Startoption für das iPad 9.
- **Bildqualität:** 2x-Auflösung mit Hardware-Shadern. Schärfer, aber deutlich mehr GPU-/Speicherlast.

1x ist die native 3DS-Auflösung. Höhere interne Auflösungen erhöhen die Bildqualität, können die Leistung aber deutlich verschlechtern. Wenn das Spiel ruckelt oder Safari neu lädt, auf **Ausgewogen** zurückstellen. Änderungen an Grafikoptionen werden nicht von jedem Core-Build sofort ohne Neustart übernommen; bei Problemen Spiel neu laden.

## Speicherstände und normale Spielspeicherungen

- **Schnellspeichern** schreibt Slot 1.
- Sechs manuelle Slots liegen in IndexedDB dieses Safari-Profils.
- Ein automatischer Save-State wird etwa alle 2 Minuten erstellt und beim nächsten Start desselben Spiels wiederhergestellt.
- Die Dateien unter `/save` und `/system` werden zusätzlich regelmäßig in IndexedDB gesichert, damit normale In-Game-Speicherstände und virtuelle SD-Daten Browser-Neustarts überstehen.
- Save-States können zusätzlich als Datei exportiert und wieder importiert werden.

Wichtig: Browser-Speicher ist kein garantiertes Backup. Safari kann Website-Daten bei Speicherdruck oder durch manuelles Löschen entfernen; privates Surfen kann Speicher einschränken. Exportiere wichtige Save-States regelmäßig in die Dateien-App und bewahre sie separat auf. Die Sicherungen bleiben an denselben Browser-/Website-Ursprung gebunden; sie werden nicht automatisch zwischen Geräten synchronisiert.

## Multiplayer

In diesem Projekt ist kein Multiplayer eingebaut. Der vorhandene Azahar-Libretro-Core bietet in dieser Web-Oberfläche keine Link- oder Netplay-Funktion. RetroArch dokumentiert außerdem, dass das aktuelle Netplay-Modell für 3DS-Spiele nicht geeignet ist. Eine echte Implementierung würde Änderungen am Emulator-Core bzw. an dessen Netzwerk-/Wireless-Emulation erfordern; ein zusätzlicher Knopf auf der Webseite reicht dafür nicht.

## Fehlerbehebung

- Wenn der Core nicht bereit wird: Seite neu laden und in Safari nur einen Emulator-Tab offen lassen.
- Bei schwarzem Bild: Safari-Seite neu laden, Grafikprofil **Ausgewogen** probieren. Als Diagnose kann `?renderer=software` an die Pages-Adresse angehängt werden; Software-Rendering kann erheblich langsamer sein.
- Für ein Spiel mit Problemen: zuerst native 1x-Auflösung verwenden, dann erst 2x testen.
- Wenn eine normale Spielspeicherung fehlt: prüfen, ob IndexedDB für diese Website verfügbar ist; wichtige Save-States zusätzlich exportieren.

## Einschränkungen / Tests

Die Dateien wurden auf Syntax und Archivstruktur geprüft. Das Projekt wurde hier nicht auf einem realen iPad 9 mit Safari und einem kommerziellen Spiel ausgeführt. Daher sind Spielkompatibilität und flüssige Bildrate nicht garantiert. Das Ergebnis hängt vom Spiel, der iPadOS-Version, WebGL, verfügbarem Arbeitsspeicher und Safari-Speicherverhalten ab.

## Lizenz / Herkunft

Inoffizieller Web-Port, nicht mit Nintendo verbunden. Azahar / Libretro haben eigene Lizenzbedingungen; siehe das ursprüngliche Projekt und die Lizenzhinweise im Core-Repository. Dieses ZIP enthält keine kommerziellen Spiele, 3DS-Systemdateien oder Nintendo-Schlüssel.
