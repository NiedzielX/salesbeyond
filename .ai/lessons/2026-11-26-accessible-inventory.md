# Miejsce dostępne jest typem inventory, nie wariantem koloru

Zatoka dla wózka nie jest krzesłem. Zachowuje stabilne ID i pozycję, ale ma
osobny marker 2D/3D. Miejsce opiekuna pozostaje fotelem i wskazuje tę samą parę.

Reguła relacji należy do wydarzenia. Przy `requires_pair` opiekun nie może być
wybrany bez zatoki, ale zatoka może pozostać samodzielna. Quote i hold muszą
sprawdzać relację w tej samej transakcji co dostępność.

Polityka wyboru i pricebook pochodzą z inventory backendu dopiero po pełnej
walidacji odpowiedzi. Brak pól legacy, błąd transportu lub spóźniona odpowiedź
innego eventu pozostawiają jawny, statyczny fallback demo.
