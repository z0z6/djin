# Djin – wskazówki dla pracy nad repo

- Powłoka (intro, kafelki): `src/shell/`; proces główny: `src/main/` (host modułów, mosty kafelków, synchronizacja kont AI).
- Moduły `src/modules/ipet|kszof-b|kszof-wf` to KOPIE `src/` z repozytoriów z0z6/dokshelper, z0z6/kszof-pionB, z0z6/kszof-wf – nie zmieniaj ich kodu w Djinie bez potrzeby. Aktualizacja = skopiowanie `src/` z repo źródłowego (+ testy do `test/modules/<id>/` ze zmienioną ścieżką), potem `npm test` i `npm run test:e2e`.
- Jeśli moduł zmieni nazwy funkcji interfejsu (go, createOpinion, showEditor, state, newAdd, loadState, loadSettings…), popraw `src/main/bridges.js`.
- Moduł Wzory (`src/modules/wzory`) jest napisany dla Djina; wzory dokumentów: `renderer/lib/templates.js` (test sprawdza, że każde pole występuje w treści).
- Prywatność: okna bez sieci (blokada żądań w sesjach), AI tylko przez proces główny i strażnika (`wzory/main/guard.js` + `ai:run` Asystenta IPET).
- Przed pushem: `npm test` i `xvfb-run -a npm run test:e2e`. Komunikaty commitów po polsku.
- Świadome zmiany w kopiach modułów (Djin): `kszof-*/main/ai/providers.js` (effectiveTier) i `kszof-*/main/accounts.js` (withPlan) – Claude domyślnie w planie darmowym. Przy aktualizacji modułu z repo źródłowego zachowaj te dwie linie (komentarz „Djin:”).
- Centrum AI: `src/main/ai-hub.js` (Grok przez Grok Build, DeepSeek/Qwen przez OpenRouter, plany), podpięte do modułów w `module-host.js` (podmiana `createProvider`), UI w `src/shell/ai-center.js`.
- Android (Capacitor, appId pl.z0z6.djin): `scripts/build-android-www.js` składa `www/` (powłoka + `modules/<id>/` + Wzory jako `modules/ipet/wzory.html`), mosty z `bridges.js` stają się plikami `djin-bridge.js` (CSP modułów nie pozwala na eval). Kod Androida: `src/android/`. Test: `xvfb-run -a npm run test:android` (atrapa Capacitora w `test/android/`). `www/` i `android/` są w .gitignore – APK buduje CI (job android).
