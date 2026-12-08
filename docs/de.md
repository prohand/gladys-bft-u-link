# BFT U-Link

Steuern Sie Ihre BFT-Tore und -Antriebe mit U-Link (Steuerung B-EBA U-Link, App BFT U-Control) aus Gladys: Öffnen, Schließen, Stoppen, Zustand und Öffnungsgrad, auf Ihren Dashboards und in Ihren Szenen.

## Vor dem Start

- Das Tor muss bereits in der **BFT-App** (U-Control / U-Link) funktionieren: dort eingerichtet und auf Befehle reagierend.
- Notieren Sie die **E-Mail-Adresse** und das **Passwort** dieses BFT-Kontos.
- Die Integration läuft über die **BFT-Cloud**: BFT bietet keinen lokalen Zugriff auf seine Antriebe. Gladys und das Tor benötigen daher Internet.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store der externen Integrationen.
2. Suchen Sie **BFT U-Link** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

Im Reiter **Konfiguration** der Integration:

| Feld                     | Zweck                                                                                              |
| ------------------------ | -------------------------------------------------------------------------------------------------- |
| E-Mail                   | Die E-Mail-Adresse Ihres BFT-Kontos.                                                               |
| Passwort                 | Das Passwort dieses Kontos (in Gladys gespeichert, nie angezeigt und nie in die Logs geschrieben). |
| Aktualisierungsintervall | Wie oft ein ruhendes Tor gelesen wird, in Sekunden (standardmäßig 30, mindestens 10).              |

Speichern Sie und klicken Sie auf **Verbindung testen**: Die Schaltfläche zeigt die Anzahl der gefundenen Tore. Bei einem Fehler nennt der Verbindungsstatus die Ursache (Passwort abgelehnt, BFT-Cloud nicht erreichbar).

## Tore hinzufügen

Öffnen Sie den Reiter **Erkennung**: Jeder Antrieb des BFT-Kontos erscheint dort. Klicken Sie auf **Hinzufügen**. Jedes Tor wird ein Gerät vom Typ „Rollladen“ mit:

- **Tor**: die Tasten Öffnen, Stoppen und Schließen sowie der bekannte Zustand (offen, geschlossen, gestoppt);
- **Öffnung**: der am Motor gelesene Öffnungsgrad (0 % geschlossen, 100 % offen). Bei einem Drehtor ist es der am weitesten geöffnete Flügel.

Ein ruhendes Tor wird im gewählten Intervall gelesen; nach einem Befehl oder während einer Bewegung alle 10 Sekunden, um die Fahrt bis zum Ende zu verfolgen. Verliert das Tor die Verbindung zur BFT-Cloud (Strom- oder Internetausfall), wechselt sein Abzeichen auf „nicht erreichbar“.

## Szenen und Dashboards

**Szenenauslöser**

- **Torzustand geändert**: Das Tor wurde geöffnet, geschlossen, hat sich in Bewegung gesetzt oder ist halb geöffnet stehen geblieben. Filter: das Tor, der neue Zustand. Variablen: `state` (neuer Zustand: `open`, `closed`, `moving`, `stopped`), `previous_state` und `position` (Öffnung in %).
- **Torverbindung geändert**: Das Tor hat die Verbindung zur BFT-Cloud verloren oder wiederhergestellt. Filter: das Tor, `offline` oder `online`. Variable: `connection`.

**Szenenaktionen**

- **BFT-Tor steuern**: ein Tor öffnen, schließen oder stoppen. Ergebnisse: `command` (der gesendete Befehl) und `sent` (von der Cloud angenommen).
- **BFT-Tor auslesen**: liest sofort den Zustand des Tors. Ergebnisse: `state`, `position` und `online`, für eine Bedingung der Szene (zum Beispiel „wenn das Tor um 23 Uhr noch offen ist, schließen und mir eine Nachricht senden“).

Die üblichen Rollladen-Befehle von Gladys (öffnen, schließen, stoppen) funktionieren ebenfalls in den Szenen.

**Dashboard-Widget „BFT-Tor“**

Es zeigt den Namen des Tors, seine Öffnung live, seinen Zustand, seine Cloud-Verbindung und die Tasten **Öffnen** (mit Bestätigung), **Schließen** und **Stopp**. Wählen Sie ein Tor in den Einstellungen des Widgets; bleibt das Feld bei mehreren Toren leer, zeigt es eine Statuszeile pro Tor.

## Einschränkungen

- Keine Zielposition: BFT-Antriebe kennen nur Öffnen, Schließen und Stoppen.
- Alles läuft über die BFT-Cloud: Fällt sie aus, schlagen die Befehle fehl, bis sie zurück ist (der Verbindungsstatus zeigt es im Reiter Konfiguration).

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Forum der Gladys-Community](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/prohand/gladys-bft-u-link/issues).
