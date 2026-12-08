# Jak generować wpis z przepisem

Instrukcja dla osób i automatyzacji (n8n, skrypty, modele AI), które dodają przepisy przez zewnętrzne API. Przepis zapisany według poniższych zasad dostaje w aplikacji sportowca trzy funkcje:

1. **Lista zakupów** – karta „Składniki” z przyciskiem „Dodaj wszystkie do listy zakupów” i „+” przy każdym składniku.
2. **„Ugotowane? Zapisz w jadłospisie”** – dodanie dania do dzienniczka kalorii z gotowymi kaloriami i makro.
3. **Gotowe danie w dzienniczku kalorii** – przepis z kaloriami automatycznie pojawia się w `Kalorie → Dodaj jedzenie → Gotowe dania` (można go wyszukać po nazwie), z przyciskiem „Przejdź do przepisu”.

Obie funkcje działają tylko wtedy, gdy wpis ma poprawny blok `recipe` oraz odpowiednią kategorię i status. Poniżej jest dokładnie to, co trzeba wysłać.

---

## 1. Endpoint

```
POST /api/external/posts
```

`GET` na ten sam adres zwraca krótki opis pól.

### Autoryzacja

Kod autoryzacyjny to zmienna `EXTERNAL_POSTS_API_KEY` (albo `EXTERNAL_API_KEY`). Można go przekazać na jeden z sposobów:

- nagłówek `x-api-key: <kod>`,
- nagłówek `Authorization: Bearer <kod>`,
- pole `code` w ciele JSON,
- parametr `?code=<kod>`.

### Autor

Wymagane pole `userId` (lub `authorId`) – id użytkownika, e-mail albo `guestDeviceId` konta, w imieniu którego publikujemy. Jego imię trafia do pola autora wpisu.

---

## 2. Co musi mieć wpis, żeby obie funkcje działały

| Wymaganie | Wartość | Co się stanie, jeśli go zabraknie |
|---|---|---|
| `category` | dokładnie `Przepisy` (aplikacja rozpoznaje każdą kategorię zawierającą „przepis”, wielkość liter bez znaczenia) | Bez kategorii i bez kalorii wpis nie jest traktowany jak przepis: nie ma karty „Składniki” ani przycisku jadłospisu. |
| `status` | `published` (wartość domyślna) | Szkic (`draft`) nie jest widoczny dla sportowców, a zapis do dzienniczka zwraca 404 („Recipe not found”). |
| `recipe.ingredients` | min. 1 poprawny składnik | Brak karty „Składniki” i przycisków listy zakupów. |
| `recipe.calories` | liczba > 0 (kcal **na 1 porcję**) | Jadłospis działa dalej, ale sportowiec musi sam wpisać kalorie i makro. Nie dostaje gotowych wartości. **Bez kalorii nie powstaje też gotowe danie w dzienniczku** (sekcja 8). |
| `title`, `content` | niepuste teksty | Błąd 400. |

> **Zawsze wysyłaj kategorię `Przepisy`, status `published`, kalorie i składniki.** Pominięcie któregoś elementu nie daje błędu, tylko po cichu wyłącza część funkcji.

---

## 3. Struktura żądania

```jsonc
{
  "userId": "ID_AUTORA",
  "type": "article",
  "title": "Owsianka proteinowa z bananem",
  "category": "Przepisy",
  "status": "published",
  "coverImageUrl": "https://…/owsianka.jpg",   // opcjonalnie
  "imageHint": "owsianka z bananem",           // opcjonalnie
  "content": "<p>…</p><h2>Przygotowanie</h2><ol><li>…</li></ol>",
  "recipe": {
    "dishName": "Owsianka proteinowa",          // opcjonalnie, domyślnie tytuł wpisu
    "servings": 2,
    "prepMinutes": 10,
    "mealType": "Breakfast",                    // Breakfast | Lunch | Dinner | Snack
    "calories": 420,                            // NA 1 PORCJĘ
    "protein": 32,                              // g, na 1 porcję
    "carbs": 48,                                // g, na 1 porcję
    "fat": 9,                                   // g, na 1 porcję
    "ingredients": [                            // ilości na CAŁY przepis (wszystkie porcje)
      { "name": "płatki owsiane", "amount": 100, "unit": "g" },
      { "name": "mleko 2%", "amount": 300, "unit": "ml" },
      { "name": "odżywka białkowa waniliowa", "amount": 2, "unit": "łyżki" },
      { "name": "banan", "amount": 2, "unit": "szt." },
      { "name": "cynamon" }
    ]
  }
}
```

`recipe` i `ingredients` można też podać na najwyższym poziomie ciała (`ingredients` obok `title`), ale zalecany jest układ jak wyżej.

