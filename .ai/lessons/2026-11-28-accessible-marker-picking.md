---
date: 2026-11-28
area: accessible-webgl-picking
status: active
source: actual production tap before/after regression
---

## Kontekst i przyczyna

Symbol ♿ miał pointerEvents:none i przesunięcie ekranowe względem małej
zatoki0.9m. Raycast pod środkiem ikony działał na desktopie, ale nie wybierał
nic na mobile. Szerokość decka3.2m nie jest szerokością hit mesha zatoki.

## Reguła

Przypisz interaktywny symbol dostępnego miejsca bezpośrednio do jego ID i
istniejącej akcji wyboru. Używaj prawdziwego button z lokalizowaną nazwą,
obsługą klawiatury i czytelnym targetem. Nie polegaj na przypadkowym trafieniu
w geometrię za przesuniętym pinem. Zachowuj bieżący inventory i osobną logikę
zakupu; podgląd zajętej zatoki nadal jest dozwolony.

## Jak sprawdzić

scripts/test-platform-marker-picking.mjs: oba symbole, klik/tap, Enter/Space,
PL/EN, dokładne ID, brak pinów w POV, desktop/mobile i brak błędów.
