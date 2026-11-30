---
date: 2026-11-30
area: accessibility-print
status: active
source: C4c independent review and Chromium red/green
---

## Kontekst
Modal biletu otwiera się z focusem na nagłówku tabindex=-1. Lista przycisków
w pułapce focusa nie zawiera tego nagłówka; inert tła nie zastępuje zawijania.

## Przyczyna
Warunek obsługi Shift+Tab sprawdzał tylko pierwszy/ostatni przycisk oraz focus
poza dialogiem. Nagłówek wewnątrz dialogu nie spełniał żadnego z tych warunków.
Browser test odtworzył brak przejścia na ostatni przycisk bezpośrednio po otwarciu.

## Reguła
Zawijaj focus także wtedy, gdy bieżący element nie należy do listy tabowalnych
kontrolek. Sprawdzaj Shift+Tab od razu po początkowym ustawieniu focusa, zwykły
Tab na końcu oraz przywrócenie focusa po Escape. Reguły ukrywające aplikację
podczas druku ograniczaj do obecnego portalu dokumentu; sprawdzaj zwykły Ctrl+P
bez portalu oraz maksymalną liczbę pozycji dokumentu.

## Jak sprawdzić
Lokalny browser script docs/qa-evidence/demo-ticket-2026-11-30/verify.mjs:
Shift+Tab red przed poprawką, green po uwzględnieniu unlistedFocus; ordinary
print zachowuje #root, druk biletu go ukrywa. PDF sprawdź narzędziami pdfinfo
oraz pdftotext; sam zrzut print media nie dowodzi liczby stron.
