---
date: 2026-11-30
area: fan-ux-accessibility
status: active
source: bezpośrednia korekta właściciela30.11
---

## Kontekst
Właściciel odrzucił dodatkowy ekran quote/confirm/hold po dodaniu do koszyka
oraz platformy dostępne wysunięte z trybuny ku murawie.

## Przyczyna
Techniczny cykl blokady serwera przeniesiono wprost do UX kibica. Platformę
zaprojektowano od współrzędnych pierwszego rzędu zamiast od realnego dojścia
trybun i miejsca kibica w widowni.

## Reguła
Traktuj koszyk jako jedyny interfejs czasowej rezerwacji. Automatycznie synchronizuj
jego zawartość, pokazuj krótki status i czas, pozostaw dodawanie/usuwanie/typy;
nie wymagaj od kibica osobnego potwierdzania technicznej blokady. Wymianę zestawu
miejsc wykonuj atomowo, bez release→create i ryzyka utraty dotychczasowych miejsc.
Projektuj miejsca dostępne od udokumentowanych stref trybun, dojść i sąsiedniego
fotela opiekuna. Sprawdź overview i POV z tłumem; symbol ♿ na wysuniętej kładce
nie dowodzi realistycznej dostępnej przestrzeni. Zachowaj jawny charakter demo.

## Jak sprawdzić
AC spec2026-11-30-cart-and-accessible-terraces-ux: add=serverhold w tle, modyfikacja
koszyka bez dodatkowego kroku, konflikt/expiry/recovery; podesty przy bocznym
dojściu trybun I/III, bez odłączonych elementów wokół murawy.
