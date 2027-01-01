# LiteVNA meten: webapp voor de LiteVNA 64

*In short: a small web page (in Dutch) that shows the SWR of an antenna live over USB, with profiles,
before/after comparison and S1P/CSV files, and a Filters tab: design a low-pass, high-pass, band-pass,
band-stop or all-pass filter and lay the measured S21 over it. It needs Chrome or Edge on a computer and this fork's firmware (sd8 or newer).*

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

![Voor en na vergelijken, met demowaarden](doc/voor-en-na.png)

*Demo met verzonnen waarden.*

Vergelijk alleen metingen met dezelfde kabel en dezelfde kalibratieset. Na het sluiten van de pagina is de
vergelijking weg; sla metingen die je wilt houden op als S1P.

## Filters

![Het tabblad Filters met demowaarden](doc/filters.png)

*Demo met verzonnen waarden.*

**Nog niet geprobeerd met een gebouwd filter.** Het rekenwerk is vergeleken met scikit-rf. Nul zetten is geprobeerd op
een echte LiteVNA 64: met de kabels aan elkaar ligt de lijn daarna vlak op 0 dB.

### Typen

| Type | Wat het doet | Voorstel voor 20 m (berekend) |
|---|---|---|
| Laagdoorlaat | Laat lage frequenties door. Achter een zender, tegen harmonischen | 7 onderdelen, 0,28 dB verlies, 46 dB op de 2e harmonische |
| Hoogdoorlaat | Laat hoge frequenties door. Voor een ontvanger, tegen middengolfzenders | 5 onderdelen, 0,22 dB verlies, 32 dB op de halve frequentie |
| Banddoorlaat | Laat alleen een stuk rond de band door | 3 kringen, 0,9 dB verlies, 37 dB op de 2e harmonische |
| Bandsper (notch) | Houdt alleen de gekozen band tegen | 3 kringen, 43 dB in de hele band |
| All-pass | Laat alles even sterk door en draait de fase | 4 onderdelen, 180 graden en 45 ns in het midden |

Klik op een type voor een voorbeeld. Dit is steeds de demo, met verzonnen meetwaarden.

<details><summary>Banddoorlaat voor 20 m</summary><img src="doc/banddoorlaat.png" alt="Banddoorlaatfilter voor 20 m met drie kringen"></details>
<details><summary>Banddoorlaat afregelen</summary><img src="doc/afregelen.png" alt="Afregelstand: ingezoomd op 20 m, met een aanwijzing voor de trimmers"></details>
<details><summary>Bandsper voor 20 m</summary><img src="doc/bandsper.png" alt="Bandsperfilter voor 20 m met drie kringen"></details>
<details><summary>All-pass voor 20 m, met de fasegrafiek</summary><img src="doc/all-pass.png" alt="All-pass voor 20 m: 180 graden in het midden van de band"></details>

### Ontwerpen

Kies een type en een band, of vul je eigen frequenties in (0,1 tot 200 MHz). De app zoekt een ontwerp met gangbare
condensatoren en hele windingen op een ringkern. Heb je andere onderdelen, vul dan je eigen waarden in: de oranje lijn
rekent mee.

Voor laagdoorlaat op 20 m, met 7 onderdelen en E12:

| Onderdeel | Waarde |
|---|---|
| C1, C7 | 180 pF C0G/NP0 |
| C3, C5 | 390 pF C0G/NP0 |
| L2, L6 | 16 windingen op T37-6 (0,77 µH) |
| L4 | 17 windingen op T37-6 (0,87 µH) |

- **Banddoorlaat:** hoe smaller, hoe meer verlies. De breedte moet tussen 2% en 30% van de frequentie liggen. Voor een
  breder filter zet je een hoogdoorlaat- en een laagdoorlaatfilter achter elkaar. Met 2 kringen is de onderdrukking van
  de 2e harmonische maar ongeveer 12 dB.
- **Banddoorlaat en bandsper** moet je afregelen. De app noemt per kring een vaste condensator met een trimmer.
- De berekening gaat uit van gewone verliezen in de onderdelen (Q 150 voor spoelen), maar niet van bedrading, behuizing
  en spoelen die elkaar beïnvloeden. Een gebouwd filter wijkt dus af, vooral bij hoge demping en boven 50 MHz.

### Meten

1. Sluit op poort 1 en poort 2 een kabel aan en verbind de twee kabels rechtstreeks met elkaar.
2. Klik op **Nul zetten met THRU**. Dit haalt het verlies van de kabels uit de meting. Het is ook nodig omdat een
   HF-kalibratie meestal bij 31 MHz stopt, terwijl de 3e harmonische van 20 m op 42 MHz ligt.
3. Haal de kabels los, zet het filter ertussen en klik op **Start meten**.

Je ziet de gemeten lijn (blauw) over het ontwerp (oranje). Bij *Grafiek* kies je doorlaat, fase of vertraging. Ligt het
kantelpunt of het midden verkeerd, dan zegt de app welke kant je op moet met windingen of trimmers. De grenzen voor
Goed kies je zelf; ze zeggen niets over wettelijke eisen.

**Afregelen:** kies bij banddoorlaat of bandsper *Bereik: Afregelen*. De app meet dan alleen een klein stuk met 51 punten
en ververst sneller. Nul zetten doe je één keer voor beide bereiken. Kies daarna weer *Alles* voor het oordeel.

- Bij diepe demping meet je op een gegeven moment de ruis van de LiteVNA zelf. De echte demping kan dan hoger zijn.
  Kies 4× of 10× gemiddeld voor een rustiger lijn. Op één toestel (64-0.3.1), met een LOAD op poort 1
  en zonder nulmeting, lag die ruis op HF rond −83 dB, en met 4× gemiddeld rond −89 dB.
- Een meting van 201 punten duurde daar 4 seconden, met 4× gemiddeld 15 seconden. Afregelen ververst elke seconde.
- Zet opnieuw nul als je andere kabels, een andere kalibratieset, een ander bereik of een ander aantal punten kiest.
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
