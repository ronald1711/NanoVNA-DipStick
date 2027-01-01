# LiteVNA meten: webapp voor de LiteVNA 64

*In short: a small web page (in Dutch) that shows the SWR of an antenna live over USB, with profiles,
before/after comparison and S1P/CSV files, and a Filters tab: design a low-pass filter and lay the measured S21 over it. It needs Chrome or Edge on a computer and this fork's firmware (sd8 or newer).*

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

## Filters

![Het tabblad Filters met demowaarden](doc/filters.png)

*Demo met verzonnen waarden.*

**Nog niet geprobeerd met een echt filter.** Het rekenwerk is vergeleken met scikit-rf en het meten met een nagemaakte
LiteVNA.

### Ontwerpen

Kies een band. De app zoekt een laagdoorlaatfilter van 5 of 7 onderdelen met gangbare condensatoren en hele windingen
op een ringkern. Het voorstel onderdrukt de 2e harmonische zo goed mogelijk, terwijl de SWR in de band laag blijft, ook
als de onderdelen 5% afwijken. Heb je andere onderdelen, vul dan je eigen waarden in: de oranje lijn rekent mee.

Voor 20 m is het voorstel met 7 onderdelen en E12:

| Onderdeel | Waarde |
|---|---|
| C1, C7 | 180 pF C0G/NP0 |
| C3, C5 | 390 pF C0G/NP0 |
| L2, L6 | 16 windingen op T37-6 (0,77 µH) |
| L4 | 17 windingen op T37-6 (0,87 µH) |

Berekend: 0,28 dB verlies, 45,7 dB onderdrukking op 28 MHz en 73 dB op 42 MHz. De berekening gaat uit van gewone
verliezen in de onderdelen, maar niet van bedrading, behuizing en spoelen die elkaar beïnvloeden. Een gebouwd filter
wijkt dus af, vooral bij hoge demping.

### Meten

1. Sluit op poort 1 en poort 2 een kabel aan en verbind de twee kabels rechtstreeks met elkaar.
2. Klik op **Nul zetten met THRU**. Dit haalt het verlies van de kabels uit de meting. Het is ook nodig omdat een
   HF-kalibratie meestal bij 31 MHz stopt, terwijl de 3e harmonische van 20 m op 42 MHz ligt.
3. Haal de kabels los, zet het filter ertussen en klik op **Start meten**.

Je ziet de gemeten lijn (blauw) over het ontwerp (oranje). Ligt het kantelpunt meer dan 3% verkeerd, dan zegt de app of
je de windingen uit elkaar of juist naar elkaar toe moet schuiven. De grenzen voor Goed kies je zelf; ze zeggen niets
over wettelijke eisen.

- Bij diepe demping meet je op een gegeven moment de ruis van de LiteVNA zelf. De echte demping kan dan hoger zijn.
  Kies 4× of 10× gemiddeld voor een rustiger lijn.
- Zet opnieuw nul als je andere kabels, een andere kalibratieset, een andere band of een ander aantal punten kiest.
- Een S2P-bestand bevat S11 en S21. S12 en S22 zijn niet gemeten en staan er als 0 in.

## Goed om te weten

- Alles is ten opzichte van 50 ohm. Het tabblad Antenne meet poort 1 (S11), het tabblad Filters ook poort 2 (S21).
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

`lite.js` praat met de LiteVNA en leest en schrijft de bestanden, `app.js` is het scherm, `filter.js` rekent
aan filters, `filters.js` is het tabblad Filters, `demo.js` is het verzonnen
toestel. Er zijn geen andere pakketten nodig. Licentie: GPL v3 of later, net als DipStick.
