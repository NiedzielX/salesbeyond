# SalesBeyond Frontoffice

SalesBeyond to demonstrator zakupu biletów dla kibiców. Model stadionu inspirowany Enea Stadionem pozwala przeglądać sektory w 2D i 3D, obejrzeć perspektywę z fotela i porównać miejsca. Koszyk czasowo blokuje wybrane miejsca, gdy aplikacja ma skonfigurowaną usługę rezerwacji.

## Uruchomienie lokalne

Użyj Node.js 24 i uruchom `npm ci`, następnie `npm run dev`. Ustawienia usług są opisane w `.env.example`. Po uruchomieniu bez usługi rezerwacji nadal można oglądać stadion i miejsca.

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

Frontend korzysta z React, Vite i Three.js. Funkcje Vercel obsługują koszyk, dostępność miejsc i checkout. `database/` zawiera wersjonowane skrypty dla PostgreSQL. Publikacja kodu i zastosowanie migracji są oddzielnymi operacjami.

## Ścieżka zakupu demo

Dodaj dostępne miejsce do koszyka i wybierz potwierdzenie demo. Symulacja generuje bilet do pobrania i zachowuje go w bibliotece tej przeglądarki. Płatność testowa wymaga odrębnej konfiguracji serwera. Dokument demo nie uprawnia do wejścia.

Panel demonstracyjny pozwala zapisać ustawienia meczu, obejrzeć je w widoku stadionu oraz przenieść lokalny szkic przez JSON. Ustawienia szkicu nie zmieniają publicznej oferty ani dostępności.
