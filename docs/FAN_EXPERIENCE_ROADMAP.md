# Pełne doświadczenie kibica — SalesBeyond / Enea

Cel właściciela: pełne doświadczenie kibica na poziomie produktu referencyjnego, własny wygląd SalesBeyond i Enea jako pierwszy obiekt. Bez edytora stadionów i panelu organizatora. Właściciel wyraźnie zlecił budowę modelu kodem według blueprintu; dostarczenie BLEND/GLB i zakup skanu nie są zależnościami.

## Najnowszy przyrost — 2026-11-29

B6 porównuje do trzech miejsc z kadrami, ceną bazową i jawną świeżością
odczytu; działa w3D i fallbacku, PL/EN. Odbiór lokalny desktop/mobile zakończony,
273+1 testów i pełne bramki pass. Naprawiono też ponowne naliczanie mnożnika
ceny eventB w koszyku. [Spec i kryteria](../.ai/specs/implemented/2026-11-29-seat-comparison.md),
[dowody integracji](qa-evidence/seat-comparison-integration-2026-11-29/README.md).
Po zgodzie właściciela opublikowane: productionREADY
`dpl_5rz6rSQTxAoXHKBhnHUK9apwsHnE`, źródła553077b. Publiczny desktopWebGL
oraz mobilefallback i poprawna cenaB78PLN odebrane.
[Dowody produkcyjne](qa-evidence/seat-comparison-production-2026-11-29/README.md).

## Checkout — publikacja z wyłączonym checkoutem 2026-11-30

C4b: gotowy kod panelu płatności testowej, odzyskiwanie zamówienia, webhook
z kontrolą podpisu/kwoty oraz prywatne rezerwacje.318+1 testów i pełne bramki,
realne PG races oraz lokalny browser desktop/mobile przeszły.
[Dowody i granice](qa-evidence/checkout-local-2026-11-30/README.md).
Po jawnej zgodzie właściciela migracja i kod e934eae są na produkcji:
`dpl_D3Eg2KomMPofbFJTeDaSwid4raMj` READY. Checkout wyłączony, bez nowych sekretów.
Rzeczywiste hold/recovery/release obu eventów desktop/mobile oraz WebGL i
porównanie przeszły. [Dowody produkcyjne](qa-evidence/checkout-production-2026-11-30/README.md).
Rzeczywisty Stripe sandbox E2E pozostaje otwarty: właściciel odłożył konto na później.

## Bilet demonstracyjny — lokalny odbiór C4c 2026-11-30

Zatwierdzone i zaimplementowane: podgląd/SVG/druk PL/EN z własnego order paid,
ze świeżym odczytem API każdej operacji. Kwoty i typy ze snapshotu, miejsca
na platformach opisane.330+1, lint/typecheck/build i browser desktop/mobile pass;
wydruk do10 miejsc na1A4. Kod0f63ae9. Po zgodzie właściciela publikacja d2f9292 zakończona30.11:
dpl_4xy5enoEw3Tg1KhjnPHo5QP5PXGc READY, alias salesbeyond.vercel.app potwierdzony.
Checkout wyłączony; regresja produkcyjnych holdów obu eventów i3D/porównania pass.
[Dowody produkcji](qa-evidence/demo-ticket-production-2026-11-30/README.md).
[Spec](../.ai/specs/implemented/2026-11-30-test-ticket-fulfillment.md),
[dowody i ograniczenia](qa-evidence/demo-ticket-2026-11-30/README.md).
QR/walidacja i e-mail pozostają dalszym zakresem; dokument nie daje wstępu.

## Dalszy etap: sprzedaż biletów

