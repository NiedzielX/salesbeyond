---
date: 2026-11-21
area: crowd-camera
status: active
source: test buforów i rzeczywisty kontroler R3F w StrictMode
---

## Kontekst
Symulowana widownia ma ukryć postać obserwatora, zachować punkt startowy podczas przelotu i pokazywać ten sam wariant w miniaturze co w scenie. Zmiany wielu masek mogą być zatwierdzone przed jedną klatką GPU.

## Przyczyna
Czyszczenie BufferAttribute.updateRanges przy każdym setHidden usuwało wcześniejsze niewysłane przywrócenia, mimo prawidłowych danych CPU. Dotychczasowe robienie miniatury przed onReady mogło z kolei utrwalić maskę lotu zamiast sceny po dotarciu.

## Reguła
Nie czyść oczekujących zakresów przy każdej mutacji. Zachowuj je do transferu; Three WebGLAttributes sam je scala i czyści po wysłaniu. Rozdziel stałe macierze od zmian maski.

Przechowuj logiczną historię obserwatora także przy wyłączonej geometrii. Podczas dowolnego lotu zachowuj ukryte punkty startowe i cele; po dotarciu pozostaw tylko bieżącego obserwatora, a w panoramie przywróć wszystkich. Miniaturę odczytuj po commit rodzica flying=false i zastosowaniu macierzy. Zmiana trybu widowni nie jest nową nawigacją kamery.

## Jak sprawdzić
Regresja trzech setHidden przed transferem musi zachować zakresy wszystkich zmienionych instancji. Test kontrolera R3F z StrictMode sprawdza przełączanie w trakcie lotu, docelową maskę w miniaturze i57perspektyw. CPU nie dowodzi wyglądu/płynności GPU.

Browser proof29.11: najpierw zweryfikuj ID w katalogu i dokładny seat w URL
po kanonizacji — nieistniejący ID może po prostu pokazać panoramę z canvasem.
Czekaj na onReady (aktywne recenter), a obraz zapisuj z elementu viewport,
nie z górnej części strony. Nazwa screenshotu nie jest dowodem jego zawartości.
Trzy prawidłowe sceny pustej/pełnej widowni i skrypt są w
docs/qa-evidence/fan-mvp-2026-11-29; fizyczny GPU nadal wymaga osobnego pomiaru.

B6: przekaż event, seat, generację i klucz prezentacji od żądania do wyniku.
Odczyt wykonuj po commit efektów layout kamery, sceny i odbiorcy. Przy
szybkim przejściu A→B→A zgodne ID nie gwarantuje zgodnej generacji. Jawne
zapisanie poprawnego kadru A może dokończyć kodowanie po przejściu do B,
ale wynik należy do tej samej instancji karty. Usunięcie i ponowne dodanie
A tworzy inną kartę. Testy są w `src/domain/seatComparison.test.ts`,
`src/integrations/stadiumCamera.test.ts` i `src/integrations/localVenue.test.ts`.
