# Landing

Strona marketingowa aplikacji. Vite, React 19, TypeScript, zwykły CSS i three.js.

```bash
npm run landing:dev   # z głównego katalogu repo, http://localhost:5175
npm run build         # tutaj, wynik w dist/
```

`VITE_SITE_URL` ustawia adres strony w metadanych (domyślnie `https://kluska.app`).

## Jak to działa

Przez pierwszą część strony przechodzi jeden telefon 3D. Między sekcjami robi obrót, a gdy jest tyłem, zmienia się ekran. W trakcie postoju ekran przewija się razem ze stroną.

- `src/scene.ts`: scena three.js, ładowana osobno. Tablica `BEATS` opisuje każdy przystanek: kolor tła, ekran, położenie telefonu (osobno dla okien szerokich i wysokich) i karty wychodzące z ekranu.
- `src/Stage.tsx`: teksty przystanków i powiązanie sceny z przewijaniem. Kolejność paneli musi odpowiadać `BEATS`.
- `src/App.tsx`, `src/content.ts`: nawigacja, plan dnia, cena, pytania i zakończenie.

Bez WebGL te same ekrany są zwykłymi obrazkami. Przy ograniczonym ruchu telefon nie obraca się ani nie unosi.

## Obrazy

- `public/screens`, `public/cards`: prawdziwe ekrany z `athlete-spa` z przykładowymi danymi, 390 px szerokości w skali 2×, z dodanym paskiem stanu 40 px. Karty to wycinki tych ekranów.
- `public/photos`: zdjęcia z `athlete-spa/src/assets/photos` (autorzy w tamtejszym `CREDITS.md`).

## Teksty

Hasła mówią o treningu i postępie. Nazwa aplikacji występuje tylko jako znak marki, bez gier słownych.
