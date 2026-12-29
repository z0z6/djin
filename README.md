# Djin

**Magiczny pomocnik od dokumentów SOSW.** Djin łączy w jednej aplikacji trzy dotychczasowe projekty:
[Asystent IPET](https://github.com/z0z6/dokshelper), [KSzOF-B](https://github.com/z0z6/kszof-pionB) i [KSzOF-WF](https://github.com/z0z6/kszof-wf).
Dodaje do nich bibliotekę wzorów (MEN, ORE, kuratoria), dodawanie uczniów z dokumentów, które już masz, szablony z Twoich druków i pisanie dokumentów na podstawie dokumentów źródłowych.
Całość jest opakowana w baśniową oprawę: okładka z dżinem zapraszającym gestem i prosty ekran z kafelkami zadań.

![Okładka – dżin zaprasza gestem](docs/zrzuty/1-okladka.png)



## Jak to działa dla użytkownika

1. **Okładka** – statyczna, fotorealistyczna okładka: dżin o lekko fioletowej skórze wyłania się z lampy i zaprasza gestem. Obok logo Djin, jedno zdanie zaproszenia i przycisk **Wypowiedz życzenie** (działa też `Enter`). Okładkę można wyłączyć („Nie pokazuj okładki przy starcie” albo *Ustawienia Djina*). Ten sam dżin jest na banerze nad kafelkami, w pasku u góry i w ikonie aplikacji. Plik: `src/shell/assets/okladka.jpg` (16:9). Bez niego Djin pokazuje złotą lampę.
2. **Rola** – przy pierwszym starcie jedno pytanie: *„Kim jesteś w ośrodku?”* i osiem dużych kafelków: wychowawca, nauczyciel WF, pedagog specjalny, psycholog, logopeda, fizjoterapeuta, terapeuta SI, koordynator zespołu. Djin pamięta wybór i pokazuje dokumenty tej roli. Rolę zmienia się w *Ustawieniach*.
3. **Kafelki** – kolorowe, z ikoną i nazwą, w czterech grupach (opis po najechaniu):

| Grupa | Kafelki | Moduł |
|---|---|---|
| **Uczniowie** | Dodaj uczniów · Moi uczniowie · Usuń dane | Wzory, Asystent IPET, powłoka |
| **IPET, WOPFU i dokumenty zespołu** | IPET · WOPFU · Ocena wstępna oraz – zależnie od roli – oceny pedagoga, psychologa, logopedy, fizjoterapeuty, profil sensoryczny, programy (rewalidacja, umiejętności społeczne, AAC), wskazówki dla rodziców, ocena efektywności | Asystent IPET |
| **Kwestionariusz KSzOF** | Informacja do WOPFU · Ocena śródroczna · Ocena roczna · Moje oceny · Pusty kwestionariusz | KSzOF-B, a u nauczyciela WF – KSzOF-WF |
| **Inne pisma** | Wzory urzędowe · Moje szablony · Z dokumentu źródłowego · Komplet dla kilku uczniów | Wzory |

   **Dostosuj kafelki** pokazuje wszystkie kafelki: kliknięcie ukrywa albo włącza kafelek dla tej roli.

4. **„Dla kogo?”** – po kliknięciu dokumentu Djin pyta tylko o ucznia.
   - IPET, WOPFU, oceny specjalistów, programy i dokumenty KSzOF mają **druki ustalone w ośrodku**: Djin nie pyta o wzór ani o układ.
   - Jeśli uczeń ma już ten dokument, otwiera się on. Jeśli nie – powstaje z danymi ucznia (IPET i pozostałe druki zespołu w wersji wzorcowej, bez AI).
   - Ocena KSzOF dostaje dane ucznia i arkusz jego klasy (I–III, IV–VIII, przysposabiająca do pracy). O arkusz Djin pyta tylko wtedy, gdy nie wynika on z klasy, wieku ani orzeczenia.
   - Własny szablon jest dla pism, które ustalonego druku nie mają.
5. **Dane szkoły** – jedno okno (nazwa, adres, dyrektor, rok szkolny, Twój podpis) wypełnia ustawienia wszystkich modułów.

W module zamiast menu bocznego jest jeden rząd zakładek. Pasek u góry pokazuje dokument i ucznia (np. *Ocena roczna – Hanna Zawada*), ma przycisk **Kafelki**, stan AI i ustawienia.

![Wybór roli](docs/zrzuty/9-rola.png)
![Ekran kafelków](docs/zrzuty/2-kafelki.png)
![Dla kogo?](docs/zrzuty/10-dla-kogo.png)

## Zapisz / Odczytaj i usuwanie danych

Djin zapisuje pracę sam. Przyciski **Zapisz** i **Odczytaj** na górnym pasku (na telefonie pod kafelkami i w Ustawieniach) służą do kopii i przenoszenia danych między urządzeniami.

- **Zapisz** tworzy jeden zaszyfrowany plik `.djin`: uczniowie, dokumenty zespołu, oceny KSzOF, pisma, skany, szablony i dane szkoły. Nie ma w nim kont ani kluczy AI. Szyfrowanie: Argon2id (128 MiB) i AES-256-GCM. Bez hasła pliku nie da się odczytać.
- **Odczytaj** pyta o hasło, a potem o to, **co** wczytać i **których uczniów**. Uczeń, który już jest w Djinie, dostaje tylko brakujące dane. Gdy ten sam dokument jest w dwóch różnych wersjach, wybierasz: nowsze albo Twoje. Wersja wzorcowa nigdy nie zastępuje opracowanej.
- **Usuń dane** pozwala zaznaczyć kilku uczniów, wybrane dokumenty, oceny, pisma, skany, szablony albo wszystko naraz. Uczeń znika ze wszystkich modułów, razem ze skanami, a także z kopii automatycznych. Przy większej liczbie pozycji trzeba wpisać słowo USUŃ. Pliki Word i PDF zapisane wcześniej na dysku zostają.

![Usuwanie danych](docs/zrzuty/11-usuwanie.png)
![Odczytaj – wybór danych i uczniów](docs/zrzuty/12-odczytaj.png)

## Uczniowie z dokumentów

Kafelek **Dodaj uczniów z dokumentów**: wrzucasz wiele plików naraz albo cały folder, a Djin zakłada karty uczniów.

- **Pliki**: Word (.docx, .doc), LibreOffice (.odt), RTF, tekst, HTML, PDF, skany i zdjęcia (JPG, PNG…), listy i wykazy klas (Excel .xlsx, CSV, tabela w Wordzie). Zdjęcie może być zrobione pod kątem – Djin prostuje kartkę. Na telefonie zdjęcie zrobisz od razu z aplikacji.
- **Dane**: imię i nazwisko, data urodzenia, klasa, rodzaj niepełnosprawności (ze stopniem niepełnosprawności intelektualnej), a także PESEL, rodzice, adres, wychowawca, numer i data orzeczenia, poradnia, okres.
- **Tabela do sprawdzenia**: pliki jednego ucznia łączą się w jeden wiersz (orzeczenie ma pierwszeństwo), niepewne i brakujące dane są podświetlone, a przy każdej widać fragment dokumentu.
- **Zapis**: uczniowie trafiają do Asystenta IPET (razem ze skanami) i do kartotek KSzOF-B i KSzOF-WF (lista „Dla kogo?” przy kafelkach). Zapis nie uruchamia AI, a wzorcowe IPET, WOPFU i pozostałe dokumenty powstają przy pierwszym otwarciu ucznia. Uczniom, którzy już są w Djinie, uzupełniają się puste pola.

![Uczniowie z dokumentów](docs/zrzuty/7-uczniowie-z-dokumentow.png)

## Wszystkie funkcje dotychczasowych aplikacji

Moduły działają **bez zmian w kodzie** (`src/modules/<id>/` to kopie `src/` z repozytoriów źródłowych), więc mają wszystkie dotychczasowe funkcje:

- **Asystent IPET** (`ipet`): OCR orzeczeń (Tesseract, pdf.js), parser orzeczenia, pseudonimizacja i strażnik prywatności, agent AI (konta ChatGPT, Gemini, Claude, klucz API) z dziennikiem wysyłek, komplet dokumentów (WOPFU, IPET, oceny specjalistów, programy, wskazówki dla rodziców, zawiadomienie, protokół) i eksport DOCX.
- **KSzOF-B** (`kszof-b`) i **KSzOF-WF** (`kszof-wf`): kwestionariusze w terminach obserwacji, profil wykonania, generator opisu funkcjonowania i oceny opisowej, bank zaleceń, kartoteka (Vulcan), dokumenty DOCX/PDF/druk, puste arkusze, bezpieczny zapis z kopiami, model lokalny (LM Studio, Ollama, GGUF) i konta AI.

![KSzOF-B w Djinie – nowa ocena roczna](docs/zrzuty/4-kszof-ocena-roczna.png)

## Moduł Wzory (nowy)

- **Wzory urzędowe** – 9 dokumentów w 4 grupach. *Zespół i rodzice*: zawiadomienie o spotkaniu zespołu, protokół, potwierdzenie odbioru kopii WOPFU/IPET, wniosek o udział specjalisty. *Pomoc psychologiczno-pedagogiczna*: informacja o formach pomocy, notatka ze spotkania z rodzicem. *Ocena i dostosowania*: ocena efektywności pomocy, dostosowanie wymagań. *Współpraca z poradnią*: informacja o funkcjonowaniu ucznia dla PPP. Każdy wzór ma opisaną podstawę prawną i formularz tylko z polami, których Djin nie zna. Dane ucznia i szkoły wstawia sam. Podgląd na żywo, zapis do Worda.
  Przepisy nie narzucają obowiązkowych wzorów. Układ jest wzorowany na przykładowych dokumentach kuratoriów i ORE, a treść każdego wzoru zmienisz w `src/modules/wzory/renderer/lib/templates.js`.
- **Moje szablony** – z druku, którego używasz, powstaje szablon. Druk może być pusty albo wypełniony.
  - **Źródło**: Word, LibreOffice, RTF, PDF, skan albo zdjęcie. Z pliku .docx zostają czcionki, tabele, logo i stopki; ze skanu Djin odtwarza tekst, tabele, kratki i miejsca do wpisania.
  - **Pola** Djin wyznacza sam: dane ucznia, orzeczenie, rok szkolny, półrocze, daty, dane szkoły, opisy pod nagłówkami, wiersze tabel i kratki. Drugi egzemplarz tego samego druku (opcjonalnie) pokazuje dokładnie, co się zmienia. Znaczniki `{{Imię i nazwisko}}`, `[[klasa]]`, `«data»` też działają.
  - **Poprawki** robisz na podglądzie: zaznaczony tekst zamienia się w pole, pole w stały tekst, a tabela może mieć dowolną liczbę wierszy.
  - **Dane dziecka z druku nie zostają w szablonie** – przed zapisem Djin ostrzega, jeśli w stałym tekście jest imię, zdrobnienie, nazwisko, PESEL, adres, rozpoznanie albo nazwisko innego ucznia.
  - **Wypełnianie**: wybierasz jednego lub kilku uczniów, dane wpisują się same, podgląd zmienia się na bieżąco. Zapis do Worda, na komputerze także do PDF.
  - Wzory zapisane w wersji 0.1 działają bez zmian.
- **Z dokumentu źródłowego** – zaznaczasz dokumenty ucznia, które już są w Djinie (IPET, WOPFU, oceny specjalistów, oceny KSzOF), albo dodajesz opinię lub orzeczenie PPP, poprzedni IPET, notatki albo zdjęcia, a Djin przygotowuje wybrany dokument: wzór z biblioteki albo dokument zespołu (WOPFU, IPET, ocenę ICF, ocenę efektywności, wskazówki dla rodziców).
  - **Z AI** (konto połączone w Asystencie IPET): do AI trafia tylko tekst po pseudonimizacji. Sprawdzają go dwa strażniki – Wzorów (dane wybranego ucznia, szkoła, dyrektor) i Asystenta IPET (dane wszystkich uczniów). Wysyłka jest widoczna w zakładce *Prywatność*.
  - **Bez AI**: Djin dobiera do sekcji pasujące zdania z dokumentu, a nauczyciel je redaguje.
- **Komplet dla kilku uczniów** (na komputerze) – zaznaczasz własne szablony i wzory urzędowe oraz uczniów, a Djin wpisuje dane i zapisuje wszystkie pliki Word do jednego folderu, z podfolderem dla każdego ucznia. Wspólne pola (np. termin spotkania) wpisujesz raz. Na końcu dostajesz listę miejsc do uzupełnienia. Treści i układu szablonów Djin nie zmienia.
- **Uczniowie** – lista łączy uczniów z orzeczeń, z dokumentów i z ocen KSzOF. Ucznia można też wpisać ręcznie.

![Wzór: zawiadomienie o spotkaniu zespołu](docs/zrzuty/5-wzor-zawiadomienie.png)
![Szablon z dokumentu – pola zaznaczone na podglądzie](docs/zrzuty/8-szablon-z-dokumentu.png)
![Z dokumentu źródłowego – tekst dla AI bez danych osobowych](docs/zrzuty/6-dokument-zrodlowy.png)

## Centrum AI

Centrum AI (przycisk na górnym pasku) to jedyne miejsce wyboru modelu – moduły (IPET, KSzOF-B, KSzOF-WF, Wzory) nie mają własnej zakładki „AI” w ustawieniach, a ich przyciski „Połącz konto AI” / „Ustawienia AI” otwierają Centrum AI. Wybrany model obsługuje wszystkie moduły.

| Model | Jak się łączy | Start |
|---|---|---|
| ChatGPT | darmowe konto, program Codex | plan darmowy |
| Google Gemini | darmowe konto Google, program Antigravity | plan darmowy |
| Claude | konto Claude, program Claude Code | plan darmowy – Claude Code nie działa na darmowym planie Claude, więc Djin używa go dopiero po wykryciu planu płatnego (Pro, Max) |
| Grok | konto X / Grok, program Grok Build (`grok login --device-auth`) | plan darmowy (ograniczone limity) |
| DeepSeek | klucz OpenRouter (darmowy) | tylko modele bezpłatne (`:free`) |
| Qwen | klucz OpenRouter (darmowy) | tylko modele bezpłatne (`:free`) |
| Claude – klucz API | klucz z console.anthropic.com | płatny za zużycie, używany tylko po wybraniu |
| Model lokalny | Ollama / LM Studio (panel „Skonfiguruj model”) | bez limitów |

- **Każde konto startuje jako darmowe.** Plan płatny włącza się dopiero, gdy Djin go wykryje (np. OpenRouter: `is_free_tier: false`, Grok: plan konta). Można go też ustawić ręcznie: Auto / Darmowy / Płatny.
- Gdy model wyczerpie limit, zadanie przechodzi na kolejne połączone konto.
- Klucz OpenRouter jest zaszyfrowany na komputerze (`safeStorage`).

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
  main/djin-store.js      ustawienia powłoki (okładka, rola, ukryte kafelki, pion)
  preload-shell.js
  shell/role.js           role w SOSW, grupy i kafelki
  shell/zbior.js          usuwanie zbiorcze, zawartość i łączenie pliku .djin (komputer i Android)
  shell/skarbiec.js       szyfrowanie pliku .djin (Node i WebCrypto)
  shell/dane-ekran.js     ekrany: usuwanie danych, Zapisz, Odczytaj
  main/dane-host.js       to samo na dysku komputera: skany, szablony, kopie
  shell/dane.js           uczniowie ze wszystkich modułów, arkusz KSzOF dla klasy, dane szkoły (komputer i Android)
  shell/                  powłoka: okładka, wybór roli, kafelki, „Dla kogo?” (shell.js), grafika lampy i tła (scene.js), style (shell.css), assets/okladka.jpg
  modules/ipet|kszof-b|kszof-wf/   kopie aplikacji źródłowych (main/, renderer/, preload.js)
  modules/wzory/          nowy moduł: main.js, main/docx-fields.js (pola DOCX), main/guard.js, renderer/
  main/ai-hub.js          Centrum AI: Grok (Grok Build), DeepSeek i Qwen (OpenRouter), plany darmowe/płatne
  shell/ai-center.js      ekran Centrum AI
  android/                Android: window.djin dla powłoki, przycisk powrotu w modułach, window.api Wzorów
scripts/build-android-www.js   składa www/ dla Capacitora (powłoka + strony modułów + mosty kafelków)
```

**Host modułów.** Dla kodu w `src/modules/<id>/` `require('electron')` zwraca podstawiony obiekt:
- `app` z folderem danych modułu,
- `ipcMain` przypięty do widoku modułu (`webContents.ipc`) – kanały o tych samych nazwach w różnych modułach się nie mieszają,
- `BrowserWindow`: okno główne modułu staje się widokiem w oknie Djina, okna PDF i druku pozostają prawdziwymi oknami,
- `session` i `protocol` w osobnej partycji,
- `dialog` przypięty do okna Djina.

Dzięki temu aktualizację modułu z repozytorium źródłowego robi się kopiowaniem katalogu `src/` (i ewentualnie poprawką w `bridges.js`, jeśli zmieniły się nazwy funkcji interfejsu).

## Rozwój

```bash
npm install            # kopiuje też biblioteki (OCR, PDF, DOCX, fonty) do katalogów vendor
npm test               # testy powłoki i Wzorów + testy trzech modułów
npm run test:e2e       # cała aplikacja w Electronie: kafelki → moduły, eksport DOCX/PDF, strażnik
npm start
npm run dist:linux     # AppImage + deb
npm run dist:win       # Windows 10/11: instalator NSIS + wersja przenośna (portable)
npm run dist:win7      # Windows 7/8/8.1: wersja przenośna na Electronie 22
npm run test:android   # wersja na Androida (www/) w Electronie z atrapą Capacitora
npm run android:sync   # www/ + npx cap sync android (najpierw: npx cap add android && python3 scripts/android-setup.py)
python3 scripts/make-icon.py   # ikona z twarzy dżina na okładce
```

Zrzuty ekranu w trybie deweloperskim:
`DJIN_DATA_DIR=/tmp/d DJIN_SHOTS=/tmp/s DJIN_STEPS="nazwa@cel=<encodeURIComponent(JS)>=<ms>,…" npm start`.
Cel to `shell`, `ipet`, `kszof-b`, `kszof-wf` albo `wzory`. Zapisywany jest zrzut powłoki i aktywnego modułu.

GitHub Actions: testy (także e2e pod xvfb, również na Electronie 22, oraz test wersji na Androida) → AppImage/deb, Windows 10/11 (instalator + portable), Windows 7 (portable), Android (APK) → wydanie przy tagu `v*`. APK jest podpisany stałym kluczem, gdy w repozytorium są sekrety `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` (wtedy aktualizacje nie kasują danych). Bez nich powstaje APK testowy (klucz debug).

## Stan prototypu i dalsze kroki

- Platformy:
  - **Windows 10/11**: instalator `Djin-…-instalator.exe` albo wersja przenośna `Djin-…-portable.exe`. Wersja przenośna trzyma dane w folderze „Djin - dane” obok pliku .exe, więc działa np. z pendrive'a.
  - **Windows 7/8/8.1 (x64)**: wersja przenośna `Djin-…-win7-portable.exe` na Electronie 22 (warstwa zgodności `src/main/compat.js`). Kwestionariusze KSzOF, wzory i dokumenty działają. Programy kont AI (ChatGPT, Gemini, Claude Code) wymagają Windows 10+. Odczyt PDF w Asystencie IPET i we Wzorach może nie działać na starszej przeglądarce wbudowanej – wtedy wczytaj skan jako zdjęcie (JPG/PNG).
  - **Linux**: AppImage i deb.
  - **Android**: `Djin-…-android.apk` (Capacitor). Okładka i kafelki jak na komputerze. Moduły IPET, KSzOF-B, KSzOF-WF i Wzory to osobne strony – przycisk „✦ Djin” albo systemowe „Wstecz” wraca do kafelków. Dane zostają w prywatnym katalogu aplikacji (kopia w chmurze Google wyłączona), dokumenty zapisuje się przez „Udostępnij”. AI na telefonie: klucz API Claude w ustawieniach modułu. Programy kont z Centrum AI (Codex, Antigravity, Claude Code, Grok Build) działają tylko na komputerze.
- Instalator Windows nie jest podpisany – Smart App Control może go blokować (podpis lub Microsoft Store, jak w Asystencie IPET).
- Wzory z AI korzystają z kont połączonych w Asystencie IPET. Model lokalny w Wzorach – do dodania.

Licencja kodu: MIT.
