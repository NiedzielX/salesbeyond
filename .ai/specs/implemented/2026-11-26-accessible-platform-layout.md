---
status: implemented
created: 2026-11-26
owner: NiedzielX
related:
  - .ai/specs/2026-11-26-accessible-seating-and-event-config.md
  - .ai/runs/2026-11-26-row-selection-ux.md
---

# Platformy dostępne przy dojściach — korekta demonstracyjnego układu

## Problem

Oznaczenie foteli 1 i 3 jako zatok zachowuje gęstość zwykłego rzędu.
Mały box w 3D nie komunikuje miejsca na wózek i dojścia. Użytkownik wskazał,
że platformy powinny być czytelne i znajdować się przy bocznych dojściach.

## Cel i zakres

Zaprojektować generyczne, widoczne platformy w dwóch blokach demo, przy
końcach rzędów i dojściach. Najpierw wyświetlić porównanie układu 2D/3D.
Zachować pary zatoka–opiekun i serwerową walidację. Po akceptacji rozwiązania
wprowadzić jedną kanoniczną geometrię i zgodną migrację inventory/topologii.

Poza zakresem: oficjalny plan Enei, deklaracja zgodności prawnej, powiększanie
liczby miejsc, zmiana realnych rezerwacji, samodzielny deploy/migracja.

## Wymagania

- R1: zatoka ma własny obrys powierzchni i ikonę ♿ w 2D/3D oraz pełną nazwę
  dostępną; nie przypomina zwykłego fotela ani miejsca usuniętego z mapy.
- R2: sąsiadujący fotel opiekuna i dojście tworzą czytelną całość. Nie ma
  krzeseł na powierzchni zatoki lub dojścia. Wymiary są jawnie danymi demo.
- R2a: zachować dwa bloki II-2/III-2 i istniejące osiem ID dostępnych na event
  (cztery zatoki i cztery fotele opiekuna). Nie dodawać nowych inventory seats;
  domyślnie zmieniać tylko geometrię. Zmianę topologii ocenić osobno według R4.
- R3: jedna geometria zasila mapę, picking, kamerę i obrys rzędu; brak kolizji
  z przejściem i balustradą. Widok z zatoki otrzymuje osobną wysokość oczu.
- R4: zachować istniejące ID jeśli zmienia się tylko geometria. Jeżeli zmienia
  się przynależność do rzędu/odcinka, przygotować wersjonowaną, idempotentną
  migrację oraz test aktywnych holdów zamiast podmieniać znaczenie ID po cichu.
- R5: wybrane, zajęte i wolne platformy zachowują osobny stan podglądu,
  dostępności i koszyka. Reguła opiekuna pozostaje transakcyjna.

## Kryteria akceptacji

- AC1: obejrzane porównanie 2D/3D potwierdza powierzchnię, dojście i opiekuna;
  nie używa się twierdzeń o oficjalnej lokalizacji Enei.
- AC2: testy kolizji/topologii wykluczają krzesła i trasę ruchu na platformie;
  wszystkie ID mapują się na tę samą pozycję w obu widokach.
- AC3: keyboard/touch i aria-label obejmują platformę oraz opiekuna na
  390×844 i 1440×900. Widoczny symbol ma minimum 24 CSS px w aktywnym kadrze.
- AC4: quote/hold/conflict/reload/release zachowują obie pozycje i politykę;
  migracja nie zmienia aktywnego holda ani istniejącej ceny.
  Przy samej geometrii wystarcza dowód stabilności ID/cen/relacji. Ewentualna
  migracja topologii wymaga osobnego testu idempotencji i aktywnego holda.
- AC5: lint/typecheck/test/build oraz browser WebGL/2D potwierdzone.

## Projekt rozwiązania

1. Mały fixture platformy + dojścia w eneaLayout/stadium.
2. Wspólna geometria fullChart/Stadium, wysokość oczu i picking.
3. Wersjonowanie topologii inventory tylko jeśli konieczne.
4. Testy domenowe/geometrii, izolowany PostgreSQL i odbiór obrazów.

## Ryzyka i otwarte pytania

Rekomendacja: generyczny układ bocznych platform przy dojściu, bez udawania
oficjalnego odwzorowania Enei. Zmiana topologii musi zostać oceniona przed
migracją. Publikacja i zmiana produkcyjnych danych pozostają osobnymi krokami.

## Realizacja

Niezależny read-only review Luny: brak must-fix; doprecyzowano granicę fixture
i osobne przypadki geometrii/migracji. Draft gotowy do decyzji właściciela.
Właściciel zatwierdził 2026-11-26. Implementacja rozpoczęta.
Geometria `3532018` zachowuje 38 078 ID i osiem pozycji dostępnych na event.
Root zintegrował bryłę podestów/dojść, natywne oznaczenia 2D, symbole 3D,
notice rodzaju miejsca oraz osobną wysokość oczu zatoki. II-2 pozycje 1–4
wymagają nowego runId; przygotowana addytywna migracja obejmuje osiem rekordów
obu eventów, bez zmiany cen/statusów/aktywnych holdów. Nie zastosowano cloud SQL.

Weryfikacja: lint/typecheck/build, 246+1 testów, PostgreSQL 17.6 wraz z migracją,
rerunem, aktywną parą i legacy holdem pass. Obejrzano 2D/3D desktop oraz mobilny
WebGL; symbole mają 34×34 px i nie nakładają się. Mobile touch + keyboard
potwierdził wybór zatoki/opiekuna i atomową parę bez overflow/pageerror.

Follow-up 2026-11-28: root ponownie potwierdził komplet wszystkich ośmiu ID
i pozycje zatok/opiekunów. Platformy nadal nie były na publicznym deployu;
stary bundle nie ma symboli/nowych akcji rzędu. Dodatkowo naprawiono singletony
obrysu 20 rzędów. 265+1 testów, pełne bramki i cztery przypadki WebGL
desktop/mobile pass; docs/qa-evidence/row-platform-2026-11-28/README.md.

Publikacja28.11 po zgodzie właściciela: migracja topologii zastosowana,
oba eventy version4, RLS zachowane. Produkcyjne pair/quote/hold/reload/release
PL/EN i profil pass desktop/mobile. Dodatkowy test wykrył niepewny wybór przez
dekoracyjny symbol na mobile; symbol zastąpiono button przypisanym do ID
zatoki i bieżącego inventory. Publiczny dpl_8dzjgxVokA4oRzLStxbxFEdZzzGK
potwierdził oba symbole, touch/click, Enter/Space i PL/EN. Dowody
docs/qa-evidence/platform-picking-2026-11-28/README.md.