### Najważniejsza zasada: dwie różne skale

- **Kalorie i makro (`calories`, `protein`, `carbs`, `fat`) są na 1 porcję.** Sportowiec przy zapisie w jadłospisie wybiera liczbę porcji, a aplikacja mnoży przez nią wartości.
- **Ilości składników (`amount`) są na cały przepis**, czyli na `servings` porcji. Lista zakupów nie przelicza ich na porcje, tylko dodaje dokładnie to, co jest zapisane.

Przykład: przepis na 2 porcje, razem 840 kcal. Wpisujemy `servings: 2`, `calories: 420`, a składniki w ilościach na dwie porcje.

---

## 4. Pola `recipe`

| Pole | Typ | Wymagane | Limit / zasady |
|---|---|---|---|
| `calories` | liczba | tak (dla jadłospisu) | > 0 i ≤ 3000. Alias: `kcal`. Zaokrąglane do całości. |
| `protein` | liczba (g) | nie | 0–300, domyślnie 0. Zaokrąglane do 0,1. |
| `carbs` | liczba (g) | nie | 0–500, domyślnie 0. |
| `fat` | liczba (g) | nie | 0–300, domyślnie 0. |
| `servings` | liczba całkowita | nie | 1–50, domyślnie 1. Tylko informacyjnie (np. „przepis na 2”). |
| `prepMinutes` | liczba | nie | 0–1440. |
| `mealType` | tekst | nie | `Breakfast`, `Lunch`, `Dinner`, `Snack`. Ustawia podpowiedź posiłku przy zapisie do jadłospisu. |
| `dishName` | tekst | nie | do 120 znaków. Nazwa pozycji w dzienniczku. Bez niej używany jest tytuł wpisu. |
| `ingredients` | lista | tak (dla listy zakupów) | maks. 60 pozycji. |

> **Uwaga: błędne makro są odrzucane po cichu.** Jeśli którakolwiek wartość kaloryczna jest poza zakresem (np. `calories: 5000`, `protein: -3`, tekst zamiast liczby), makro w całości przepada. Gdy są poprawne składniki, wpis zapisze się z kaloriami = 0, czyli bez gotowych wartości w jadłospisie. API nie zwraca w takim przypadku błędu, więc **zawsze sprawdź `post.recipe` w odpowiedzi** (sekcja 7).

---

## 5. Składniki – dozwolone formaty

Każdy element listy `ingredients` może mieć jedną z trzech postaci.

**a) Obiekt (zalecany, najpewniejszy)**

```json
{ "name": "pierś z kurczaka", "amount": 300, "unit": "g" }
```

- `name` – wymagane, do 120 znaków.
- `amount` – opcjonalne, liczba > 0 i ≤ 100 000 (dopuszczalny alias `quantity`).
- `unit` – opcjonalne, do 20 znaków. Jest zapisywany tylko razem z `amount`.

**b) Składnik bez ilości** („do smaku”, „szczypta”)

```json
{ "name": "sól" }
```

**c) Tekst** – aplikacja sama wyodrębni ilość i jednostkę:

```json
"300 g pierś z kurczaka"
"1,5 łyżki oliwy z oliwek"
"2 jajka"
"sól"
```

Całą listę można też przesłać jako **jeden tekst z jednym składnikiem w linii**, a wypunktowania `-`, `*`, `•` na początku linii są ignorowane.

Rozpoznawane jednostki w zapisie tekstowym: `kg`, `dag`, `g`, `ml`, `l`, `szt.`, `sztuki`, `łyżka/łyżki`, `łyżeczka/łyżeczki`, `szklanka/szklanki`, `ząbek/ząbki`, `plasterek/plasterki`, `puszka/puszki`, `opakowanie`, `garść`, `szczypta`. Inne słowo po liczbie zostaje częścią nazwy (np. `"2 średnie jabłka"` → ilość 2, nazwa „średnie jabłka”).

### Jak pisać składniki, żeby lista zakupów działała dobrze

Aplikacja łączy pozycje na liście według **nazwy i jednostki** (wielkość liter bez znaczenia). Ten sam składnik z tą samą jednostką w różnych przepisach zsumuje się w jedną linię, np. `200 g mąka` + `150 g mąka` = `350 g mąka`.

