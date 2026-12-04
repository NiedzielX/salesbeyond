# Historia zamówień kupującego (C4d)

`GET /api/orders?op=list&eventId=ID[&cursor=CURSOR]` zwraca
`{ok:true, orders:BuyerOrderSummary[], nextCursor:string|null}`. Strona zawiera
najwyżej pięć ostatnich zamówień w kolejności `first_attempt_at DESC, id DESC`.
`createdAt` ma zawsze sześć cyfr mikrosekund w UTC. Jeśli istnieje następna
strona, przekaż otrzymany `nextCursor` w kolejnym żądaniu z tym samym wydarzeniem.

`GET /api/orders?op=get&eventId=ID&orderId=UUID` zwraca
`{ok:true, order:BuyerTicketOrder}`. Oba typy odpowiedzi znajdują się
w [src/domain/buyerOrders.ts](../src/domain/buyerOrders.ts). Szczegóły zawierają
utrwalony status, kwotę i pozycje zamówienia. Aktualny link i termin płatności
pochodzą z [API checkoutu](CHECKOUT_API_CONTRACT.md).

Obie operacje używają ciasteczka `__Host-salesbeyond_fan` i ograniczają wynik do
własnej sesji i wskazanego wydarzenia. Brak lub błędna wartość ciasteczka daje
pustą listę albo `404 not_found` dla szczegółów. Nieistniejące i cudze zamówienia
dają tę samą odpowiedź `404`. Nieznane wydarzenie, błędny kursor lub zduplikowany
parametr dają `400 invalid_request`. Błędy mają format `{ok:false,error:{code}}`.
Odpowiedzi zawierają `Cache-Control: no-store`.

Funkcja korzysta z istniejących zmiennych `APP_ORIGIN`, `SUPABASE_URL`
i `SUPABASE_SERVICE_ROLE_KEY`. Odczyty działają po wyłączeniu checkoutu.
Migracja SQL dodaje dwa RPC tylko dla `service_role`. Historia odczytuje
migawki bez uzgadniania płatności, zmian rezerwacji i naliczania limitów mutacji.
