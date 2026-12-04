# Pierwszy etap przeglądu Frontoffice

Obejmuje pełny katalog stadionu, powiązanie planu 2D i sceny 3D, miejsca dostępne, prezentację widoku z miejsca i koszyk z automatyczną blokadą. Punktem odniesienia jest sprawdzony snapshot aa028c2. Lokalne scenariusze bazodanowe można wykonać za pomocą `python scripts/test-holds-postgres.py` w obsługiwanym środowisku testowym.

Drugi etap odpowiada źródłom wydania 1869204. Dodaje potwierdzenie demo, pobieranie biletu i bibliotekę, obsługuje zakup jednego miejsca, poprawia reklamę i umieszcza przycisk koszyka przy cenie. Uwzględnia też działający demonstrator lokalnych szkiców i jego podgląd. Opis zakupu znajduje się w [DEMO_PURCHASE.md](DEMO_PURCHASE.md).
