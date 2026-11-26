---
started: 2026-11-26
ended: 2026-11-26
agent: root
spec: .ai/specs/implemented/2026-11-26-accessible-platform-layout.md
outcome: success
---

# Boczne platformy demo

Zatwierdzone przez właściciela 2026-11-26. Luna: kanoniczny layout i testy
kolizji w osobnym worktree. Root: mapa, scena, kamera i zgodność topologii.
Nie dodajemy ID. Migracja produkcji i publikacja nie są częścią tego kroku.

## Weryfikacja

Stan wyjściowy: 241+1 testów, lint/typecheck/build pass przy poprzednim
przyroście f776f03/cfc9632. Potwierdzić geometrię przed zmianą renderowania.

## Przebieg i wynik

- Geometryczny fixture agenta `002c3c4` zintegrowany jako `3532018`.
  Root review wykrył wystający footprint opiekuna i dojście skierowane ku
  boisku; agent skorygował offsety oraz tylny corridor i dodał testy.
- Podparcie/deck/access włączono do createEneaModel, więc raycast i eksport
  sprawdzają rzeczywistą geometrię. Symbole i notice nie przechwytują pickingu.
- FullChart używa accessibility i wheelchairSpaceType=no-seat, zachowując
  natywny place ID. Fallback korzysta z tych samych footprintów.
- Wybrana zatoka w mapie centruje się bez dodatkowego requestu; polling
  nie porusza kadrem. Test bazowy zaktualizowano na świadomy nowy focus fotela.
- Przygotowano migrację II-2 row1 #1–4 per event, wraz z blokadą event→seats,
  version bump i idempotencją. Bez cloud apply/deploy.
- Full gates: lint/typecheck/build pass, 246 source + 1 compiled API pass.
- PostgreSQL 17.6: cały skrypt pass. Odtworzono starą topologię przed testem,
  dwa przebiegi migracji zachowały aktywny hold pary, legacy hold i ceny;
  quote/create/release oraz wyścigi przeszły. cloudApplied=false.
- Browser WebGL desktop1440×900/mobile390×844 + 2D: zero pageerror/overflow,
  dwa symbole ♿34×34px. Obejrzano /tmp/platform-3d.png,
  /tmp/platform-2d.png oraz /tmp/platform-mobile-3d.png. Screenshot mobilny
  wymagał odsunięcia stałych symboli od siebie, aby się nie nakładały.
- Osobny touch390×844: tap zatoki, keyboard Enter opiekuna, dodanie pary,
  usunięcie samego opiekuna i clear pass. clientWidth=scrollWidth=390.
