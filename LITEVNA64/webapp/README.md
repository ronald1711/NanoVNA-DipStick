# LiteVNA meten: webapp voor de LiteVNA 64

*In short: a small web page (in Dutch) that shows the SWR of an antenna live over USB, with profiles,
before/after comparison and S1P/CSV files. It needs Chrome or Edge on a computer and this fork's firmware (sd8 or newer).*

![Het scherm met demowaarden](doc/scherm.png)

*Demo met verzonnen waarden.*

## Wat heb je nodig?

- Een LiteVNA 64 met de DipStick-firmware uit deze fork, **sd8 of nieuwer**. Geprobeerd op hardware 64-0.3.1.
- Chrome of Edge op een computer. Safari en Firefox werken niet.
- Python 3, om de pagina op je eigen computer te openen.
- Een USB-kabel die ook gegevens doorgeeft.

Geprobeerd op een Mac met Chrome. Windows, Linux en Android zijn nog niet geprobeerd.

## Starten

**Mac:** dubbelklik op `start-mac.command` en laat het venster open. Houdt macOS het bestand tegen omdat het van
internet komt? Open dan Terminal en gebruik de opdracht hieronder.

**Overal:** open een terminal in deze map en voer uit:

```
python3 -m http.server 8064 --bind 127.0.0.1
```

Open daarna `http://localhost:8064/` in Chrome. Met `http://localhost:8064/?demo` probeer je de app zonder toestel.

## Meten

1. Laad op de LiteVNA de kalibratieset die bij je kabel hoort.
2. Sluit andere programma's die de LiteVNA gebruiken, zoals NanoVNA-Saver.
3. Klik op **Verbinden** en kies de LiteVNA. De app zet de klok van het toestel zo nodig gelijk.
4. Kies een band en klik op **Start meten**.

Je ziet ook een stuk buiten de band. Ligt het laagste punt onder de band, dan is de antenne te lang; ligt het erboven,
dan is hij te kort. Dat geldt voor eenvoudige draadantennes.

**Goed of niet goed** gaat over de hoogste SWR in de hele band, of in je eigen bereik. De grens stel je zelf in bij
*Goed tot SWR*.

## Antenneprofielen

Een profiel onthoudt band, bereik, aantal punten, grens, schaal en de naam van de kalibratieset. De app laadt die set
niet zelf en kan ook niet zien welke set in de LiteVNA staat: je krijgt alleen een herinnering. Profielen staan in je
browser. Wis je de gegevens van de browser, dan zijn ze weg.

## Voor en na

- **Vasthouden als "voor"** bewaart de laatste volledige meting als oranje lijn.
- **S1P openen als "voor"** doet hetzelfde met een bestand, ook een `SHOTnnnn.S1P` van de SD-kaart.

Vergelijk alleen metingen met dezelfde kabel en dezelfde kalibratieset. Na het sluiten van de pagina is de
vergelijking weg; sla metingen die je wilt houden op als S1P.

## Goed om te weten

- Alles is ten opzichte van 50 ohm, en alleen poort 1 (S11). Filters meten via poort 2 kan nog niet in deze app.
- De app kan niet zien of een punt binnen het gekalibreerde bereik ligt. Daarbuiten zijn de waarden niet gekalibreerd.
- De app werkt alleen op je eigen computer en verstuurt niets naar internet.
- Sluit nooit een zender aan op de LiteVNA.

## Als het niet lukt

| Wat je ziet | Wat je kunt doen |
|---|---|
| De LiteVNA staat niet in de lijst | Andere USB-kabel proberen en controleren of sd8 of nieuwer erop staat |
| De poort gaat niet open | NanoVNA-Saver of een ander programma sluiten |
| "Geen antwoord van de LiteVNA" | Kabel los en weer vast, daarna opnieuw verbinden |
| PC CONNECTED blijft op het toestel staan | Wacht 10 seconden of trek de kabel los |

## Bestanden

`lite.js` praat met de LiteVNA en leest en schrijft de bestanden, `app.js` is het scherm, `demo.js` is het verzonnen
toestel. Er zijn geen andere pakketten nodig. Licentie: GPL v3 of later, net als DipStick.