- Używaj **stałych, prostych nazw w mianowniku**: `mleko 2%`, `jajka`, `pierś z kurczaka`. Unikaj odmian (`mleka`, `jajek`) i opisów w nazwie (`świeżo zmielony pieprz`).
- Trzymaj się **jednej jednostki dla danego produktu**: zawsze `g` dla mąki, zawsze `ml` dla mleka. `200 g mąki` i `1 szklanka mąki` nie połączą się, tylko staną jako dwie pozycje.
- Jednostki zapisuj w formie skróconej tam, gdzie to możliwe (`g`, `kg`, `ml`, `l`, `szt.`).
- Składnik powtórzony w jednym przepisie (np. olej do smażenia i do sosu) wyślij jako jedną pozycję z sumą ilości albo z tą samą jednostką, bo duplikaty w obrębie wpisu są łączone.
- Składniki bez ilości (`sól`, `pieprz`) trafiają na listę jako zwykłe pozycje, a drugie dodanie tej samej pozycji nic nie zmienia.
- Dodawaj składniki w **kolejności użycia**. Taka kolejność jest pokazywana w aplikacji.

---

## 6. Pole `content` (treść artykułu)

`content` to **HTML** (zwykły tekst też zadziała, ale bez formatowania). Aplikacja stylizuje typowe elementy: `h2`, `h3`, `p`, `ul`, `ol`, `li`, `strong`, `em`, `blockquote`, `img`.

Zalecany układ:

1. Krótki wstęp (`<p>`): dla kogo jest danie, kiedy je jeść, wskazówki dla sportowca.
2. `<h2>Przygotowanie</h2>` i numerowane kroki (`<ol>`).
3. Opcjonalnie `<h2>Wskazówki</h2>`: warianty, przechowywanie.

**Nie powielaj listy składników w `content`.** Aplikacja pokazuje je w osobnej karcie „Składniki” zaraz pod kaloriami, z przyciskami listy zakupów. Jeśli mimo to dodasz listę składników do treści, musi być zgodna z `recipe.ingredients`, bo to **tylko `recipe.ingredients` zasila listę zakupów**. Zmiana samego HTML nie zmieni listy.

Nie dodawaj do treści kalorii i makro, bo pokazuje je karta „Na 1 porcję”.

---

## 7. Przykład wywołania i sprawdzenie odpowiedzi

```bash
curl -X POST "https://TWOJA-DOMENA/api/external/posts" \
  -H "Content-Type: application/json" \
  -H "x-api-key: $EXTERNAL_POSTS_API_KEY" \
  -d '{
    "userId": "ID_AUTORA",
    "title": "Owsianka proteinowa z bananem",
    "category": "Przepisy",
    "status": "published",
    "content": "<p>Szybkie śniadanie…</p><h2>Przygotowanie</h2><ol><li>Ugotuj płatki w mleku.</li><li>Dodaj odżywkę i banana.</li></ol>",
    "recipe": {
      "servings": 2,
      "prepMinutes": 10,
      "mealType": "Breakfast",
      "calories": 420, "protein": 32, "carbs": 48, "fat": 9,
      "ingredients": [
        { "name": "płatki owsiane", "amount": 100, "unit": "g" },
        { "name": "mleko 2%", "amount": 300, "unit": "ml" },
        { "name": "banan", "amount": 2, "unit": "szt." },
        { "name": "cynamon" }
      ]
    }
  }'
```

Odpowiedź `201`:

```json
{ "success": true, "type": "article", "post": { "id": "…", "category": "Przepisy", "status": "published", "recipe": { … } }, "mealId": "…" }
```

`mealId` to id gotowego dania utworzonego w dzienniczku kalorii. Jest `null`, gdy przepis nie ma kalorii albo jest szkicem.

**Lista kontrolna odpowiedzi** (automatyzacja powinna to zweryfikować, bo API nie zgłasza odrzuconych pól):

- [ ] `post.category` = `Przepisy`
- [ ] `post.status` = `published`
- [ ] `post.recipe.calories` > 0 (inaczej brak gotowych wartości w jadłospisie)
- [ ] `post.recipe.ingredients` ma tyle pozycji, ile wysłano (inaczej część została odrzucona)
- [ ] `mealId` nie jest `null` (inaczej przepis nie trafił do „Gotowych dań” w dzienniczku)

### Kody błędów

| Kod | Przyczyna |
|---|---|
| 400 | brak `userId`, `title` lub `content` |
| 401 | zły lub brakujący kod autoryzacyjny |
| 404 | nie znaleziono użytkownika o podanym `userId` |
| 500 | błąd serwera |

---

## 8. Jak to działa w aplikacji (po stronie sportowca)

**Lista zakupów (karta „Składniki”)**

- Widoczna na stronie wpisu, jeśli kategoria to „Przepisy” i `recipe.ingredients` nie jest puste.
- „+” przy składniku dodaje tę jedną pozycję, a „Dodaj wszystkie do listy zakupów” dodaje wszystkie, których jeszcze nie ma na liście.
- Pozycje już na liście są oznaczone ✓. Lista jest dostępna w `Menu → Lista zakupów`.

**„Ugotowane? Zapisz w jadłospisie”**

