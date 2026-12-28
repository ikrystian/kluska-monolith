# API: posty w społeczności

`POST /api/external/social` publikuje post ze zdjęciem lub filmem na tablicy **Społeczność → Odkrywaj** w imieniu wskazanego użytkownika.

## Konfiguracja

Ustaw na serwerze `EXTERNAL_SOCIAL_API_KEY` (np. wynik `openssl rand -hex 32`) i zrestartuj aplikację. Gdy zmiennej nie ma, używany jest `EXTERNAL_POSTS_API_KEY`. Przykładowy klucz z repozytorium jest odrzucany: bez własnego klucza endpoint odpowiada `503`.

Kto zna klucz, może publikować jako dowolny użytkownik, więc trzymaj go tylko po stronie serwera (n8n, skrypty).

Filmy mogą mieć do 128 MB. Jeśli przed aplikacją stoi nginx, ustaw `client_max_body_size` co najmniej na `136m`.

## Żądanie

Nagłówek `x-api-key: <klucz>` albo `Authorization: Bearer <klucz>`.

| Pole | Opis |
| --- | --- |
| `userId` | wymagane: ID lub e-mail autora |
| `description` | treść, do 500 znaków |
| `file` | zdjęcie lub film (tylko multipart): JPG, PNG, GIF, WebP, AVIF, MP4, MOV, WebM |
| `poster` | opcjonalna okładka filmu (tylko multipart) |
| `imageUrl` | adres `https://` zdjęcia, a przy `videoUrl` okładki filmu |
| `videoUrl` | adres `https://` filmu |

Potrzebny jest `file`, `imageUrl` albo `videoUrl`. Plik jest zapisywany na serwerze, bez zaszytej w nim lokalizacji, daty i modelu telefonu. Adres jest zapisywany bez kopiowania, więc post przestanie działać, gdy plik zniknie spod adresu.

```bash
curl -X POST https://TWOJ-BACKEND/api/external/social \
  -H "x-api-key: $EXTERNAL_SOCIAL_API_KEY" \
  --form-string "userId=ID_UZYTKOWNIKA" \
  --form-string "description=Nowy rekord w przysiadzie!" \
  -F "file=@trening.mp4"

curl -X POST https://TWOJ-BACKEND/api/external/social \
  -H "x-api-key: $EXTERNAL_SOCIAL_API_KEY" -H "Content-Type: application/json" \
  -d '{ "userId": "ID_UZYTKOWNIKA", "description": "Poranny trening", "imageUrl": "https://example.com/foto.jpg" }'
```

## Odpowiedzi

`201`: `{ "success": true, "type": "image" | "video", "post": { ... } }`. Błędy mają postać `{ "error": "..." }`:

| Kod | Znaczenie |
| --- | --- |
| 400 | brakujące lub niepoprawne pole |
| 401 | zły klucz |
| 404 | nie ma takiego użytkownika |
| 413 | plik za duży |
| 415 | nieobsługiwany format albo zdjęcie, którego nie da się odczytać |
| 503 | na serwerze nie ustawiono klucza |

## n8n

Zaimportuj `n8n/post-social.json` i ustaw poświadczenia opisane w notatce „Instrukcja” na schemacie.
