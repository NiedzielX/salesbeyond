# Odbiór doświadczenia kibica — 29.11.2026

Badana produkcja: https://salesbeyond.vercel.app, kod aplikacji f61fab0.
Przebieg nie zmienia aplikacji, infrastruktury ani produkcyjnych holdów.
Trzy ograniczone zadania Luny: audyt realnych braków, B1 browser i niezależny
review nowej propozycji B6. Root zweryfikował raporty i wykonał poprawny
końcowy odbiór obrazu widowni.

## Wydarzenia, ceny i prywatne koszyki

`event-history.json` i odtwarzalny `event-history.mjs`: dwa świeże konteksty,
1440×900 i390×844, fallback2D z zachowaniem prawidłowego canvas2D.

- A/101-1-1, cena bazowa65PLN, koszyk z miejscem1.
- Następny fotel101-1-2 zmienia URL przez replace, zachowuje koszyk.
- B otwiera panoramę i własny pusty koszyk, cena bazowa tego samego miejsca78PLN.
- Back odtwarza A/seat2 i koszyk z miejscem1; Forward odtwarza B/panoramę.
- B otrzymuje miejsce2 we własnym koszyku, typ normalny daje94PLN zgodnie
  z polityką B5a. Kolejny Back/Forward odtwarza różne koszyki obu wydarzeń.
- Dokładne eventId/seatId, liczba i treść koszyków są asercjami, a nie tylko
  opisem. Brak overflow oraz console/page errors w obu rozmiarach.

Root przejrzał skrypt i wyniki oraz obejrzał
[odtworzony koszyk A](event-a-restored-cart.png) i
[mobilny koszyk B](event-b-mobile-cart.png).

Ten test nie wykonuje quote/hold/release i nie zamyka B1 AC4. Nie dowodzi
wyścigu opóźnionych inventory, całej macierzy błędnych deep-linków ani
historycznego renderera. Wcześniejszy odbiór transakcji jest osobnym dowodem.

## Widownia i POV

`crowd.json`, odtwarzalny `crowd.mjs`, Chromium WebGL2/SwiftShader:

| Przypadek | Rozmiar | Miejsce | Wynik |
|---|---|---|---|
| Środkowy rząd |1440×900|II-2-12-16|puste → pełne → puste pass|
| Górny narożnik |1440×900|C1-54-125|puste → pełne → puste pass|
| Telefon |390×844|II-2-12-16|puste → pełne → puste pass|

W każdym przypadku zachowano dokładny seat URL i ten sam canvas, bez błędów
console/page i bez overflow. Oczekiwano na zakończenie lotu, sprawdzono
kanoniczny ID i wykonano zrzut elementu viewport. Root obejrzał wszystkie
sześć obrazów. W narożniku widoczne są sylwetki przed obserwatorem i ich
wpływ na dolną część kadru, zgodnie z demonstracyjnym charakterem symulacji.

[Narożnik pusty](corner-empty.png) · [narożnik z kibicami](corner-filled.png)
· [telefon pusty](mobile-empty.png) · [telefon z kibicami](mobile-filled.png).

Odrzucono pierwsze agentowe obrazy pokazujące nagłówek zamiast sceny i próbę
nieistniejącego ID III-3-54-20. Nie są dowodami sukcesu. Root ponowił test
na ID sprawdzonych w katalogu i z ograniczonym timeout screenshotów.

To wizualny smoke trzech rzeczywistych perspektyw, nie pełna kombinatoryczna
macierz wszystkich miejsc, pomiar FPS/GPU ani test fizycznego telefonu.
Nie wywodzimy stabilności wszystkich macierzy kamery wyłącznie z DOM canvas.

## Bramki i następny zakres

Lint/typecheck/build pass;265 źródeł +1 compiled API pass, build10.55s.
Oba utrwalone skrypty przeszły node --check. Brak nowych zależności i zmian
kodu runtime; nie wykonywano kolejnego deployu. Pozostaje znany warning
dużych chunków, bez deklaracji poprawy wydajności.

[B6 — porównanie miejsc](../../../.ai/specs/2026-11-29-seat-comparison.md)
jest wyłącznie draftem po niezależnym review. Obejmuje do3 kart/perspektyw,
bounded miniatury i źródło ceny bazowej. Czeka na decyzję właściciela;
implementacja nie została rozpoczęta.


## Aktywny hold i izolacja wydarzeń — uzupełnienie29.11

Production desktop1440×900: quote200/create201, aktywny hold A blokuje
wybór B, Back/Forward oraz wpisany pełny adresB. UI zachowuje wydarzenieA;
po zwolnieniu wybórB jest możliwy. Osobny kontekstB: quote200/create201,
serwer potwierdza eventB i dwa miejscaB, release przez UI. W obu sesjach
cleanup sprawdzony przez browser API: brak aktywnego holda. Zero błędów.
Dowody: event-hold-lock.json, event-b-hold.json oraz skrypty i dwa zrzuty.
Root obejrzał obrazy; wykryta przy okazji rozbieżność cenyB jest naprawiona
lokalnie w4be9807, z odrębną regresją event-ticket-prices-2026-11-29.
Nie traktować starego koszyka94PLN na zrzucie jako poprawnej ceny.
Dowody nie zamykają całej macierzyB1 ani testów fizycznego telefonu.
