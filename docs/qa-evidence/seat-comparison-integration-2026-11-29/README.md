# Root: zintegrowane B6 i ceny — 2026-11-29

KodB6:775edc6 (odpowiednik61f8761); poprawka cenyB:4be9807.
Lint/typecheck/build pass,273 testy źródłowe +1 test kompilowanego API.
Niezależny agent comparison_spec_review: brak potwierdzonych blockerów.
Root przejrzał capture identity, reducer, hook i dialog oraz obejrzał cztery
obrazy agenta (desktopPL/EN, mobileWebGL/fallback).

Własny Chromium390×844 na zintegrowanym preview4190:
- WebGL2 SwiftShader: zatoka i fotel, dwie różne miniatury, brak overflow/błędów;
- fallbackEN: placeholder, czasowe unieważnienie dostępności bez requestu,
  błąd odświeżenia bez utraty daty oraz wyczyszczenie po zmianie eventu;
- regresja cenyB ponownie pass1440/390, standard/reduced/child, dokładne grosze.
Oba załączone obrazy root obejrzał. WebGL software używa ograniczeniaRAF
wyłącznie w harnessie: nie jest dowodem płynności na fizycznymGPU/telefonie.
Skrypt bazowy: ../seat-comparison-2026-11-29/verify.mjs z B6_PREVIEW4190,
B6_RUN=mobileFallback lub mobileWebgl. Brak nowych zależności/migracji.
Publikacja pozostaje osobną decyzją zgodnie z zatwierdzoną specyfikacjąB6.
