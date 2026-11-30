---
started: 2026-11-29
ended: 2026-11-30
agent: c4b_reservations / c4b_sql_finish
spec: .ai/specs/2026-11-29-stripe-sandbox-checkout.md
outcome: success
---

## Zadanie

Przygotować migrację prywatnych rezerwacji sandbox checkout oraz odtwarzalne testy na odizolowanym PostgreSQL 17. Zdalna baza Supabase pozostaje poza zakresem tego przebiegu.

## Przebieg

- Sprawdzono zatwierdzony zakres C4b, kontrakt RPC, migracje holdów i wskazówki Supabase dotyczące uprawnień, RLS, indeksów FK i kolejności blokad.
- Istniejące RPC inventory i quote rozstrzygają dostępność na podstawie stanu i `seats.expires_at`. Nowy claim korzysta z tego samego terminu, a przejęcie wygasłego miejsca czyści poprzedniego właściciela pod blokadą fotela.
- Start utrwala snapshot v2 z wersją i pierwotnym `holdExpiresAt`, osobny termin 31 minut oraz stabilny klucz próby. Attach przenosi całą grupę pod blokadami, a snapshot źródłowego holda pozostaje czytelny po jego zwolnieniu.
- Siedem RPC jest dostępnych dla `service_role`. Tabele order i inbox są prywatne, mają włączone RLS i nie przyznają bezpośrednich uprawnień rolom aplikacji.
- Webhook przed attach trafia do inboxa. Wynik RPC rozróżnia zapis odroczony, duplikat, zastosowaną zmianę i zdarzenie zignorowane. Potwierdzenie wymaga zgodnego reference, kwoty, waluty i kompletu własnych miejsc przed terminem według zegara bazy.
- Start kolejnego ordera rozpoznaje wygaśnięcie poprzedniego bez blokowania jego grupy miejsc. Własny odczyt i webhook nadal mogą rozstrzygnąć starszą rezerwację. Kompensacja może zamknąć niepodpiętą próbę pod blokadą ordera przed wygaszeniem sesji dostawcy.

## Weryfikacja

- Odtworzono błąd asercji o miejscu opiekuna przez uruchomienie tego samego `database/tests.sql` bez migracji checkout. Powtórne uruchomienie B5a pozostawiało starszą definicję helpera quote. Harness przywraca definicje B2 po testach rerun B5a. Te same asercje przeszły bezpośrednio przed migracją checkout i po niej.
- `python3 scripts/test-holds-postgres.py` przeszedł na PostgreSQL 17.6 z lokalnego cache i z wymuszonym `--pull=never` na czas tego przebiegu. Kontener nie miał sieci ani portu hosta. Sprawdzono pełne inventory obu eventów po 38 078 miejsc, wcześniejsze snapshoty i wyścigi holdów.
- Testy checkout sprawdziły grants, ownership, snapshot pary, ponowienie, atomowy konflikt częściowo nakładających się grup, odroczony i równoległy webhook, mismatch, sold, reclaim przez v1/v2, anulowanie i płatność w obu kolejnościach, przekroczenie deadline podczas oczekiwania na blokadę oraz wygaszenie stanu unknown.
- W świeżym evencie tego samego kontenera zastąpiono wyłącznie `sb_checkout_begin` poprzednim wariantem kolejności blokad. PostgreSQL zgłosił `deadlock detected` w scenariuszu, który przeszedł z poprawioną funkcją. Kontener usunięto po teście.
- `git diff --check` oraz kompilacja składni trzech skryptów Python przeszły. Bramki JS i test przeglądarkowy należą do przebiegu integracyjnego C4b.

## Wynik

Gotowa migracja i odtwarzalny test transakcji na lokalnym PostgreSQL. Zdalna baza Supabase i Stripe nie uczestniczyły w przebiegu.

## Lekcje

Test powtórnego wykonania starej migracji zastępującej funkcje musi przywrócić ich końcowe definicje przed testem kolejnej migracji. W start checkout blokowanie kolejno dwóch osobno posortowanych grup łamie globalną kolejność blokowania miejsc.

## Kontynuacja po review

Blokada przed kompensacją zapisuje `review_required`. Ta wartość pozostaje czytelna po utracie odpowiedzi na zapis, zanim serwer potwierdzi wygaśnięcie nieopłaconej Sesji. Serwer wywołuje przejście do `failed` po tym potwierdzeniu. Dowód zapłaty zapisany przed blokadą lub w jej trakcie zachowuje stan review. Dodano scenariusze SQL dla obu kolejności oraz ponowienia blokady i finalizacji. Kompilację składni skryptu i kontrolę diffu wykonano w tym worktree, a wykonanie scenariuszy PostgreSQL jest częścią przebiegu integracyjnego.
