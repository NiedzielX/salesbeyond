# B6 — produkcja29.11

- URL: https://salesbeyond.vercel.app
- Deployment: dpl_5rz6rSQTxAoXHKBhnHUK9apwsHnE, production READY.
- Źródła:553077be126c1c5eb65151155b37a5c7c2cf3df9,116plików allowlist,
  manifest rozmiarów/SHA1 dołączony. Alias potwierdzony przez Vercel.
- Rzeczywisty browser bez atrapAPI:1440×900 PL WebGL2 SwiftShader,
  dwa dokładneID, dwie różne miniatury, keyboard/Escape/fokus i zachowany koszyk.
-390×844 EN fallback2D: dwaID, placeholdery, tap, brak overflow;
  eventB101-1-1 live7800 minor i koszyk78PLN (wcześniej94).
- Brak błędów aplikacji i żądań quote/create/release. Nie tworzono holdów.
- Root obejrzał oba zrzuty. SoftwareRAF ograniczony tylko w harnessie;
  brak twierdzenia o wydajności sprzętowegoGPU i fizycznego telefonu.
- Runtime error/fatal scan nowego deploymentu: brak wpisów w sprawdzonym oknie15m.

Skrypt verify.mjs wymaga lokalnego modułu Playwright i Chromium wskazanych
w nagłówku. Czyta realną usługę i zmienia tylko lokalny koszyk/prywatny stan
przeglądarki. Nie wykonuje rezerwacji ani płatności.
