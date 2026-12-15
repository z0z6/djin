# Djin

**Magiczny pomocnik od dokumentów SOSW.** Djin łączy w jednej aplikacji trzy dotychczasowe projekty:
[Asystent IPET](https://github.com/z0z6/dokshelper), [KSzOF-B](https://github.com/z0z6/kszof-pionB) i [KSzOF-WF](https://github.com/z0z6/kszof-wf).
Dodaje do nich bibliotekę wzorów (MEN, ORE, kuratoria), wypełnianie własnych wzorów i pisanie dokumentów na podstawie dokumentów źródłowych.
Całość jest opakowana w baśniową oprawę: intro z dżinem, który wyłania się z lampy, i prosty ekran z kafelkami zadań.

![Prolog intro – „Dawno, dawno temu…”](docs/zrzuty/0-prolog.png)
![Intro – dżin wyłania się z lampy](docs/zrzuty/1-intro.png)

## Jak to działa dla użytkownika

1. **Intro w stylu baśni** – złota rama księgi i prolog „Dawno, dawno temu, za siedmioma górami i siedmioma pustyniami, w złotej lampie drzemał dżin…”. Potem odsłania się nocna pustynia z obłokami i latającym dywanem, z lampy unosi się dym, wyłania się dżin, a jego słowa pojawiają się na zwoju pergaminu. Na koniec zaprasza: „Wypowiedz życzenie”. Intro można pominąć (`Esc`), a w ustawieniach wybrać, jak ma wyglądać przy starcie: *pełne* (ok. 18 s), *krótkie* (3 s) albo *bez intro*. Dźwięk jest syntezowany w aplikacji i domyślnie wyłączony.
2. **Kafelki** – jedno pytanie: *„Jakie masz życzenie?”* i trzy kolumny według tego, **od czego zaczynasz**:

| Zaczynasz od… | Kafelki | Moduł |
|---|---|---|
| **skanu / zdjęcia orzeczenia** | IPET · WOPFU · Ocena wstępna (9 obszarów ICF) | Asystent IPET – lokalny OCR, pseudonimizacja, agent AI |
| **kwestionariusza KSzOF** (przełącznik *Pion B / Wychowanie fizyczne*) | Informacja do WOPFU · Ocena śródroczna · Ocena roczna | KSzOF-B albo KSzOF-WF – obserwacja w terminach, profil, generator opisu |
| **innych dokumentów** | Wzory urzędowe · Mój wzór · Z dokumentu źródłowego | Wzory (nowy moduł Djina) |

Pod kolumnami są skróty: *Moi uczniowie*, *Oceny z kwestionariusza*, *Pusty kwestionariusz*, *Konto AI* i *Ustawienia Djina*.
Kafelek otwiera moduł **od razu we właściwym miejscu**. Kafelek *Ocena roczna* tworzy nową ocenę opisową z rodzajem „roczna”. Kafelek *IPET* otwiera odczyt orzeczenia, a po zapisaniu ucznia od razu pokazuje jego IPET.
Pasek u góry pokazuje, gdzie jesteś (np. *Z kwestionariusza KSzOF · Pion B › Ocena roczna*), i ma przycisk **Kafelki** do powrotu.

![Ekran kafelków](docs/zrzuty/2-kafelki.png)

## Wszystkie funkcje dotychczasowych aplikacji

Moduły działają **bez zmian w kodzie** (`src/modules/<id>/` to kopie `src/` z repozytoriów źródłowych), więc mają wszystkie dotychczasowe funkcje:

- **Asystent IPET** (`ipet`): OCR orzeczeń (Tesseract, pdf.js), parser orzeczenia, pseudonimizacja i strażnik prywatności, agent AI (konta ChatGPT, Gemini, Claude, klucz API) z dziennikiem wysyłek, komplet dokumentów (WOPFU, IPET, oceny specjalistów, programy, wskazówki dla rodziców, zawiadomienie, protokół) i eksport DOCX.
- **KSzOF-B** (`kszof-b`) i **KSzOF-WF** (`kszof-wf`): kwestionariusze w terminach obserwacji, profil wykonania, generator opisu funkcjonowania i oceny opisowej, bank zaleceń, kartoteka (Vulcan), dokumenty DOCX/PDF/druk, puste arkusze, bezpieczny zapis z kopiami, model lokalny (LM Studio, Ollama, GGUF) i konta AI.

![KSzOF-B w Djinie – nowa ocena roczna](docs/zrzuty/4-kszof-ocena-roczna.png)

## Moduł Wzory (nowy)

- **Wzory urzędowe** – 9 dokumentów w 4 grupach. *Zespół i rodzice*: zawiadomienie o spotkaniu zespołu, protokół, potwierdzenie odbioru kopii WOPFU/IPET, wniosek o udział specjalisty. *Pomoc psychologiczno-pedagogiczna*: informacja o formach pomocy, notatka ze spotkania z rodzicem. *Ocena i dostosowania*: ocena efektywności pomocy, dostosowanie wymagań. *Współpraca z poradnią*: informacja o funkcjonowaniu ucznia dla PPP. Każdy wzór ma opisaną podstawę prawną i formularz tylko z polami, których Djin nie zna. Dane ucznia i szkoły wstawia sam. Podgląd na żywo, zapis do Worda.
  Przepisy nie narzucają obowiązkowych wzorów. Układ jest wzorowany na przykładowych dokumentach kuratoriów i ORE, a treść każdego wzoru zmienisz w `src/modules/wzory/renderer/lib/templates.js`.
- **Mój wzór** – wczytujesz wzór ze szkoły lub kuratorium:
  - **Word (.docx)**: Djin znajduje pola i wypełnia je **z zachowaniem układu** – formatowania, tabel, nagłówków i stopek. Rozpoznaje znaczniki `{{UCZEN}}`, `[[klasa]]`, `«data»`, etykiety z kropkami albo podkreśleniami („Imię i nazwisko ucznia: ……”) oraz tabele „etykieta | pusta komórka”.
  - **PDF / skan**: tekst odczytany lokalnie, dokument w uproszczonym układzie.
  - Wzory zapisują się w *Moich wzorach*.
- **Z dokumentu źródłowego** – dodajesz opinię lub orzeczenie PPP, poprzedni IPET, notatki albo zdjęcia, a Djin przygotowuje wybrany dokument: wzór z biblioteki albo dokument zespołu (WOPFU, IPET, ocenę ICF, ocenę efektywności, wskazówki dla rodziców).
  - **Z AI** (konto połączone w Asystencie IPET): do AI trafia tylko tekst po pseudonimizacji. Sprawdzają go dwa strażniki – Wzorów (dane wybranego ucznia, szkoła, dyrektor) i Asystenta IPET (dane wszystkich uczniów). Wysyłka jest widoczna w zakładce *Prywatność*.
  - **Bez AI**: Djin dobiera do sekcji pasujące zdania z dokumentu, a nauczyciel je redaguje.
- **Uczniowie** – lista łączy uczniów z orzeczeń i z ocen KSzOF. Ucznia można też wpisać ręcznie.

![Wzór: zawiadomienie o spotkaniu zespołu](docs/zrzuty/5-wzor-zawiadomienie.png)
![Z dokumentu źródłowego – tekst dla AI bez danych osobowych](docs/zrzuty/6-dokument-zrodlowy.png)

## Prywatność

- Skany, zdjęcia i pliki uczniów nie opuszczają komputera. OCR, PDF i DOCX działają lokalnie.
- Każdy moduł ma osobną sesję przeglądarki. Okna Asystenta IPET, Wzorów i powłoki **nie mają dostępu do sieci** – blokada żądań przepuszcza tylko lokalne protokoły.
- Zapytania AI wysyła wyłącznie proces główny, po kontroli strażnika prywatności.

## Dane

- Folder danych Djina: `~/.config/Djin` (Linux), `%APPDATA%\Djin` (Windows). Każdy moduł ma tam swój podfolder: `moduly/<id>/dane` (zapis, kopie automatyczne, kopia zapasowa – jak w samodzielnych aplikacjach). Wzory: `moduly/wzory/dane/wzory-dane.json` i `moje-wzory/`.
- **Przeniesienie danych:** przy pierwszym uruchomieniu Djin kopiuje dane z samodzielnych aplikacji Asystent IPET, KSzOF-B i KSzOF-WF, jeśli są na komputerze. Oryginały zostają nietknięte.
- Konta AI (ChatGPT, Gemini, Claude) logują się raz dla całego komputera. Gdy zmienisz konto w jednym module, Djin przenosi ustawienie do pozostałych (także klucz API). Model lokalny (LM Studio, Ollama) mają moduły KSzOF. Asystent IPET i Wzory korzystają z kont.

## Architektura

```
src/
  main/main.js            okno Djina (BaseWindow), widoki modułów (WebContentsView), IPC powłoki, synchronizacja kont AI
  main/module-host.js     host modułów: proces główny modułu ładowany bez zmian z podstawionym modułem `electron`
  main/bridges.js         „mosty” kafelek → konkretne miejsce w module (go(), createOpinion()…)
  main/djin-store.js      ustawienia powłoki (intro, dźwięk, pion)
  preload-shell.js
  shell/                  powłoka: intro (scene.js, genie.js, intro.js), kafelki (shell.js), style (shell.css)
  modules/ipet|kszof-b|kszof-wf/   kopie aplikacji źródłowych (main/, renderer/, preload.js)
  modules/wzory/          nowy moduł: main.js, main/docx-fields.js (pola DOCX), main/guard.js, renderer/
```

**Host modułów.** Dla kodu w `src/modules/<id>/` `require('electron')` zwraca podstawiony obiekt:
- `app` z folderem danych modułu,
- `ipcMain` przypięty do widoku modułu (`webContents.ipc`) – kanały o tych samych nazwach w różnych modułach się nie mieszają,
- `BrowserWindow`: okno główne modułu staje się widokiem w oknie Djina, okna PDF i druku pozostają prawdziwymi oknami,
- `session` i `protocol` w osobnej partycji,
- `dialog` przypięty do okna Djina.

Dzięki temu aktualizację modułu z repozytorium źródłowego robi się kopiowaniem katalogu `src/` (i ewentualnie poprawką w `bridges.js`, jeśli zmieniły się nazwy funkcji interfejsu).

**Intro** jest funkcją czasu (`Intro.frame(t)`): prolog, rama księgi, obłoki, latający dywan, lampa, dym (cząsteczki z ziarnem losowania), dżin (SVG), iskry i tekst na zwoju. Dlatego działa płynnie na żywo, można je pominąć i nagrać do filmu:

```bash
xvfb-run -a -s "-screen 0 1920x1080x24" npx electron scripts/render-intro.js intro-djin.mp4 1920 1080
```

Dżin to oryginalna postać narysowana dla Djina (lawendowy duch w kremowym turbanie z piórem i szmaragdowej kamizelce).

## Rozwój

```bash
npm install            # kopiuje też biblioteki (OCR, PDF, DOCX, fonty) do katalogów vendor
npm test               # testy powłoki i Wzorów + testy trzech modułów
npm run test:e2e       # cała aplikacja w Electronie: kafelki → moduły, eksport DOCX/PDF, strażnik
npm start
npm run dist:linux     # AppImage + deb
npm run dist:win       # instalator NSIS
node scripts/make-icon.js && rsvg-convert -w 512 build/icon.svg -o build/icon.png   # ikona
```

Zrzuty ekranu w trybie deweloperskim:
`DJIN_DATA_DIR=/tmp/d DJIN_SHOTS=/tmp/s DJIN_STEPS="nazwa@cel=<encodeURIComponent(JS)>=<ms>,…" npm start`.
Cel to `shell`, `ipet`, `kszof-b`, `kszof-wf` albo `wzory`. Zapisywany jest zrzut powłoki i aktywnego modułu.

GitHub Actions: testy (także e2e pod xvfb) → AppImage/deb i instalator Windows → wydanie przy tagu `v*`.

## Stan prototypu i dalsze kroki

- Platformy: Windows i Linux (Electron). Android – do zrobienia (moduły mają warstwy Capacitora, ale powłoka z widokami wymaga osobnej wersji).
- Instalator Windows nie jest podpisany – Smart App Control może go blokować (podpis lub Microsoft Store, jak w Asystencie IPET).
- Wzory z AI korzystają z kont połączonych w Asystencie IPET. Model lokalny w Wzorach – do dodania.

Licencja kodu: MIT.