- Widoczne dla każdego wpisu z kategorii „Przepisy” lub z kaloriami > 0.
- Sportowiec wybiera dzień, posiłek (podpowiadany z `mealType`) i liczbę porcji (0,25–10).
- Do dzienniczka trafia: nazwa (`dishName` albo tytuł), kalorie i makro **pomnożone przez liczbę porcji**.
- Gdy `calories` = 0 lub brak, sportowiec wpisuje własny szacunek na porcję.

**Gotowe danie w dzienniczku kalorii (`Kalorie → Dodaj jedzenie`)**

- Opublikowany przepis z `recipe.calories` > 0 automatycznie staje się publicznym gotowym daniem (nazwa: `dishName` albo tytuł, makro na 1 porcję, posiłek z `mealType`). Widzą je wszyscy sportowcy w „Gotowych daniach” (z etykietą „Przepis”), a przepisy są na początku listy, przed katalogiem.
- Przy daniu jest przycisk **„Przejdź do przepisu”**: ikona książki obok „+” na liście i pełny przycisk nad „Dodaj” w widoku dania. Prowadzi do wpisu w Strefie wiedzy.
- Danie jest powiązane z wpisem: zmiana makro, nazwy lub `mealType` w wpisie aktualizuje danie, a szkic, usunięcie wpisu albo brak kalorii usuwa je z dzienniczka. Wpisy w dzienniczku, które sportowcy już zapisali, zostają.
- Przepisy dodane przed wprowadzeniem tej funkcji uzupełnisz poleceniem `npm run db:sync:recipe-meals` (z `-- --dry-run` tylko podgląd).
- W dzienniczku każde danie można dodać **tylko raz** na otwarcie okna „Dodaj jedzenie”. Kolejną porcję wybierasz w widoku dania (liczba porcji).

---

## 9. Prompt dla modelu AI generującego przepis

Można wkleić do węzła AI w n8n (zmienne w `{{ }}` podstawia workflow):

```text
Jesteś dietetykiem sportowym. Przygotuj przepis na: {{ temat }}.
Zwróć WYŁĄCZNIE poprawny JSON (bez markdown i komentarzy) w tym kształcie:

{
  "title": "krótki tytuł po polsku",
  "category": "Przepisy",
  "status": "published",
  "imageHint": "2-3 słowa opisujące zdjęcie dania",
  "content": "HTML: krótki wstęp w <p>, potem <h2>Przygotowanie</h2> i kroki w <ol><li>. Bez listy składników i bez kalorii.",
  "recipe": {
    "servings": liczba całkowita 1-50,
    "prepMinutes": liczba minut,
    "mealType": "Breakfast" | "Lunch" | "Dinner" | "Snack",
    "calories": kcal NA 1 PORCJĘ (liczba > 0, max 3000),
    "protein": g na 1 porcję (max 300),
    "carbs": g na 1 porcję (max 500),
    "fat": g na 1 porcję (max 300),
    "ingredients": [
      { "name": "prosta nazwa w mianowniku", "amount": liczba, "unit": "g|kg|ml|l|szt.|łyżka|łyżeczka|szklanka|ząbek|plasterek|puszka" }
    ]
  }
}

Zasady:
- Kalorie i makro dotyczą JEDNEJ porcji; ilości składników dotyczą CAŁEGO przepisu (wszystkich porcji).
- Policz makro realistycznie na podstawie składników i liczby porcji.
- Nazwy składników: mianownik, liczba pojedyncza lub zbiorcza, bez przymiotników opisowych ("jajka", "mleko 2%", "pierś z kurczaka").
- Dla danego produktu używaj jednej jednostki (mąka, ryż, mięso w g; płyny w ml; jajka i owoce w szt.).
- Składniki bez ilości (sól, pieprz) podaj jako { "name": "sól" } bez amount i unit.
- Maksymalnie 60 składników, w kolejności użycia.
```

Do wygenerowanego JSON-a workflow dokłada `userId` i kod autoryzacyjny, a po wysłaniu sprawdza listę kontrolną z sekcji 7.

---

## 10. Edycja istniejącego przepisu

- **Formularz trenera** (Strefa wiedzy → Zarządzaj artykułami → edycja): dla kategorii „Przepisy” pojawia się sekcja „Dane przepisu” z kaloriami, makro i polem **Składniki (lista zakupów)**. Wpisz jeden składnik w linii (`300 g pierś z kurczaka`).
- **Stare przepisy** dodane przed wprowadzeniem listy zakupów mają składniki tylko w treści HTML. Nie pokażą karty „Składniki”, dopóki ktoś nie uzupełni `recipe.ingredients` w formularzu albo nie wyśle przepisu ponownie przez API.
