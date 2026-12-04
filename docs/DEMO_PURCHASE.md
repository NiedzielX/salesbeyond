# Zakup demonstracyjny

1. Kibic wybiera dostępne miejsca. Serwer zakłada czasową blokadę po dodaniu do koszyka.
2. „Potwierdź zakup demo” zapisuje lokalnie ceny, taryfy i numery miejsc z potwierdzonego koszyka.
3. Bilet można obejrzeć, pobrać jako SVG lub wydrukować. Dokument ma oznaczenie DEMO.
4. Po potwierdzeniu aplikacja zwalnia blokadę. Jeśli zwolnienia nie uda się potwierdzić, bilet pozostaje dostępny i można ponowić zwolnienie.
5. Biblioteka pokazuje bilety ze wszystkich wydarzeń demo, maksymalnie 20 potwierdzeń na mecz w tej przeglądarce. Każdy wpis ma nazwę wydarzenia. Otwarcie biletu nie zmienia oglądanego meczu. Biblioteka odczytuje także starszy zapis pojedynczego biletu.

Potwierdzenia demo mają tryb `simulation`. Płatności, rzeczywiste zamówienia i wystawianie zweryfikowanych biletów mają odrębne kontrakty serwerowe.
