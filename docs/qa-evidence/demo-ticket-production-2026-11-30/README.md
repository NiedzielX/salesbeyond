# C4c — publikacja i regresja produkcji 2026-11-30

- URL: https://salesbeyond.vercel.app
- Target: production, framework Vite, status READY.
- Source: d2f9292fd0cdf398b4e7b8f5d0ed782ace9c7369.
- Deployment: dpl_4xy5enoEw3Tg1KhjnPHo5QP5PXGc.
- Unique URL: https://salesbeyond-4o6gdrf2c-n-b334.vercel.app.
- Build: 36.45 s (buildingAt1796051658570 → ready1796051695020).
- Alias wskazuje ten deployment; poprzedni C4b to dpl_D3Eg2KomMPofbFJTeDaSwid4raMj.

Właściciel odpowiedział „lecimy” na konkretne pytanie o publikację C4c d2f9292.
Źródła spakowane skryptem prepare-vercel-source.py:137 committed publicznych
plików,708559B, manifest utrwalony. Brak .env i plików prywatnych w paczce.
Bez zmian DB/migracji/sekretów/konta/operatora; checkout nadal wyłączony.

## Rzeczywiste testy produkcji (bez atrap API)

Desktop1440PL/enea-demo i mobile390×844EN/enea-demo-alt:
quote → hold → reload/recovery → release, suma pary13000/15600gr.
Własne sesje posprzątane, current nie ma aktywnego holda. Bez overflow/pageerrors.
GET checkout status:200 configured=false mode=unavailable; webhookPOST:503.
Brak przycisku biletu bez paid order, brak panelu checkoutu w świeżych sesjach.

WebGL2: II-2-12-16 POV, gotowa miniatura/recenter i porównanie tego samego
miejsca. Root obejrzał wszystkie cztery PNG. SwiftShader/RAF throttling to
środowisko testowe, nie pomiar wydajności fizycznego GPU.
Skrypty są odtwarzalne w środowisku z Playwright/Chromium. Testy holdów wykonują
rzeczywiste, czasowe rezerwacje i sprzątają wyłącznie własne sesje.

## Obserwowalność i granice

Vercel runtime error/fatal dla tego deploymentu:0 wpisów w oknie15min przed
oraz po teście. Drains skonfigurowane dla projektu:0; niczego nie instalowano.

To regresja produkcji, nie prawdziwe wydanie biletu z płatności Stripe.
C4c podgląd/pobranie/druk zostały odebrane lokalnie przy jawnych fixture:
[osobne dowody](../demo-ticket-2026-11-30/README.md). Na produkcji przycisk pojawi
się dopiero po autorytatywnym paid order. Stripe sandbox E2E nadal odłożony
przez właściciela; nie dodano sposobu symulowania paid w produkcji.