C4a i kod C4b są wdrożone w opisanym wyżej zakresie; płatności są wyłączone.
C4c odebrane lokalnie w ograniczonym zakresie dokumentu demo.
Wydanie QR/e-mail, zwroty i obsługa C5 pozostają dalszymi propozycjami. [Plan całości i wstępne szacunki](../.ai/EXECUTION_PLAN.md#plan-całości-doświadczenie-kibica-i-sprzedaż-biletów--aktualizacja-2026-11-29)
zapisuje etapy kibic → sprzedaż oraz granice względem pełnego parity platformy.

## Kolejność i stan

Stan bieżący: 2026-11-28. Produkcja zawiera platformy przy dojściach, pełne
podświetlenie rzędów, PL/EN i dwa profile klubowe. Rzeczywisty flow pary
zatoka/opiekun → quote → hold → locale/profil → reload → release przeszedł
na desktopie i390×844. Migracja topologii ośmiu istniejących pozycji obu
wydarzeń wykonana, inventory version4. Dowody:
[wydanie](qa-evidence/production-platforms-2026-11-28/README.md).
Poniższe późniejsze sekcje chronologiczne opisują historię, nie bieżące blokady.

| Etap | Rezultat | Stan |
|---|---|---|
| 1 | Wszystkie widoczne fotele we wspólnym katalogu | Kod: 38 078 foteli, 19 bloków, cztery trybuny i połączone narożniki; każdy ma ID |
| 2 | Spójna mapa 2D i model 3D | Natywny renderer 2D biblioteki, dokładny chart i jawne mapy ID; uproszczony SVG jako fallback. Rzeczywisty kompilator potwierdza zgodność wszystkich pozycji i ID |
| 3 | Koszyk i grupy w budżecie | Kod: limit10, atomowe dodanie, grupy bez alejek; propozycje zachowane przy podglądzie/pollingu, aktualizowane ceny/statusy i ponowne sprawdzenie po utracie źródła live. Dane wydarzenia demo |
| 4 | Autorska rekonstrukcja Enei w kodzie | Kod i obejrzane rendery CPU: ciągła misa, różne poziomy, biała łukowa membrana, kratownice i gęste niebieskie fotele. Wymaga odbioru w aplikacji i dalszego porównania z referencjami |
| 4a | Symulowana widownia w podglądzie3D | Kod21listopada: jedna instancjonowana geometria ciemnych sylwetek, przełącznik puste/z kibicami, ukryty obserwator i zgodne miniatury. Kontroler CPU/StrictMode57perspektyw oraz porównanie CPU:pass. Niezależne od biletów/holdów; obraz/płynnośćC5 nadal pending. |
| 5 | Spójność geometrii, foteli i kamery | Wspólne parametry; testy podparcia foteli, kadru panoramy i wszystkich bloków. Dokładne oficjalne rzędy/numery nie są zweryfikowane |
| 6 | Ceny, filtry i reguły wydarzenia | Wdrożone B5a: typ normalny/ulgowy/dziecko per fotel, eventowe limity 1–10 / 2–6, serwerowy quote v2 i dokładny snapshot ceny. Production desktop/mobile potwierdzają quote, hold, recovery i release. Dane pozostają demo |
| 6a | Miejsca dostępne | Platformy przy dojściach, filtr, pary i migracja wdrożone28.11. Produkcyjny pair/quote/hold/recovery/release pass na desktop/mobile. Bezpośredni wybór symbolu ♿ otrzymał natywny przycisk po wykryciu luki dotyku; szczegóły w QA platform-picking-2026-11-28 |
| 7 | Quote, hold, wygaśnięcie, wznowienie i konflikt | Supabase/Vercel połączone. Transakcje/konflikty/expiry odebrane w A2, UI pair/recovery/release ponownie28.11 po publikacji B5b. Płatności i produkcyjny operator sprzedaży pozostają poza obecnym demo |
| 8 | Odbiór całego flow na telefonie i desktopie | Browser/WebGL działa; produkcyjny desktop1440×900 i mobile390×844 potwierdzone. Fizyczny telefon i manualny screen reader pozostają osobnymi granicami pilota, nie historyczną blokadą narzędzia |
| 9 | Docelowe MVP pod stałym linkiem | Obecne przyrosty wdrażane na salesbeyond.vercel.app. Sam deploy nie zamyka etapów 4–8 |

## Model według blueprintu i nagrania

Widowniaa46fba9 jest opublikowana production READY. Tryby „Puste trybuny / Z kibicami” zachowują miejsce/kamerę/hold i mają miniaturę po commit docelowej maski.160+1testów i kontroler StrictMode57perspektyw:pass; HTTP UI/sceny/API:pass. [Dowody i granice odbioru](qa-evidence/crowd-2026-11-21/README.md). Pełny obraz i płynność pozostają otwarte.

Przyrost9584df7: dwa napisy Beyond na szarym pasie, tor kolejnych podglądów od strony boiska i dach pomijany tylko podczas lotu.155+1 testów, rzeczywisty kontroler R3F na CPU oraz HTTP po production READY:pass. Nie odtworzono końcowego oka pod murawą; wykryto i naprawiono przecinanie stopni/membrany. [Log](../.ai/runs/2026-11-20-beyond-and-seat-camera.md). Następna nowa funkcja: symulowana widownia4a; odbiór rzeczywistego obrazu nadal otwarty.

Aktualny przyrost20listopada:18e1630 (kratownice/żebra/elewacja),768e029 (ciągłość grup i jawna nawigacja do fotela). Production READY i HTTP assetów/usługi potwierdzone w `.ai/runs/2026-11-20-fan-flow-continuation.md`;153+1 testów. To nadal nie jest odbiór wizualny/telefonu. Kontrolne obrazy geometrii: `docs/qa-evidence/enea-fidelity-2026-11-20/README.md`.

Blueprint rozpoczyna od budowy stadionu w Three.js z wieloma poziomami, przejściami, membranowym dachem i instancjami krzeseł z metadanymi. Nagranie pokazuje ciągłą gęstą misę, wyróżnienie całego bloku i płynne zbliżenie do trybuny. To referencje wyglądu i zachowania, nie gotowe źródła ani instrukcja kupna skanu.

`eneaLayout.ts` jest źródłem profili, narożników i powierzchni dachu. `eneaModel.ts` generuje architekturę, `stadium.ts` wszystkie fotele, a `fullChart.ts` plan 2D. Testy kompilatora porównują wszystkie ID i pozycje. Model nie jest fotogrametrią ani oficjalną bazą biletową Enei; numery i statusy pozostają demonstracyjne. Nie użyto modelu/tekstur z oferty CGTrader. Publiczny podgląd służył wyłącznie jako referencja bryły.

## Faktyczne użycie silnika

Domyślny plan 2D montuje rzeczywisty `createRenderer` z przypiętego pakietu przez publiczne API. Domyślne 3D jest własnym R3F. Wariant `?renderer=local` pozostaje wcześniejszym testem natywnego 3D dla 648 miejsc. To integracja dostępnego runtime, nie przeniesienie pełnego produktu ani prywatnych źródeł. UI, katalog, kamera, koszyk i model są nasze.

## Bieżący etap: jakość stadionu i odbiór całego doświadczenia

B5a 2026-11-25: dwa eventy i cenniki typów są w prywatnym schemacie Supabase.
Rzeczywisty quote→hold→idempotent replay→release przeszedł, nowe tabele mają RLS
deny-all, a RPC są dostępne wyłącznie przez backend `service_role`. Deployment
`dpl_5XwC5qZpyLB5qQDoDFT2dhSjVngz` (`ed2f128`) jest READY na production.
Desktop i mobile 390×844 przeszły wybór typu, quote 126 zł, hold, reload/recovery
i release; brak overflow, błędów konsoli oraz error/fatal w logach Vercel.

Stan na 2026-11-20: źródła 91272b3 wdrożone production READY na salesbeyond.vercel.app. 147 testów źródeł + 1 test gotowego API, lint/typecheck/build przeszły. Rzeczywisty HTTP potwierdza quote/inventory, wyścig dwóch sesji, własność, idempotencję, odzyskanie i release. To nie jest dowód wyglądu ani pełnej ścieżki w przeglądarce.

| Kolejność | Konkretny rezultat | Kryterium odbioru | Stan |
|---|---|---|---|
| V1 | Trzy uwagi właściciela zamknięte na ekranie | Zwykły adres zaczyna od panoramy; pełny dach w panoramie, zamierzony przekrój w sektorze; rzeczywisty kliknięty rząd zamiast narzuconego 6. Obserwacja na desktopie i małym ekranie | Przyjęte 2026-11-24: osiem produkcyjnych kadrów WebGL2 plus pełne kadry UI potwierdzają panoramę, lokalny przekrój i rząd 1 na desktop/mobile |
| V2 | Czytelna sylwetka Enei i poprawne kadry | Panorama z dachem, cztery trybuny, narożniki, sektor i perspektywa fotela porównane z blueprintem/nagraniem/referencjami. Lista konkretnych różnic przed poprawianiem geometrii | Przyjęte dla proceduralnego MVP Enea-like: spójna bryła, dach, trybuny, narożnik i sześć perspektyw. Nie jest to deklaracja oficjalnego bliźniaka; jawne różnice polishu są w raporcie V1/V2 |
| V3 | Pełna ścieżka kibica w działającej aplikacji | 2D → sektor/rząd/fotel → 3D → grupa/koszyk → cena z serwera → blokada → reload → zwolnienie/wygaśnięcie. Osobna sesja wywołuje czytelny konflikt; podgląd i ID pozostają zgodne | Przyjęte 2026-11-24: jeden produkcyjny przebieg zachował `II-2-1-16` między 2D i WebGL2, dodał grupę dopiero po potwierdzeniu, wykonał quote/hold/reload/release; osobne świeże sesje potwierdzają konflikt i naturalne wygaśnięcie |
| V4 | Wygodne użycie na telefonie | Wybór dotykiem i klawiaturą, panel nie zasłania sceny, brak poziomego przewijania; prawidłowe loading/error/expiry i powrót fokusu. Sprawdzić ładowanie i responsywność przed dalszą optymalizacją | Zakres browser MVP przyjęty 2026-11-24: produkcyjna klawiatura/focus, emulacja touch 390×844, cele 44 px, tryb gestów, brak overflow, reduced motion i fallback pass. Fizyczny telefon, ręczny AT i hardware-GPU baseline pozostają bramkami pilota, nie są dowodzone przez emulację |
| V5 | Powtarzalne demo dla klubu | Stały link, odebrany scenariusz panoramy/wyboru/grupy/blokady i jawne dane demo; aktualny raport ograniczeń | Przyjęte 2026-11-24: `docs/DEMO_RUNBOOK.md` prowadzi 6–7 minut od panoramy przez 2D/3D, grupę, quote, hold, reload i release; zawiera cleanup, fallback 2D i jawne granice danych demo |

Ja integruję model, kamerę i pełny flow. Równoległe, ograniczone zadania Lun dotyczą audytu różnic, adapterów i testów; wyniki przechodzą root review i własne bramki. Nie oznacza to pracy agentów po zakończeniu tury.

Właściciel jawnie zdjął blokadę browser QA 2026-11-23. Cloud Chrome potwierdził czysty fallback 2D bez WebGL, a Chromium ze SwiftShader potwierdził WebGL2 na 1440×900 i emulacji touch 390×844. To smoke, nie pełny odbiór A1–A3 ani pomiar fizycznego telefonu; szczegóły i otwarte kryteria są w `docs/qa-evidence/a1-a3-webgl-2026-11-23/verification.json`.

Przyrost B3 dodaje porównywanie fizycznie sąsiednich foteli bez wracania do listy oraz jawne ponowne skierowanie perspektywy na murawę bez przesuwania oka. Sąsiedztwo pochodzi z tych samych ciągłych odcinków rzędów co reguły grup, nie omija zajętych miejsc i nie przekracza alejek. Wybór przechodzi wspólną ścieżką panelu, URL-u, sesji, planu i sceny; koszyk oraz hold pozostają bez zmian. Production build i publiczny deploy `1d97188` przeszły desktop WebGL2, emulację dotykową 390×844, fallback bez WebGL i `?renderer=local`; rzeczywista kontrolka została też sprawdzona z aktywnym holdem oraz live overlayem. Generacja nawigacji chroni finalny fotel i miniaturę przed spóźnionym zakończeniem poprzedniego lotu. Zapis, powtarzalny probe i zrzuty są w `docs/qa-evidence/b3-seat-navigation-2026-11-24/`.

Dokładność Enei dopracowywać na podstawie porównanych kadrów, a nie zgadywanych wymiarów. BLEND/GLB i zakup skanu nie są wymaganiami. Następny przyrost ma poprawiać odbiór stadionu i pełny scenariusz kibica; backend jest już podstawą tego scenariusza. Braki RLS innych tabel współdzielonej aplikacji wine wymagają osobnego przeglądu, nie są częścią wizualnego etapu Enei.

Historyczny dowód bazowego backendu: [raport 2026-11-20](qa-evidence/hold-engine/verification-2026-11-20.md). Bieżące wydanie opisano na początku dokumentu. Poniżej historia wcześniejszych przyrostów — dawne sformułowania o braku backendu nie opisują aktualnego stanu.

## Wdrożenie przyrostu

Kod 06cd758 wdrożony na [salesbeyond.vercel.app](https://salesbeyond.vercel.app), production READY, dpl_CqvJJhPkrjxEG5DN1KqGtLKa41A1. HTML, JS, CSS i krytyczne moduły mapy/3D zweryfikowane HTTP 200. Szczegóły i granice w [logu](../.ai/runs/2026-11-18-authored-enea-stadium.md). Brak push/scalenia na GitHub w tym przebiegu; Vercel otrzymał lokalny snapshot źródeł. To wdrożony przyrost, nie odebrane pełne MVP.


## Przyrost wyszukiwania i wielu miejsc 2026-11-19
Filtry i propozycje nie mutują koszyka. Wyszukiwanie zawęża się do wybranego bloku, a bez bloku obejmuje wskazaną trybunę lub cały stadion. Po obejrzeniu propozycja nadal jawnie pokazuje swój blok i rząd. ID koszyka odtwarzane wspólnie z aktywnym podglądem, także po progressive reveal. Kontrole: 65 testów, lint/typecheck/build; stan deploy i niewykonany odbiór przeglądarkowy w [logu](../.ai/runs/2026-11-18-fan-seat-search.md).

Aktualny kod wyszukiwania 2600d4f jest wdrożony production READY na salesbeyond.vercel.app (dpl_H1UvmwKNzTenP6r1R8c4RvKFLgZw). Potwierdzono nowy HTML/JS/CSS i moduły 2D/3D. Bez push/merge GitHub, bez deklaracji odbioru przeglądarkowego.


## Powrót do wyboru i link do fotela 2026-11-19
Koszyk i kontekst można wznowić po odświeżeniu; dane lokalne są walidowane i kanonizowane, z osobnymi kluczami wariantu pełnego/legacy. Zapis nie zawiera cen, obrazów ani danych osobowych. Niedostępny/uszkodzony storage pozostawia działający wybór. Podsumowanie kontroluje aktualny katalog demo i informuje o zmianie ceny/statusu przed kolejnym podsumowaniem. Link do fotela nie kopiuje koszyka; adres śledzi ostatni podgląd i usuwa parametr fotela po powrocie do panoramy. Kontrole: 72 testy, lint/typecheck/build. To lokalne wznowienie, nie serwerowy hold. Kolejny backend musi zapewnić wspólną atomową dostępność, token/wygaśnięcie, konflikty i checkout handoff. Stan publikacji i ograniczenia: [log](../.ai/runs/2026-11-19-fan-session.md).

Kod a8010c1 opublikowany production READY na salesbeyond.vercel.app (dpl_GeHLBkuf7oW4kmodnRSRGtWVqn7M). Potwierdzono nowy HTML/JS/CSS, moduły 3D/2D i serwowanie strony z linkiem fotela. Odtwarzanie i kopiowanie w działającej przeglądarce nadal wymagają odbioru; zapis lokalny nie zmienia otwartego etapu serwerowego hold/handoff.


## Większy etap — polityka i jakość interakcji
Reguły nowych izolowanych foteli uwzględniają luki numeracji, fizyczne alejki i pionowe przerwy. Ten sam evaluator filtruje rekomendacje i sprawdza całe dodanie. Poprzednie single i usuwanie są zachowane; preferencja jest opcjonalna, bez przypisywania jej klubowi. Zamknięty wybór daje zero wolnych wyników, zachowując podgląd katalogu. Topologia jest indeksowana raz, koszyki korzystają z tego samego katalogu.

R3F nie przepisuje macierzy foteli przy hover, a BVH wybiera kandydatów do dokładnego raycast Three. Pomiar CPU i testy są w docs/qa-evidence/seat-picking; brak odbioru WebGL. [Kontrakt następnej warstwy](SEAT_HOLD_CONTRACT.md) opisuje rzeczywiste atomowe holdy; to nie jest połączony backend. Integracja Supabase Free jest zainstalowana, lecz nie ma potwierdzonego zasobu połączonego z projektem. Log: ../.ai/runs/2026-11-19-sustained-fan-mvp.md.
