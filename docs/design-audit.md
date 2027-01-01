# Audyt spójności designu `athlete-spa`

Stan kodu: commit `4b73b26d`. Data: 1 stycznia 2027. Kod aplikacji nie był zmieniany.

Audyt obejmuje wszystkie 61 ekranów, 138 arkuszy, okien i menu, elementy globalne oraz 5 widżetów Androida. Wzorcem jest system „Magazyn”: `src/globals.css`, `tailwind.config.ts` i `src/components/ui/`. Ścieżki plików są liczone od `athlete-spa/src/`.

## Stan poprawek (2 stycznia 2027)

Odhaczone: **134 ze 142**. Pozostałe 8 ma wiersz „Stan” z opisem, co zostało: DA-055, DA-064, DA-066, DA-071, DA-084 (zrobione częściowo) oraz DA-140, DA-141, DA-142 (widżety, niesprawdzone na telefonie). W miejscach z listy „Do decyzji” przyjęta jest rekomendacja z tego dokumentu.

Reszta dokumentu opisuje stan **sprzed** poprawek, więc numery linii w „Miejsca” i tabela pokrycia nie pasują już do kodu.

## Podsumowanie

**142 znaleziska** w 1631 miejscach kodu (307 plików): 18 o wadze wysokiej, 76 średniej i 48 niskiej. Każdy ekran ma co najmniej jedno.

| Kryterium | Wysoka | Średnia | Niska | Razem |
| --- | ---: | ---: | ---: | ---: |
| Typografia | 0 | 9 | 6 | 15 |
| Kolor | 3 | 9 | 3 | 15 |
| Kształt, odstępy i układ | 6 | 10 | 4 | 20 |
| Komponenty | 3 | 21 | 19 | 43 |
| Stany | 6 | 6 | 3 | 15 |
| Ruch i reakcja na dotyk | 0 | 1 | 3 | 4 |
| Treść | 0 | 18 | 9 | 27 |
| Widżety Androida | 0 | 2 | 1 | 3 |
| **Razem** | **18** | **76** | **48** | **142** |

Waga wysoka: ekran wprowadza w błąd, coś jest nieczytelne albo zasłonięte. Średnia: widać różnicę między ekranami. Niska: drobna różnica lub porządek w kodzie.

### Najważniejsze problemy

1. **Awaria serwera udaje coś innego.** Ten sam błąd jest raz „nie znaleziono”, raz pustą listą lub zerami, raz ładowaniem bez końca, a raz komunikatem o złym typie konta (DA-094, DA-095, DA-096, DA-097).
2. **Nieudany zapis może zgubić dane.** Ekrany obsługują go na pięć sposobów. Formularz nawyku zamyka się mimo błędu i wpis przepada, a nawodnienie pokazuje naraz „Nie udało się zapisać” i „Dopisano” (DA-098).
3. **Nieczytelne elementy.** W jasnym motywie ikona pauzy podczas biegu znika (kontrast 1,14:1), a część tekstów ma kontrast poniżej 4,5:1 (DA-016, DA-018).
4. **Kolor przestał odróżniać akcję od wyniku.** Część głównych przycisków ma kolor zarezerwowany dla wyników (DA-017).
5. **Układ pęka przy długich tekstach, dużej liście i na tablecie** (DA-031, DA-032, DA-033, DA-034, DA-035, DA-036).
6. **Dwa różne narzędzia do tej samej rzeczy.** Szablon ma dwa edytory, lista serii pyta o RIR, a karuzela o RPE, sesja z trenerem ma dwa statusy (DA-051, DA-052, DA-053).

### Od czego zacząć

Kolejność według liczby ekranów, które poprawi jedna zmiana:

1. **Wspólny stan błędu** w hookach danych i `NotFound` (DA-095, DA-096, DA-097, DA-100).
2. **Wspólne komponenty `components/ui/`**: kontrast liczników i wyłączonych przycisków, wysokości, `SheetTitle`, kolejność przycisków w stopce (DA-003, DA-018, DA-019, DA-043, DA-061).
3. **Jeden słownik nazw** (DA-113, DA-114, DA-115, DA-116, DA-117, DA-118, DA-119).
4. **Ręczne kopie komponentów**, ekran po ekranie, według tabeli pokrycia.

Zanim zaczniesz punkt 2, rozstrzygnij pozycje z listy [Do decyzji](#do-decyzji): od nich zależy, do czego równać.

## Jak to sprawdziłem

- **Na ekranie:** osobny podgląd aplikacji ze zmyślonymi danymi, bez połączenia z produkcją; ponad 3100 zrzutów. Każdy ekran ma stany: ładowanie, błąd, pusto, jeden wpis, pełno i bardzo długie teksty, w ciemnym i jasnym motywie (390 px, po polsku). Stan podstawowy także przy 320 px, na tablecie, w 5 pozostałych schematach kolorów oraz po angielsku i niemiecku.
- **Nakładki:** 133 z 138 otwarte naprawdę w obu motywach. Pozostałych 5 nie da się otworzyć w tej aplikacji, więc oceniłem je z kodu.
- **Z kodu:** widżety Androida, przejścia i reakcje na dotyk oraz stany wypisane w części [Stany niewyrenderowane](#stany-niewyrenderowane).
- **Zakres pokrycia:** wyrenderowało się 11784 z 12956 linii interfejsu (91%). Zamknięty arkusz też wykonuje część linii, więc nakładki liczyłem osobno, po oknach otwartych na ekranie.
- **Czego ten audyt nie mówi:** nie sprawdzałem aplikacji na prawdziwym telefonie, a na mapach oceniłem tylko przyciski i panele, bez kafelków.

## Znaleziska

Pole przy znalezisku służy do odhaczania. „Widoki” to ekrany, na których problem widać; przy wspólnych komponentach podaję ich liczbę.

### Typografia

#### DA-001 · Tytuł ekranu ucięty w nagłówku

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Historia i kalendarz, Szczegóły treningu, Podsumowanie, Bieg ze Stravy, Szczegóły jazdy, Znajdź trenera, Panel trenera, Lista zakupów, Ty, Edycja szablonu i inne ekrany przez wspólny komponent
- **Jest:** Przy 390 px po polsku ucina się 8 tytułów: szczegóły treningu, „Historia i kalendarz”, „Podsumowanie”, „Znajdź trenera”, bieg ze Stravy, szczegóły jazdy, profil i „Edycja treningu”. Ucięte są też „Lista zakupów” i „Panel trenera”. Przy 320 px ucina się 26 z 48 tytułów, po niemiecku (390 px) 13, po angielsku 8.
- **Powinno być:** Nazwa stałego ekranu mieści się w całości; uciąć można najwyżej nazwę wpisaną przez użytkownika.
- **Poprawka:** Skrócić nazwy stałych ekranów („Historia”, „Trenerzy”, „Edycja”) albo zmniejszać krój przy dłuższym tytule.
- **Miejsca:** `components/BrandTitle.tsx:26`, `components/header.tsx:99`

#### DA-002 · Nagłówek bez tytułu

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Ankieta, Osiągnięcia w profilu, Szczegóły jazdy
- **Jest:** Ankieta i „Osiągnięcia” w profilu mają zawsze pusty nagłówek, a szczegóły jazdy tracą go podczas ładowania i przy braku danych. Inne ekrany pokazują wtedy nazwę zastępczą („Bieg”, „Trening”).
- **Powinno być:** Każda trasa ma tytuł albo nazwę zastępczą.
- **Poprawka:** Dodać tytuły „Ankieta”, „Osiągnięcia” i zastępczy „Jazda”.
- **Miejsca:** `pages/athlete/CyclingDetail.tsx:46`, `pages/athlete/ProfileAchievements.tsx:50, 58`, `pages/athlete/Survey.tsx:129, 130`

#### DA-003 · Tytuł arkusza w kilkunastu wersjach

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** 30 z 61 ekranów (lista w tabeli pokrycia)
- **Jest:** Domyślny tytuł arkusza to 20 px, pogrubiony, zdaniowo. Obok są: `font-headline` 20 i 24 px, kondensowany wersalik 24–32 px, `font-poster` 36–44 px i 18 px w „Dodaj jedzenie”. Na jednym ekranie treningu „SERIA 4” jest wersalikami, a „Kalkulator talerzy” zwykłym krojem.
- **Powinno być:** Jeden styl z `SheetTitle` / `DialogTitle`, bez nadpisywania.
- **Poprawka:** Usunąć klasy rozmiaru i kroju z tytułów; jeśli arkusz treningu ma mieć duży tytuł, dodać jeden wariant w `SheetTitle`.

<details><summary>Miejsca: 47 w 41 plikach</summary>

- `components/challenges/ChallengeSheet.tsx:141`
- `components/chat/NewConversationDialog.tsx:70`
- `components/cycling/ManualRideSheet.tsx:203`
- `components/goals/ShareGoalDialog.tsx:121`
- `components/intervals/IntervalsSection.tsx:159`
- `components/measurements/AddMeasurementSheet.tsx:182`
- `components/nutrition/AddFoodDialog.tsx:389`
- `components/nutrition/AddRecipeSheet.tsx:134, 155`
- `components/nutrition/EntrySheet.tsx:101`
- `components/nutrition/SaveMealSheet.tsx:91`
- `components/onboarding/SkipOnboardingDialog.tsx:37`
- `components/pet/PetProfileSheet.tsx:81`
- `components/profile/AccountTypeSection.tsx:162`
- `components/profile/AvatarUploadDialog.tsx:194`
- `components/profile/DeleteAccountRow.tsx:100`
- `components/profile/FavoriteGymsSheet.tsx:65`
- `components/profile/PasswordRow.tsx:121`
- `components/pushups/PushupsHistory.tsx:71`
- `components/pushups/PushupsLevelSheet.tsx:43`
- `components/pushups/PushupsSettingsSheet.tsx:98`
- `components/quick-add-sheet.tsx:451`
- `components/running/ImportRunSheet.tsx:110`
- `components/running/ManualRunSheet.tsx:127`
- `components/running/StartRunDialog.tsx:109, 153, 168`
- `components/schedule/EventSheet.tsx:236`
- `components/shared/ImageCropDialog.tsx:143`
- `components/shared/ShareStoryDialog.tsx:118`
- `components/shared/exercises/ExerciseDetailDialog.tsx:226`
- `components/shared/exercises/ExerciseFilters.tsx:200`
- `components/shared/exercises/ExerciseForm.tsx:217`
- `components/shared/exercises/ProgressDialog.tsx:110`
- `components/social/EditPostDialog.tsx:93`
- `components/trainers/TrainerInquirySheet.tsx:77, 93`
- `components/workout/PlateCalculator.tsx:79`
- `components/workout/PublicPlans.tsx:156, 245, 356`
- `components/workout/SetActionsSheet.tsx:199`
- `components/workout/TemplateCards.tsx:178`
- `components/workout/start/PlanCards.tsx:169`
- `components/workout/start/WorkoutPreviewSheet.tsx:25`
- `pages/athlete/Habits.tsx:181`
- `pages/athlete/WorkoutPlans.tsx:116`

</details>

#### DA-004 · Główny tytuł w treści ekranu w wielu stylach

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** 26 z 61 ekranów (lista w tabeli pokrycia)
- **Jest:** Nazwa rzeczy na ekranie szczegółów jest raz `font-poster` (trener, bieg), raz kondensowana pogrubiona 2,25–3,25 rem (szablon treningu, plan, ćwiczenie), raz zdaniowa `font-headline` (ankieta, artykuł, dieta, podopieczny, profil).
- **Powinno być:** Jedna rola „tytuł na ekranie szczegółów”: `font-poster`, a dla długich tekstów redakcyjnych `font-headline`.
- **Poprawka:** Dodać w `section.tsx` komponent tytułu ekranu z dwoma wariantami i podmienić miejsca z listy.

<details><summary>Miejsca: 26 w 21 plikach</summary>

- `components/auth/AuthShell.tsx:31`
- `components/cycling/RideHero.tsx:42`
- `components/guest-gate.tsx:47`
- `components/knowledge/ArticleCards.tsx:73`
- `components/knowledge/ArticlePreview.tsx:25`
- `components/pushups/PushupsHero.tsx:46, 69`
- `components/running/RunDetailSections.tsx:73`
- `components/workout/FinishWorkoutView.tsx:112`
- `pages/athlete/Diet.tsx:72`
- `pages/athlete/ExerciseQuickView.tsx:79`
- `pages/athlete/IntervalSession.tsx:617, 764`
- `pages/athlete/KnowledgeZoneArticle.tsx:213`
- `pages/athlete/PublicProfile.tsx:149`
- `pages/athlete/PushupsSession.tsx:441`
- `pages/athlete/Survey.tsx:130`
- `pages/athlete/TrainerAthlete.tsx:90`
- `pages/athlete/TrainerDetail.tsx:194`
- `pages/athlete/TrainerPanel.tsx:171`
- `pages/athlete/Trainers.tsx:264, 308`
- `pages/athlete/WorkoutDetail.tsx:113`
- `pages/athlete/WorkoutPlans.tsx:337, 447, 718`

</details>

#### DA-005 · Ten sam tytuł dwa razy na ekranie

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Czat, Osiągnięcia w profilu, Szablony trenera, Panel trenera, Podopieczny
- **Jest:** „Czat” i pod nim „Wiadomości”; „Panel trenera” w nagłówku i na zdjęciu; imię podopiecznego w nagłówku i obok awatara; „Osiągnięcia” mają drugi pasek z własną strzałką powrotu. W szablonach pod nagłówkiem jest kolejny tytuł i „Powrót”.
- **Powinno być:** Tytuł i powrót daje wyłącznie wspólny nagłówek.
- **Poprawka:** Usunąć powtórzony tytuł i lokalne przyciski powrotu.
- **Miejsca:** `components/chat/ConversationList.tsx:115`, `pages/athlete/ProfileAchievements.tsx:50, 58`, `pages/athlete/Templates.tsx:129, 130, 142, 154, 166`, `pages/athlete/TrainerAthlete.tsx:90`, `pages/athlete/TrainerPanel.tsx:171`

#### DA-006 · Liczby w dwóch krojach

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** większość ekranów, także przez wspólne komponenty
- **Jest:** Obok wspólnych `.num` i `BigNumber` w ponad stu miejscach liczby mają ręczne `font-display … font-bold`: inna grubość i szerokość cyfr niż w sąsiednich kafelkach.
- **Powinno być:** Wartości liczbowe zawsze w `.num` albo `BigNumber` / `Stat`.
- **Poprawka:** Zamieniać partiami, zaczynając od ekranów, gdzie oba kroje stoją obok siebie: bieganie, cel kalorii, wyzwanie, trening w toku.

<details><summary>Miejsca: 115 w 65 plikach</summary>

- `components/auth/AuthShell.tsx:31`
- `components/challenges/ChallengeCard.tsx:106, 135`
- `components/challenges/ChallengeSheet.tsx:225`
- `components/chat/NewConversationDialog.tsx:70`
- `components/cycling/ManualRideSheet.tsx:236, 253`
- `components/dashboard/DashboardPromos.tsx:201, 253`
- `components/dashboard/summary-visuals.tsx:177`
- `components/goals/GoalCard.tsx:75, 93`
- `components/goals/GoalFormSheet.tsx:261, 374`
- `components/health/HealthActivityCard.tsx:128`
- `components/health/HealthRecoveryCard.tsx:49`
- `components/health/health-ui.tsx:115`
- `components/history/HistoryRow.tsx:36, 47`
- `components/intervals/IntervalsSection.tsx:60, 323`
- `components/knowledge/RecipeCard.tsx:47`
- `components/layouts/SidePane.tsx:73`
- `components/measurements/AddMeasurementSheet.tsx:201`
- `components/nutrition/AddFoodDialog.tsx:1177, 1220`
- `components/nutrition/FoodParts.tsx:168, 292, 359, 402`
- `components/nutrition/FoodPhotoView.tsx:291`
- `components/nutrition/GoalSheet.tsx:92, 263, 410`
- `components/nutrition/GoalSuggestion.tsx:150`
- `components/onboarding/OnboardingPoster.tsx:49, 53`
- `components/onboarding/OnboardingShell.tsx:202`
- `components/onboarding/SkipOnboardingDialog.tsx:37`
- `components/onboarding/steps/ColorSchemeStep.tsx:47`
- `components/onboarding/steps/GenderStep.tsx:85`
- `components/onboarding/steps/NameStep.tsx:42`
- `components/onboarding/steps/SummaryStep.tsx:146`
- `components/onboarding/steps/TrainingLevelStep.tsx:84`
- `components/onboarding/steps/WelcomeStep.tsx:78, 94`
- `components/profile/ProfileHero.tsx:81`
- `components/rewards/CelebrationPopup.tsx:58`
- `components/running/AdvancedGoalBuilder.tsx:302`
- `components/running/ImportRunSheet.tsx:144`
- `components/running/ManualRunSheet.tsx:146, 176`
- `components/running/WeeklySummary.tsx:118`
- `components/schedule/AgendaCard.tsx:65`
- `components/schedule/DayStrip.tsx:157`
- `components/shared/exercises/ExerciseDetailDialog.tsx:226`
- `components/social/AthleteProfileSections.tsx:340`
- `components/social/OpenGymStatsSections.tsx:689`
- `components/trainers/TrainerAvatar.tsx:12`
- `components/whats-new/UpdateCard.tsx:118`
- `components/workout/ActiveWorkoutWidget.tsx:93`
- `components/workout/PublicPlans.tsx:156, 171`
- `components/workout/RestTimerSlide.tsx:155, 162, 244`
- `components/workout/SetActionsSheet.tsx:199, 382`
- `components/workout/SetInfoSlide.tsx:180, 420`
- `components/workout/TemplateCards.tsx:100`
- `components/workout/WorkoutOverviewSheet.tsx:127`
- `components/workout/start/WorkoutPreviewSheet.tsx:25`
- `pages/athlete/ChallengeDetail.tsx:425, 474, 587, 606, 624, 636, 732, 792`
- `pages/athlete/Challenges.tsx:91, 107`
- `pages/athlete/Cycling.tsx:49, 99`
- `pages/athlete/Diet.tsx:78, 294`
- `pages/athlete/ExerciseQuickView.tsx:79`
- `pages/athlete/Log.tsx:204, 233, 382, 404, 474, 1504, 1650, 1971, 2029`
- `pages/athlete/Progress.tsx:503, 559`
- `pages/athlete/RunRecord.tsx:73, 389, 399, 408, 440`
- `pages/athlete/Running.tsx:76, 286`
- `pages/athlete/Shop.tsx:97, 141, 226`
- `pages/athlete/WorkoutDetail.tsx:113`
- `pages/athlete/WorkoutPlans.tsx:184, 337, 447, 718`
- `pages/athlete/Workouts.tsx:272`

</details>

#### DA-007 · Teksty 8–9,5 px

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Czat, Dieta, Artykuł, Trening, Kalorie, Pompki, Sesja pompek, Szablony treningów
- **Jest:** Podpis „RIR”, nagłówki kolumn serii, „SERIA” w pompkach, plakietki w regeneracji mięśni i skróty dni w pasku dni są mniejsze niż 11 px.
- **Powinno być:** Najmniejszy tekst w systemie to 11 px (`eyebrow`).
- **Poprawka:** Podnieść do 11 px; gdzie brakuje miejsca, skrócić etykietę.
- **Miejsca:** `components/chat/NewConversationDialog.tsx:111`, `components/nutrition/DayBalance.tsx:40`, `components/nutrition/FoodParts.tsx:84`, `components/nutrition/ReadyMeals.tsx:150`, `components/pushups/PushupsHistory.tsx:223`, `components/pushups/PushupsLevelSheet.tsx:72`, `components/pushups/PushupsPlan.tsx:10, 37`, `components/pushups/pushups-ui.tsx:55`, `components/workout/MuscleRecovery.tsx:70, 113`, `components/workouts/WorkoutCard.tsx:369`, `pages/athlete/Log.tsx:1505, 1556, 2102`

#### DA-008 · Etykiety pól w czterech stylach

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** 21 z 61 ekranów (lista w tabeli pokrycia)
- **Jest:** `Label` 14 px, ręczne `text-sm font-semibold`, wersaliki `eyebrow` (pomiary, cel kalorii, zapytanie do trenera) i 12 px w profilu oraz napojach. Logowanie i rejestracja nie mają widocznych etykiet, tylko tekst w polu. Gwiazdka przy polu wymaganym jest tylko w edytorze treningu i ankiecie.
- **Powinno być:** `Label` z `components/ui/label.tsx` nad każdym polem; jedna zasada dla pól wymaganych.
- **Poprawka:** Podmienić na `Label`; w logowaniu pokazać etykiety.

<details><summary>Miejsca: 29 w 18 plikach</summary>

- `components/auth/AuthShell.tsx:154`
- `components/challenges/ChallengeSheet.tsx:212, 280, 293`
- `components/feedback/FeedbackSheet.tsx:118`
- `components/goals/GoalFormSheet.tsx:30`
- `components/goals/TrophyGallery.tsx:97, 101, 105`
- `components/hydration/DrinkSheet.tsx:100`
- `components/hydration/HydrationSettingsSheet.tsx:82, 149`
- `components/measurements/AddMeasurementSheet.tsx:162, 269, 279`
- `components/nutrition/AddFoodDialog.tsx:1166, 1207`
- `components/nutrition/AddRecipeSheet.tsx:187`
- `components/nutrition/FoodPhotoView.tsx:279`
- `components/nutrition/GoalSheet.tsx:82, 252`
- `components/nutrition/SaveMealSheet.tsx:108`
- `components/pet/PetAdoption.tsx:90`
- `components/running/AdvancedGoalBuilder.tsx:306`
- `components/running/ManualRunSheet.tsx:114`
- `components/trainers/TrainerInquirySheet.tsx:112`
- `pages/athlete/KnowledgeZoneEditor.tsx:251, 287, 302`

</details>

#### DA-009 · Panel boczny na tablecie ma inny tytuł niż nagłówek

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** większość ekranów, także przez wspólne komponenty
- **Jest:** Tytuł w panelu bocznym jest pogrubiony kondensowany 1,75 rem ze znakiem # w kolorze `volt`, a nagłówek obok to `font-poster` z # w kolorze `primary`. Widać je jednocześnie.
- **Powinno być:** Ten sam komponent tytułu.
- **Poprawka:** Użyć `BrandTitle` w `SidePane`.
- **Miejsca:** `components/BrandTitle.tsx:26`, `components/layouts/SidePane.tsx:73`

#### DA-010 · Nadtytuły składane ręcznie

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** 11 z 61 ekranów (lista w tabeli pokrycia)
- **Jest:** Małe wersaliki mają ręczne `uppercase tracking-wide` lub `tracking-wider`, a w onboardingu rozstrzelenie 0,12–0,22 em. Obok używany jest gotowy `eyebrow`.
- **Powinno być:** Klasa `eyebrow` lub `font-label`.
- **Poprawka:** Zamienić na `eyebrow`.

<details><summary>Miejsca: 20 w 15 plikach</summary>

- `components/ads/AdSlot.tsx:48, 120`
- `components/intervals/IntervalsSection.tsx:223`
- `components/onboarding/OnboardingPoster.tsx:49`
- `components/onboarding/OnboardingShell.tsx:196`
- `components/onboarding/steps/SummaryStep.tsx:142, 173`
- `components/onboarding/steps/WelcomeStep.tsx:74, 91`
- `components/social/OpenGymStatsSections.tsx:459`
- `components/workout/PublicPlans.tsx:65`
- `components/workout/RestTimerSlide.tsx:155`
- `components/workout/SetActionsSheet.tsx:247`
- `components/workout/start/PlanWeekDays.tsx:111`
- `pages/athlete/ChallengeDetail.tsx:392, 416`
- `pages/athlete/Challenges.tsx:114`
- `pages/athlete/Log.tsx:1508`
- `pages/athlete/Shop.tsx:87, 94`

</details>

#### DA-011 · Nagłówek małej grupy skopiowany pięć razy

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Dieta, Artykuł, Trening, Kalorie, Bieganie, Pompki
- **Jest:** Lokalne `SectionLabel`, `Group` i `Heading` robią to samo co `GroupHeader`, z różnym odstępem pod spodem.
- **Powinno być:** `GroupHeader` z `components/ui/section.tsx`.
- **Poprawka:** Usunąć kopie.
- **Miejsca:** `components/intervals/IntervalEditorSheet.tsx:126`, `components/nutrition/FoodParts.tsx:151`, `components/pushups/PushupsSettingsSheet.tsx:27`, `components/running/AdvancedGoalBuilder.tsx:48`, `components/workout/start/TrainingStart.tsx:240, 263`

#### DA-012 · Nagłówki kart bez `CardHeading`

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Profil innej osoby, Cele i nagrody, Szczegóły treningu, Artykuł, Trening, Wykresy
- **Jest:** Karty w „Wykresach”, rankingu, nagrodach, statystykach siły i komentarzu trenera mają własne style tytułu: raz wersaliki, raz 16 px, raz kolor `primary`.
- **Powinno być:** `CardHeading`.
- **Poprawka:** Podmienić na `CardHeading`.
- **Miejsca:** `components/gamification/LeaderboardCard.tsx:72`, `components/social/OpenGymStatsSections.tsx:459, 527`, `components/workout/MuscleRecovery.tsx:162`, `components/workout/WorkoutOverviewSheet.tsx:127`, `pages/athlete/HistoryDetail.tsx:609, 734`, `pages/athlete/KnowledgeZoneArticle.tsx:341`, `pages/athlete/Progress.tsx:250, 251, 317`

#### DA-013 · Licznik przy nagłówku na trzy sposoby

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Cele i nagrody, Mój program, Lista zakupów
- **Jest:** „Do kupienia (4)” w tekście tytułu, „23 / 60” po prawej i wartość z propsa `count` drobnym szarym.
- **Powinno być:** Prop `count` w `SectionHeader`.
- **Poprawka:** Przenieść liczbę do `count`.
- **Miejsca:** `pages/athlete/Goals.tsx:247`, `pages/athlete/ShoppingList.tsx:135`, `pages/athlete/WorkoutPlans.tsx:705`

#### DA-014 · Onboarding ma własną typografię

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Wstęp
- **Jest:** Nagłówki 2,875 / 3,25 / 3,5 rem, nadtytuły z kreską i kolorem `primary`, karty o promieniu 16 px i poświata pod przyciskiem nie występują nigdzie indziej.
- **Powinno być:** Te same role co w reszcie aplikacji: `font-poster`, `eyebrow`, `rounded-2xl`.
- **Poprawka:** Zostawić układ plakatowy, ale podpiąć role typograficzne i promienie z systemu.
- **Miejsca:** `components/onboarding/NumberDial.tsx:162`, `components/onboarding/OnboardingShell.tsx:196, 202`, `components/onboarding/steps/ColorSchemeStep.tsx:35`, `components/onboarding/steps/GenderStep.tsx:60`, `components/onboarding/steps/SummaryStep.tsx:142, 146`, `components/onboarding/steps/TrainingLevelStep.tsx:65`, `components/onboarding/steps/WeightStep.tsx:42`, `components/onboarding/steps/WelcomeStep.tsx:74, 78`

#### DA-015 · Arkusz „Co nowego” nie ma tytułu

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Co nowego
- **Jest:** Nazwa arkusza jest małym nadtytułem, a tytułami są nazwy kolejnych nowości.
- **Powinno być:** Zwykły `SheetTitle`.
- **Poprawka:** Dać `SheetTitle` „Co nowego”.
- **Miejsca:** `components/whats-new/UpdateCard.tsx:118`, `components/whats-new/WhatsNewHost.tsx:85`

### Kolor

#### DA-016 · Ikona pauzy niewidoczna podczas biegu w jasnym motywie

- [x] Waga: **wysoka** · sprawdzone: ekran i kod
- **Widoki:** Nagrywanie biegu
- **Jest:** Przycisk to białe koło z ikoną w kolorze tła strony. W jasnym motywie tło jest kremowe, więc kontrast wynosi 1,14:1 i widać puste koło. Panel biegu jest ciemny w obu motywach.
- **Powinno być:** Ikona w stałym ciemnym kolorze, bo tło przycisku też jest stałe.
- **Poprawka:** Zamienić `text-background` na `text-black`.
- **Miejsca:** `pages/athlete/RunRecord.tsx:476`

#### DA-017 · Akcja w kolorze wyniku

- [x] Waga: **wysoka** · sprawdzone: ekran i kod
- **Widoki:** Wstęp, Ekipa, Profil innej osoby, Wyzwania, Szczegóły wyzwania, Trening, Bieganie, Sesja pompek, Sklep
- **Jest:** Według systemu `primary` to działanie, a `lime` / `volt` to wynik. Kolor wyniku mają jednak przyciski „Zakończ”, „Zakończ serię”, „Zacznij kolejną serię”, „Wyzwij”, start biegu, baner sklepu, „Wyślij wyzwanie” i „Zaczynamy trenować”. W jasnym schemacie „Żar” ten kolor jest szarobeżowy, więc przyciski wyglądają na wyłączone.
- **Powinno być:** Przycisk główny zawsze `primary`; `lime` tylko przy zaliczonym wyniku.
- **Poprawka:** Zmienić wariant na `default`; zostawić `volt` dla stanu „zrobione”.
- **Miejsca:** `components/challenges/ChallengeSheet.tsx:323`, `components/onboarding/OnboardingWizard.tsx:140`, `components/workout/CarouselWorkoutView.tsx:778`, `components/workout/RestTimerSlide.tsx:286, 299`, `components/workout/SetInfoSlide.tsx:582`, `components/workout/WorkoutOverviewSheet.tsx:213`, `pages/athlete/Challenges.tsx:83`, `pages/athlete/Log.tsx:1163`, `pages/athlete/PushupsSession.tsx:691`, `pages/athlete/Running.tsx:203`, `pages/athlete/Shop.tsx:224`

#### DA-018 · Tekst i ikony poniżej kontrastu 4,5:1

- [x] Waga: **wysoka** · sprawdzone: ekran i kod
- **Widoki:** 13 z 61 ekranów (lista w tabeli pokrycia)
- **Jest:** Ciemny motyw: „Dodaj jazdę” biel na turkusie 2,0, przyszłe dni w pasku 2,7, licznik w chipie 3,1, inicjały awatara 3,7, „RPE 8” 3,7, dni kalendarza spoza miesiąca 1,9. Jasny: kolor `food` jako tekst 2,9–3,6 („Rekord”, „+2,5 kg”, „Wygrana”), licznik w chipie 2,9, zielone dni planu 3,3.
- **Powinno być:** Minimum 4,5:1 dla tekstu i 3:1 dla ikon oraz dużych cyfr.
- **Poprawka:** Zdjąć `opacity` z liczników, dodać ciemniejszy odcień `food` dla tekstu w jasnym, na turkusie użyć ciemnego tekstu.
- **Miejsca:** `components/history/HistoryRow.tsx:144, 205`, `components/history/HistorySummary.tsx:189, 212`, `components/records/ActivityRecords.tsx:11, 14`, `components/running/RunHistoryList.tsx:27`, `components/ui/day-strip.tsx:125`, `components/ui/filter-chips.tsx:39`, `components/ui/segmented.tsx:74`, `components/workout/MuscleRecovery.tsx:70`, `pages/athlete/Cycling.tsx:91, 106`

#### DA-019 · Wyłączony przycisk główny nieczytelny

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Czat, Ekipa, Zwierzak, Edycja profilu i inne ekrany przez wspólny komponent
- **Jest:** Stan wyłączony to samo przygaszenie do 40%. W jasnym motywie daje to łososiowe tło z białym tekstem („Wyślij zgłoszenie”, „Adoptuj”, „Kontynuuj”), a w ciemnym kontrast 2,1:1.
- **Powinno być:** Stan wyłączony czytelny, np. `bg-secondary` z `text-muted-foreground`.
- **Poprawka:** Zdefiniować stan wyłączony w `Button` zamiast krycia.
- **Miejsca:** `components/ui/button.tsx:8`

#### DA-020 · Kolory wpisane na sztywno

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** 16 z 61 ekranów (lista w tabeli pokrycia)
- **Jest:** Wartości szesnastkowe, `emerald`, `amber` i `neutral` nie reagują na motyw ani na 6 schematów barw. Limonkowa poświata w przerwie jest obca nawet w domyślnym schemacie, gdzie kolor wyniku jest kremowy.
- **Powinno być:** Tokeny z `globals.css`.
- **Poprawka:** Zamienić na `primary`, `food`, `success`, `card`. Kolory nawyków wybrać z palety systemu.

<details><summary>Miejsca: 26 w 17 plikach</summary>

- `components/BrandTitle.tsx:74`
- `components/auth/AuthShell.tsx:30, 39`
- `components/challenges/ActiveChallenges.tsx:86`
- `components/dashboard/KnowledgeSlider.tsx:110`
- `components/diet/DietParts.tsx:134`
- `components/gamification/LeaderboardCard.tsx:24`
- `components/running/LiveRouteMap.tsx:127`
- `components/shared/exercises/ExerciseCardParts.tsx:63`
- `components/shared/exercises/ProgressDialog.tsx:138`
- `components/workout/RestTimerSlide.tsx:140, 141, 173`
- `components/workout/TemplateCards.tsx:144`
- `pages/athlete/ChallengeDetail.tsx:337, 474, 572, 576`
- `pages/athlete/Habits.tsx:84`
- `pages/athlete/Log.tsx:1316, 1321`
- `pages/athlete/Menu.tsx:404`
- `pages/athlete/Trainers.tsx:54`
- `pages/athlete/Workouts.tsx:257, 261, 269`

</details>

#### DA-021 · Statystyki siły mają osobną paletę

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Profil innej osoby, Podopieczny
- **Jest:** `opengym-stats.css` definiuje własne odcienie, osie, paski i podpowiedzi. Na profilu sąsiadują one z wykresami w kolorach systemu.
- **Powinno być:** Kolory wykresów `--chart-*` i wspólny `ChartTooltipBox`.
- **Poprawka:** Podpiąć zmienne arkusza pod tokeny.
- **Miejsca:** `components/social/OpenGymBodyMap.tsx:138`, `components/social/OpenGymStatBars.tsx:438`, `components/social/OpenGymStatsSections.tsx:243`, `components/social/opengym-stats.css:12, 25`

#### DA-022 · Zmęczenie mięśni w dwóch paletach

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Profil innej osoby, Trening, Podopieczny
- **Jest:** W „Treningu” zmęczona partia ma kolor `primary`, a w profilu jest czerwona. Ten sam rysunek ciała znaczy co innego na dwóch ekranach.
- **Powinno być:** Jedna skala i jedna legenda.
- **Poprawka:** Wspólna mapa stan → kolor.
- **Miejsca:** `components/social/OpenGymBodyMap.tsx:138`, `components/social/OpenGymStatsSections.tsx:442`, `components/workout/MuscleRecovery.tsx:70`

#### DA-023 · Kolor biegu i słupków niespójny

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Profil innej osoby, Osiągnięcia w profilu, Bieganie, Podopieczny, Ty
- **Jest:** Bieg ma token `run` (niebieski), ale w podsumowaniu profilu jest piaskowy, a niebieski oznacza tam treningi. Słupki tygodnia na ekranie „Bieganie” są w kolorze wyniku, ikona rekordów zielona.
- **Powinno być:** Bieg zawsze `--run`.
- **Poprawka:** Użyć `--run` we wszystkich trzech miejscach.
- **Miejsca:** `components/dashboard/summary-visuals.tsx:31`, `components/running/WeeklySummary.tsx:118`, `pages/athlete/Running.tsx:69`

#### DA-024 · „Zrobione” w różnych kolorach

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Cele i nagrody, Nawyki, Szczegóły treningu, Trening, Zwierzak, Mój program, Lista zakupów
- **Jest:** Ptaszek wykonania jest na tle `lime`, `volt` albo `primary`, a nawyki biorą dowolny kolor użytkownika. Wykonane dni planu są raz kremowe, raz pomarańczowe, raz zielone.
- **Powinno być:** Zrobione = `lime` z `lime-foreground`.
- **Poprawka:** Jeden komponent znacznika wykonania.
- **Miejsca:** `components/goals/CompletedGoals.tsx:12`, `components/pet/PetShelf.tsx:86`, `components/rewards/WeeklyQuests.tsx:22`, `components/rewards/WorkoutRewards.tsx:31`, `components/workout/start/PlanCards.tsx:62`, `components/workout/start/PlanWeekDays.tsx:104`, `pages/athlete/Habits.tsx:938`, `pages/athlete/ShoppingList.tsx:32`, `pages/athlete/WorkoutPlans.tsx:211`

#### DA-025 · Brąz wygląda jak złoto

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Cele i nagrody
- **Jest:** Trzecie miejsce w rankingu i brązowa nagroda mają ten sam kolor co złoto.
- **Powinno być:** Trzy różne barwy medali.
- **Poprawka:** Dodać token brązu.
- **Miejsca:** `components/gamification/LeaderboardCard.tsx:26`, `components/gamification/RewardsGrid.tsx:37`

#### DA-026 · Potrzeby zwierzaka w dwóch zestawach kolorów

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Dziś, Zwierzak
- **Jest:** Sytość i forma mają na pulpicie inne kolory niż na ekranie zwierzaka.
- **Powinno być:** Jedna mapa potrzeba → kolor.
- **Poprawka:** Eksportować kolory z jednego miejsca.
- **Miejsca:** `components/pet/PetCard.tsx:29`, `components/pet/PetNeeds.tsx:12`

#### DA-027 · Schemat „Kreda” gubi kontrolki

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Dziś, Pomiary
- **Jest:** `primary` jest tu prawie biały (w ciemnym) lub grafitowy (w jasnym). Uchwyt porównania zdjęć ma `text-primary` na białym kole, więc w ciemnej „Kredzie” ikona znika, a białe pigułki na zdjęciach wyglądają jak przycisk główny.
- **Powinno być:** Na stałym białym tle stały ciemny kolor.
- **Poprawka:** `text-black` na białych elementach.
- **Miejsca:** `components/dashboard/DashboardPromos.tsx:168`, `components/measurements/PhotoComparison.tsx:97`

#### DA-028 · Kolor `food` na trzy sposoby

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Dziś, Dieta, Cele i nagrody, Szczegóły treningu, Nagrywanie biegu, Bieg ze Stravy, Szczegóły biegu, Lista zakupów
- **Jest:** Na złotym tle tekst jest czarny, biały albo w kolorze tła strony.
- **Powinno być:** Para `food` + `food-foreground`.
- **Poprawka:** Dodać token `food-foreground`.
- **Miejsca:** `components/diet/RecipeShelf.tsx:32`, `components/gamification/RewardsGrid.tsx:37`, `components/offline-banner.tsx:62`, `components/pet/PetCard.tsx:142`, `components/records/ActivityRecords.tsx:14`, `components/running/CoachBanner.tsx:11, 65`

#### DA-029 · Siła hasła: zielony poniżej najlepszego

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Rejestracja
- **Jest:** Poziom „Może być” jest zielony, a lepszy „Dobre” kremowy, więc kolejność barw nie prowadzi od złego do dobrego.
- **Powinno być:** Czerwony → złoty → kolor wyniku.
- **Poprawka:** Zmienić kolor środkowego stopnia na `food`.
- **Miejsca:** `pages/Register.tsx:35`

#### DA-030 · Białe przyciski mapy w ciemnym motywie

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Bieganie, Bieg ze Stravy, Szczegóły biegu
- **Jest:** Kontrolki powiększenia mapy na szczegółach biegu są białe niezależnie od motywu.
- **Powinno być:** Tło `card`, ikona `foreground`.
- **Poprawka:** Nadpisać style kontrolek w `globals.css`.
- **Miejsca:** `components/running/RouteMap.tsx:293`

### Kształt, odstępy i układ

#### DA-031 · Karty ćwiczeń nachodzą na siebie

- [x] Waga: **wysoka** · sprawdzone: ekran i kod
- **Widoki:** Ćwiczenia, Szczegóły treningu, Trening, Szablony trenera, Nowy szablon, Edycja szablonu
- **Jest:** Karta na liście ma stałą wysokość 122 px, a nazwa nie ma limitu wierszy. Długa nazwa wylewa się na następną kartę, a przycisk „Pokaż warianty” zakrywa tekst.
- **Powinno być:** Nazwa do 2 wierszy.
- **Poprawka:** Dodać `line-clamp-2` albo zmienną wysokość.
- **Miejsca:** `components/shared/exercises/ExerciseCardHorizontal.tsx:45`, `components/shared/exercises/ExerciseResults.tsx:116`

#### DA-032 · Długie słowo wychodzi poza ekran

- [x] Waga: **wysoka** · sprawdzone: ekran i kod
- **Widoki:** Dziś, Ankieta, Dieta, Szczegóły ćwiczenia, Strefa wiedzy, Nowy artykuł, Edycja artykułu, Artykuł, Mój program, Co nowego
- **Jest:** Tytuł bez łamania rozpycha stronę w poziomie: szczegóły ćwiczenia do 751 px, ankieta 504, artykuł 504, dieta 490, nowości 455, strefa wiedzy 437 (ekran ma 390 px). Nazwa planu wychodzi poza kafel.
- **Powinno być:** `break-words` i `min-w-0`, jak w `TrainerDetail.tsx:194`.
- **Poprawka:** Dodać `break-words` do wspólnego tytułu, `min-w-0` do kart artykułów.
- **Miejsca:** `components/knowledge/ArticleCards.tsx:73, 118`, `components/whats-new/UpdateCard.tsx:118`, `pages/athlete/Diet.tsx:72`, `pages/athlete/ExerciseQuickView.tsx:79`, `pages/athlete/KnowledgeZoneArticle.tsx:213`, `pages/athlete/Survey.tsx:130`, `pages/athlete/WorkoutPlans.tsx:337`

#### DA-033 · Tablet: treść panelu bocznego ucięta

- [x] Waga: **wysoka** · sprawdzone: ekran i kod
- **Widoki:** Ekipa, Wyzwania, Menu, Bieganie, Rower, Panel trenera
- **Jest:** Panel ma ok. 255 px, a mieści pełne ekrany-listy. Menu dalej ma 2 kolumny i ucina etykiety bez wielokropka („Ćwicz”, „Kaloric”). Ucięte są liczby w bieganiu i na rowerze, zakładki Ekipy, kafle panelu trenera i przycisk „Odrzuć”, a okrągły „+” zakrywa „Wyzwij” i „Dodaj jazdę”.
- **Powinno być:** W panelu jedna kolumna i układ dla wąskiego kontenera.
- **Poprawka:** Zapytania o szerokość kontenera (`@container`) zamiast szerokości ekranu, szerszy panel.
- **Miejsca:** `components/layouts/SidePane.tsx:73`, `components/trainer-panel/PanelSections.tsx:50`, `pages/athlete/Challenges.tsx:83`, `pages/athlete/Cycling.tsx:91`, `pages/athlete/Menu.tsx:122`, `pages/athlete/Social.tsx:122`

#### DA-034 · Zakładki stykają się lub nachodzą

- [x] Waga: **wysoka** · sprawdzone: ekran i kod
- **Widoki:** Cele i nagrody, Wykresy, Podopieczny i inne ekrany przez wspólny komponent
- **Jest:** „OSIĄGNIĘCIA NAGRODY” w Celach dzieli 7 px, a zakładki podopiecznego 3–6 px. Przy 320 px nachodzą na siebie o 9–15 px, po niemiecku do 29 px.
- **Powinno być:** Odstęp co najmniej 16 px albo przewijanie w bok.
- **Poprawka:** Przewijana lista zakładek w `TabsList`, bez siatki równych kolumn.
- **Miejsca:** `components/ui/tabs.tsx:31`, `pages/athlete/Goals.tsx:178`, `pages/athlete/Progress.tsx:239`, `pages/athlete/TrainerAthlete.tsx:123`

#### DA-035 · Pasek „Brak połączenia” zasłania treść

- [x] Waga: **wysoka** · sprawdzone: ekran i kod
- **Widoki:** Dziś, Nawyki, Trening
- **Jest:** Pasek jest przypięty nad ekranem i nic go nie odsuwa. Zakrywa licznik tygodnia, „Dodaj nawyk” i listę ćwiczeń w trwającym treningu.
- **Powinno być:** Pasek przesuwa treść w dół.
- **Poprawka:** Dodać wysokość paska do `--app-top` albo wstawić go w układ.
- **Miejsca:** `components/offline-banner.tsx:60`

#### DA-036 · Tytuł wchodzi pod ilustrację

- [x] Waga: **wysoka** · sprawdzone: ekran i kod
- **Widoki:** Logowanie, Rejestracja, Nie pamiętam hasła, Ustawienia
- **Jest:** W potwierdzeniu rejestracji „SPRAWDŹ SKRZYNKĘ” i przy zakładaniu konta przez gościa „ZACHOWAJ…” wchodzą pod ilustrację i tracą ostatnie litery.
- **Powinno być:** Tytuł w całości obok albo nad ilustracją.
- **Poprawka:** Ograniczyć szerokość tytułu lub zmniejszyć krój przy długim słowie.
- **Miejsca:** `components/auth/AuthShell.tsx:31`, `pages/Register.tsx:141`

#### DA-037 · Różny limit wierszy tytułu

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Dieta, Szczegóły ćwiczenia, Cele i nagrody, Profil trenera, Mój program, Szczegóły szablonu
- **Jest:** Pulpit, plany i trening skracają nazwę do 3 wierszy, szczegóły szablonu do 2, lista szablonów do 1. Trener, plan, ankieta i dieta nie mają limitu i potrafią zająć cały ekran.
- **Powinno być:** Jedna zasada, np. 3 wiersze na ekranie szczegółów i 2 na karcie.
- **Poprawka:** Ustalić limity przy wspólnym tytule.
- **Miejsca:** `components/goals/GoalCard.tsx:75`, `pages/athlete/Diet.tsx:72`, `pages/athlete/ExerciseQuickView.tsx:79`, `pages/athlete/TrainerDetail.tsx:194`, `pages/athlete/WorkoutDetail.tsx:113`, `pages/athlete/WorkoutPlans.tsx:337`

#### DA-038 · Liczby w kafelkach ucinane na wąskim ekranie

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Dziś, Dieta, Szczegóły treningu, Kalorie, Podsumowanie, Bieganie, Rower i inne ekrany przez wspólny komponent
- **Jest:** Przy 320 px kafel pokazuje „10 h…” zamiast „10 h 36 min” (rower, podsumowanie, bieganie), a makra „152/300 g” tracą końcówkę. Po niemiecku ucina się „Kohlenhydrate”. Ekran szczegółów treningu ma 352 px szerokości na ekranie 320.
- **Powinno być:** Liczba nigdy nie jest ucinana.
- **Poprawka:** W `StatTile` zmniejszać cyfry albo zawijać jednostkę zamiast `truncate`.
- **Miejsca:** `components/ui/stat.tsx:55`, `pages/athlete/HistoryDetail.tsx:752`

#### DA-039 · „Zapisz” wystaje poza okienko tempa progowego

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Bieg ze Stravy, Szczegóły biegu
- **Jest:** Pole i przycisk w okienku „Tempo progowe” nie mieszczą się w jego szerokości.
- **Powinno być:** Zawartość w granicach okienka.
- **Poprawka:** Pole z `min-w-0`, przycisk w nowym wierszu.
- **Miejsca:** `components/running/PaceDistribution.tsx:66`

#### DA-040 · Stopka zakrywa pole w formularzu nawyku

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Nawyki
- **Jest:** Przyklejona stopka zasłania wybór koloru, a formularz przewija się wewnątrz przewijanego arkusza.
- **Powinno być:** Jedno przewijanie i odstęp na stopkę.
- **Poprawka:** Usunąć `max-h` formularza i dodać dolny odstęp.
- **Miejsca:** `pages/athlete/Habits.tsx:191, 365`

#### DA-041 · Arkusze z ręczną geometrią

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** 20 z 61 ekranów (lista w tabeli pokrycia)
- **Jest:** Domyślny arkusz ma maksymalnie 480 px i odstępy 28/20/20. Kilkanaście nadpisuje szerokość do 512 px, odstępy do 20/20/24 i wysokość w zakresie 82–92. „Zakres podsumowania” i podgląd posta to węższe, pływające okna z zaokrągleniem z każdej strony.
- **Powinno być:** Geometria z `SheetContent` / `DialogContent`.
- **Poprawka:** Usunąć nadpisania; dla wysokich arkuszy dodać jeden wariant `size="full"`.

<details><summary>Miejsca: 26 w 25 plikach</summary>

- `components/challenges/ChallengeSheet.tsx:138`
- `components/cycling/ManualRideSheet.tsx:200`
- `components/dashboard/SummaryRangeDialog.tsx:107`
- `components/intervals/IntervalEditorSheet.tsx:242`
- `components/measurements/AddMeasurementSheet.tsx:179`
- `components/notifications/NotificationBell.tsx:86`
- `components/profile/AccountTypeSection.tsx:159`
- `components/profile/DeleteAccountRow.tsx:97`
- `components/profile/FavoriteGymsSheet.tsx:62`
- `components/profile/PasswordRow.tsx:118`
- `components/running/ImportRunSheet.tsx:107`
- `components/running/ManualRunSheet.tsx:124`
- `components/schedule/EventSheet.tsx:228`
- `components/shared/exercises/ExerciseFilters.tsx:197`
- `components/shared/exercises/ExerciseForm.tsx:215`
- `components/social/DiscoverGrid.tsx:249`
- `components/trainers/TrainerInquirySheet.tsx:70`
- `components/whats-new/WhatsNewHost.tsx:85`
- `components/workout/PlateCalculator.tsx:77`
- `components/workout/PublicPlans.tsx:154, 243`
- `components/workout/WorkoutOverviewSheet.tsx:77`
- `components/workout/start/PlanCards.tsx:166`
- `components/workout/start/TrainingStart.tsx:248`
- `pages/athlete/Habits.tsx:191`
- `pages/athlete/WorkoutPlans.tsx:112`

</details>

#### DA-042 · Cele dotyku poniżej 44 px

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** 19 z 61 ekranów (lista w tabeli pokrycia)
- **Jest:** Wspólne: akcja sekcji 33 px, mały przełącznik 32 px. Lokalne: kratka nawyku 28 px, „Zapamiętaj mnie” 20 px, pole listy zakupów 24 px, minus i plus w serii 20 px szerokości, kosze i menu 32 px, „Co oznaczają strefy?” 16 px, „Dodaj pomiar” 14 px.
- **Powinno być:** Co najmniej 44×44 px (może być niewidoczne pole dookoła).
- **Poprawka:** Poprawić najpierw `SectionAction` i `SegmentedControl`, potem lokalne ikony.

<details><summary>Miejsca: 37 w 23 plikach</summary>

- `components/GymMap.tsx:81, 139`
- `components/chat/ChatPushBanner.tsx:112`
- `components/chat/ConversationList.tsx:350`
- `components/measurements/AddMeasurementSheet.tsx:237`
- `components/measurements/MeasurementHistory.tsx:121`
- `components/profile/ProfileHero.tsx:90`
- `components/profile/ProfileTab.tsx:64, 86`
- `components/profile/SettingsTab.tsx:102`
- `components/shared/exercises/ExerciseCardGrid.tsx:65, 77`
- `components/shared/exercises/ExerciseCardParts.tsx:109, 147`
- `components/ui/section.tsx:63`
- `components/ui/segmented.tsx:32`
- `components/workout/SetInfoSlide.tsx:212, 400, 412, 451`
- `components/workout/WorkoutOverviewSheet.tsx:143`
- `components/workouts/WorkoutCard.tsx:70, 285`
- `pages/Login.tsx:159`
- `pages/athlete/Diet.tsx:98`
- `pages/athlete/Habits.tsx:938, 981`
- `pages/athlete/History.tsx:414`
- `pages/athlete/Log.tsx:1617, 1631, 2047, 2057, 2077`
- `pages/athlete/ProfileEdit.tsx:181`
- `pages/athlete/PublicProfile.tsx:195`
- `pages/athlete/ShoppingList.tsx:32, 45`

</details>

#### DA-043 · Przyciski w dziewięciu wysokościach

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** 26 z 61 ekranów (lista w tabeli pokrycia)
- **Jest:** Są 28, 32, 33, 36, 40, 44, 48, 56 i 64 px. W jednym procesie logowania przycisk ma 56, 52 albo 48 px. Wiele miejsc nadpisuje rozmiar, który i tak jest domyślny (`h-12 w-full text-base`).
- **Powinno być:** Trzy rozmiary `Button`: 40, 48, 56 px.
- **Poprawka:** Usunąć nadpisania i wybierać rozmiar propsem.

<details><summary>Miejsca: 51 w 36 plikach</summary>

- `components/auth/GoogleSignInButton.tsx:76`
- `components/auth/ResendVerification.tsx:35`
- `components/cycling/ManualRideSheet.tsx:305`
- `components/feedback/FeedbackSheet.tsx:101, 138`
- `components/guest-gate.tsx:63`
- `components/intervals/IntervalsSection.tsx:184`
- `components/knowledge/RecipeCard.tsx:66`
- `components/measurements/AddMeasurementSheet.tsx:295`
- `components/nutrition/AddFoodDialog.tsx:499, 956, 1227`
- `components/nutrition/AddRecipeSheet.tsx:214`
- `components/nutrition/FoodPhotoView.tsx:320`
- `components/nutrition/GoalSheet.tsx:438`
- `components/nutrition/ReadyMeals.tsx:361, 368`
- `components/nutrition/SaveMealSheet.tsx:119`
- `components/profile/AccountTypeSection.tsx:190, 195`
- `components/profile/DeleteAccountRow.tsx:131`
- `components/profile/HealthIntegrationsSection.tsx:167`
- `components/profile/IntegrationsSection.tsx:183, 196`
- `components/profile/PasswordRow.tsx:130, 171`
- `components/running/ImportRunSheet.tsx:158, 167`
- `components/running/ManualRunSheet.tsx:207`
- `components/schedule/EventSheet.tsx:69, 111, 127, 178, 200, 216`
- `components/social/NicknameSetup.tsx:212`
- `components/trainers/TrainerInquirySheet.tsx:81, 128`
- `components/workout/ExercisePreviewPager.tsx:140`
- `components/workout/RestTimerSlide.tsx:287`
- `components/workout/SetInfoSlide.tsx:582`
- `pages/ForgotPassword.tsx:86`
- `pages/Login.tsx:185`
- `pages/Register.tsx:329`
- `pages/athlete/IntervalSession.tsx:681`
- `pages/athlete/KnowledgeZoneArticle.tsx:388`
- `pages/athlete/RunRecord.tsx:421`
- `pages/athlete/Survey.tsx:230`
- `pages/athlete/WorkoutDetail.tsx:138`
- `pages/athlete/WorkoutPlans.tsx:141, 722`

</details>

#### DA-044 · Przyciski pustej zakładki „Moje” wychodzą poza ekran

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Szablony treningów
- **Jest:** W Szablonach, gdy nie ma własnych, dwa przyciski obok siebie są szersze niż ekran 390 px: pierwszy dotyka lewej krawędzi, drugi jest ucięty z prawej. Rząd jest wyśrodkowany, a ikona, tytuł i opis nad nim stoją przy lewym marginesie.
- **Powinno być:** Akcje pustego stanu mieszczą się w marginesach `.page` i stoją w tej samej osi co tekst.
- **Poprawka:** Dodać `flex-wrap` i wyrównanie do lewej albo zostawić jeden przycisk.
- **Miejsca:** `pages/athlete/Workouts.tsx:473`

#### DA-045 · Metadane szablonu łamią się w widoku listy

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Szablony treningów
- **Jest:** Na liście szablonów „45 min” dzieli się na dwa wiersze, a plakietka „Mój” wchodzi na przycisk startu. W widoku siatki te same dane stoją w jednym wierszu.
- **Powinno być:** Wiersz metadanych się nie łamie; nadmiar jest ucinany albo przenoszony niżej.
- **Poprawka:** Dodać `whitespace-nowrap`, a plakietkę „Mój” przenieść na miniaturę, jak w siatce.
- **Miejsca:** `components/workouts/WorkoutCard.tsx:359, 367, 369`

#### DA-046 · Dymek samouczka wychodzi poza ekran

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Co nowego, Ty
- **Jest:** Gdy wskazany element jest wyższy niż ekran, dymek ląduje pod dolną krawędzią: w „Nowościach” nie widać przycisku, a w kroku „Podsumowanie” na ekranie „Ty” jest ucięty w połowie (390×844). Przy elementach na całą szerokość dymek wystaje 4 px za lewą krawędź, przy pozostałych ma margines.
- **Powinno być:** Dymek w całości na ekranie, z marginesem 16 px z każdej strony.
- **Poprawka:** Dla wysokich elementów ustawić dymek na środku albo nad dolną nawigacją; dodać stały margines od krawędzi.
- **Miejsca:** `lib/tours/engine.ts:96, 131`

#### DA-047 · Brak odstępu w formularzu celu

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Cele i nagrody
- **Jest:** Lista ćwiczeń styka się z etykietą „Jaki ciężar…”.
- **Powinno być:** `space-y` jak między innymi polami.
- **Poprawka:** Dodać odstęp.
- **Miejsca:** `components/goals/GoalFormSheet.tsx:72`

#### DA-048 · Promienie poza skalą

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** 18 z 61 ekranów (lista w tabeli pokrycia)
- **Jest:** `rounded-[18px]` na liście wariantów i `2rem` w wyzwaniu nie należą do skali 4/6/8/12/16. Dla tej samej roli (zdjęcie w karcie, kafel statystyki, pole w arkuszu) używane są na zmianę `rounded-md`, `rounded-xl` i `rounded-2xl`.
- **Powinno być:** Kafel 12 px, pole i przycisk 6 px, arkusz 16 px.
- **Poprawka:** Przypisać promień do roli i poprawić odstępstwa.
- **Miejsca:** `components/challenges/ActiveChallenges.tsx:83`, `components/cycling/ManualRideSheet.tsx:179`, `components/dashboard/HydrationToday.tsx:24`, `components/dashboard/NutritionToday.tsx:25`, `components/nutrition/FoodParts.tsx:213`, `components/nutrition/SaveMealSheet.tsx:105`, `components/running/ManualRunSheet.tsx:108`, `components/social/AthleteProfileSections.tsx:412`, `components/social/EditPostDialog.tsx:103`, `components/workout/ExerciseVariantsToggle.tsx:108, 118`, `pages/athlete/ChallengeDetail.tsx:76, 337`, `pages/athlete/TrainerDetail.tsx:273`

#### DA-049 · Zawartość przyklejona do krawędzi ekranu

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Profil trenera, Szablony treningów, Szczegóły szablonu
- **Jest:** Opinie i galeria trenera oraz pasek dni w „Zaplanuj trening” zaczynają się na samej krawędzi, bez marginesu strony.
- **Powinno być:** Pierwszy element na linii marginesu `.page`.
- **Poprawka:** Dodać `px` i `scroll-padding` do przewijanych list.
- **Miejsca:** `components/trainers/TrainerGallery.tsx:26`, `components/trainers/TrainerReviews.tsx:95`, `components/workouts/ScheduleWorkoutDialog.tsx:180`

#### DA-050 · Drobne przesunięcia układu

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Ankieta, Artykuł, Bieganie, Edycja profilu
- **Jest:** Etykieta „Waga” jest 6 px wyżej niż „Wzrost”, trzeci przycisk w bieganiu spada sam do nowego wiersza, legenda pytania w ankiecie nachodzi na krawędź kafla, a artykuł zmienia margines z 16 na 20 px w połowie strony.
- **Powinno być:** Wspólna siatka i marginesy `.page`.
- **Poprawka:** Poprawić każde miejsce osobno.
- **Miejsca:** `pages/athlete/KnowledgeZoneArticle.tsx:208, 286`, `pages/athlete/ProfileEdit.tsx:358, 367`, `pages/athlete/Running.tsx:218, 226, 236`, `pages/athlete/Survey.tsx:200`

### Komponenty

#### DA-051 · Dwa edytory tego samego szablonu

- [x] Waga: **wysoka** · sprawdzone: ekran i kod
- **Widoki:** Szczegóły treningu, Szablony trenera, Nowy szablon, Edycja szablonu
- **Jest:** Szablon otwarty z `/athlete/templates` edytuje stary formularz (karty, listy wyboru, „Seria ćwiczeń”, „Ćwiczenie #1”, pola 32 px, wąski przycisk po prawej), a ten sam szablon z `/athlete/workouts/:id/edit` nowy edytor. Usunięcie ćwiczenia ma potwierdzenie tylko w nowym.
- **Powinno być:** Jeden edytor.
- **Poprawka:** Podłączyć w szablonach nowy edytor, a formularz planu przepisać na te same komponenty.
- **Miejsca:** `components/admin/plan-form.tsx:112, 164, 224, 244`, `components/admin/workout-form.tsx:141, 204, 321, 338, 390`, `components/workouts/editor/WorkoutEditorForm.tsx:150`, `pages/athlete/Templates.tsx:129, 141, 153, 165`

#### DA-052 · Lista pyta o RIR, karuzela o RPE

- [x] Waga: **wysoka** · sprawdzone: ekran i kod
- **Widoki:** Szczegóły treningu, Trening
- **Jest:** W widoku listy wybiera się zapas powtórzeń 0–4 w okienku, w karuzeli wysiłek 6–10 na chipach. To ta sama informacja w odwrotnych skalach, a widok zmienia się jednym przyciskiem w trakcie treningu.
- **Powinno być:** Jedna skala i jedna kontrolka.
- **Poprawka:** Wybrać RIR albo RPE i użyć tego samego pola w obu widokach.
- **Miejsca:** `components/workout/RpeSelector.tsx:59`, `pages/athlete/Log.tsx:1505, 1512, 1548`

#### DA-053 · Ta sama sesja z trenerem ma dwa statusy

- [x] Waga: **wysoka** · sprawdzone: ekran i kod
- **Widoki:** Dziś, Historia i kalendarz, Podopieczny
- **Jest:** Pierwszy arkusz zna tylko „Potwierdzona” i „Czeka na potwierdzenie”, więc sesja ukończona i odwołana też „czeka na potwierdzenie”. Drugi arkusz pokazuje „Ukończona”. Oba mają te same dane w innym układzie. Trener widzi przy własnej sesji „Trener: …” i „Potwierdź udział”.
- **Powinno być:** Jeden arkusz sesji, wszystkie statusy, widok zależny od roli.
- **Poprawka:** Scalić arkusze; przekazać prawdziwą rolę zamiast `isTrainer={false}`.
- **Miejsca:** `components/schedule/EventSheet.tsx:165`, `components/schedule/SessionDetailsDialog.tsx:186`, `pages/athlete/History.tsx:550`

#### DA-054 · Zaznaczony kafel na osiem sposobów

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** 16 z 61 ekranów (lista w tabeli pokrycia)
- **Jest:** Ramka `primary`, biała ramka z ptaszkiem, kremowy kafel, prostokąt bez zaokrągleń, pierścień z kółkiem, złota ramka na zdjęciu, kropka radiowa z kreską po lewej i podkreślenie.
- **Powinno być:** Jeden wzór wybranej karty.
- **Poprawka:** Komponent `ChoiceCard` w `components/ui`.
- **Miejsca:** `components/nutrition/FoodParts.tsx:64`, `components/nutrition/GoalSheet.tsx:61`, `components/onboarding/steps/TrainingLevelStep.tsx:84`, `components/pet/PetAdoption.tsx:81`, `components/pet/PetShelf.tsx:86`, `components/profile/FavoriteGymsSheet.tsx:93`, `components/pushups/PushupsSettingsSheet.tsx:128`, `components/running/AdvancedGoalBuilder.tsx:224`, `components/shared/exercises/ExerciseForm.tsx:296`, `components/workout/PlateCalculator.tsx:95`, `components/workouts/ScheduleWorkoutDialog.tsx:180`, `pages/athlete/IntervalSession.tsx:653`, `pages/athlete/ProfileEdit.tsx:395`, `pages/athlete/PushupsSession.tsx:89`, `pages/athlete/Survey.tsx:200`

#### DA-055 · Minus i plus w sześciu wersjach

- [ ] Waga: **średnia** · sprawdzone: ekran i kod
- **Stan (2.01.2027):** wszędzie jest `Stepper`, poza zwartą wersją w tabeli serii i przy czasie przerwy w `pages/athlete/Log.tsx`, gdzie pełny się nie mieści.
- **Widoki:** 12 z 61 ekranów (lista w tabeli pokrycia)
- **Jest:** `Stepper` jest gotowy, a mimo to przyciski są okrągłe z ramką, okrągłe wypełnione, kwadratowe z ramką i kwadratowe wypełnione. W treningu jest lokalny komponent o tej samej nazwie.
- **Powinno być:** `components/ui/stepper.tsx`.
- **Poprawka:** Dodać do `Stepper` wariant z dużą liczbą i usunąć kopie.
- **Miejsca:** `components/hydration/DrinkSheet.tsx:91`, `components/intervals/IntervalEditorSheet.tsx:47`, `components/measurements/AddMeasurementSheet.tsx:191`, `components/nutrition/FoodParts.tsx:292, 359, 402`, `components/nutrition/GoalSheet.tsx:247`, `components/quick-add-sheet.tsx:370`, `components/workout/PublicPlans.tsx:166`, `components/workout/SetActionsSheet.tsx:382`, `components/workout/SetInfoSlide.tsx:494`, `pages/athlete/Habits.tsx:267`, `pages/athlete/Log.tsx:1573, 2077`

#### DA-056 · Ten sam przełącznik w trzech komponentach

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** 17 z 61 ekranów (lista w tabeli pokrycia)
- **Jest:** Okres zmienia się zakładkami (Podsumowanie), chipami (Wykresy, Zdrowie, Pomiary) albo `SegmentedControl` (Nawyki, Bieganie, Nawodnienie). Do tego dochodzą ręczne listy zakładek i grupy radiowe z podkreśleniem.
- **Powinno być:** Zakładki dla treści, `SegmentedControl` dla 2–4 opcji, chipy dla filtrów.
- **Poprawka:** Zapisać zasadę w `globals.css` i podmienić wyjątki.
- **Miejsca:** `components/auth/AuthShell.tsx:75`, `components/measurements/ProgressChart.tsx:17`, `components/nutrition/FoodParts.tsx:64`, `components/shared/exercises/ExerciseForm.tsx:361`, `components/social/OpenGymStatsSections.tsx:353`, `pages/athlete/Diet.tsx:278`, `pages/athlete/IntervalSession.tsx:653`, `pages/athlete/Progress.tsx:191`, `pages/athlete/PushupsSession.tsx:89`, `pages/athlete/Recap.tsx:66`, `pages/athlete/Survey.tsx:200`

#### DA-057 · Paski postępu rysowane ręcznie

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Dziś, Profil innej osoby, Wyzwania, Szczegóły wyzwania, Dieta, Bieganie, Bieg ze Stravy, Szczegóły biegu, Ty
- **Jest:** Osobne paski o wysokości 6–10 px i różnych kolorach toru.
- **Powinno być:** `Progress`.
- **Poprawka:** Użyć `Progress` z kolorem wypełnienia.
- **Miejsca:** `components/challenges/challenge-ui.tsx:84, 139, 165`, `components/dashboard/NutritionToday.tsx:67`, `components/diet/DietParts.tsx:218`, `components/profile/ProfileTab.tsx:71`, `components/running/PaceDistribution.tsx:127`, `components/running/RunDetailSections.tsx:253`, `components/social/OpenGymStatBars.tsx:76`

#### DA-058 · Kopie `Stat`

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** 11 z 61 ekranów (lista w tabeli pokrycia)
- **Jest:** Lokalne wersje pary etykieta + liczba różnią się rozmiarem (18–30 px), krojem i odstępem.
- **Powinno być:** `Stat`, `StatTile`, `StatRow`.
- **Poprawka:** Zastąpić wspólnym komponentem.
- **Miejsca:** `components/cycling/RideHero.tsx:38`, `components/health/HealthActivityCard.tsx:128`, `components/health/HealthRecoveryCard.tsx:49`, `components/health/health-ui.tsx:115`, `components/history/HistoryRow.tsx:36, 47`, `components/pet/PetCard.tsx:29`, `components/pet/PetNeeds.tsx:12`, `components/running/ImportRunSheet.tsx:142`, `components/running/RunDetailSections.tsx:39`, `pages/athlete/Cycling.tsx:49`, `pages/athlete/Dashboard.tsx:122`, `pages/athlete/Diet.tsx:76`, `pages/athlete/Running.tsx:66`

#### DA-059 · Przyciski budowane poza `Button`

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Dziś, Dieta, Trening, Kalorie, Bieganie, Co nowego, Ty, Szablony treningów
- **Jest:** Przezroczysty przycisk na zdjęciu skopiowano cztery razy, a pigułki z akcją mają wysokość 28–40 px. Pełne przyciski w kilku miejscach są zwykłym `<button>` z własnymi klasami.
- **Powinno być:** `Button`, dla zdjęć jeden wariant „na zdjęciu”.
- **Poprawka:** Dodać wariant `onPhoto` do `Button`.

<details><summary>Miejsca: 18 w 13 plikach</summary>

- `components/dashboard/DashboardPromos.tsx:167`
- `components/dashboard/NutritionToday.tsx:56`
- `components/diet/DietParts.tsx:185, 312`
- `components/notifications/NotificationBell.tsx:185`
- `components/nutrition/DayBalance.tsx:97`
- `components/nutrition/MealSection.tsx:83`
- `components/profile/ProfileHero.tsx:152, 164`
- `components/quick-add-sheet.tsx:242, 289`
- `components/whats-new/UpdateCard.tsx:43`
- `components/workout/TemplateCards.tsx:246`
- `components/workout/start/PlanCards.tsx:244`
- `pages/athlete/Diet.tsx:98`
- `pages/athlete/Running.tsx:218, 226, 236`

</details>

#### DA-060 · Akcja przy nagłówku sekcji bez `SectionAction`

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Dziś, Cele i nagrody, Historia i kalendarz, Trening, Kalorie, Bieganie, Profil trenera, Lista zakupów
- **Jest:** „+ Nowy cel”, „Usuń kupione”, „Edytuj”, „Wszystkie sesje” i „Wszystkie” w dodawaniu jedzenia to tekst w kolorze `primary` albo `volt`, bez strzałki i w innym rozmiarze.
- **Powinno być:** `SectionAction`.
- **Poprawka:** Podmienić na `SectionAction`.
- **Miejsca:** `components/challenges/ActiveChallenges.tsx:98`, `components/intervals/IntervalsSection.tsx:122, 297`, `components/notifications/NotificationBell.tsx:113`, `components/nutrition/AddFoodDialog.tsx:600, 658, 743`, `components/trainers/TrainerProfileSections.tsx:79, 132`, `pages/athlete/Goals.tsx:37`, `pages/athlete/History.tsx:382`, `pages/athlete/ShoppingList.tsx:152`

#### DA-061 · Kolejność przycisków w stopce się odwraca

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Ekipa, Ćwiczenia, Nawyki, Szczegóły treningu, Podsumowanie, Sesja interwałów, Ty, Nowy szablon
- **Jest:** Post: „Anuluj” po lewej, akcja po prawej. Ćwiczenie: akcja po lewej, „Anuluj” po prawej. Nawyk i zakres podsumowania: „Anuluj” nad akcją. Potwierdzenia: akcja na górze. Zakończenie interwałów: akcja na samym dole. Większość arkuszy nie ma „Anuluj” wcale.
- **Powinno być:** Jedna kolejność: akcja na górze (lub po prawej), „Anuluj” pod nią (lub po lewej).
- **Poprawka:** Ustawić kolejność w `DialogFooter` i usunąć lokalne układy.
- **Miejsca:** `components/dashboard/SummaryRangeDialog.tsx:107`, `components/profile/AvatarUploadDialog.tsx:266, 274`, `components/shared/ShareStoryDialog.tsx:116`, `components/shared/exercises/ExerciseForm.tsx:458`, `components/social/CreatePostDialog.tsx:247`, `components/social/EditPostDialog.tsx:145`, `components/workout/UnsavedChangesDialog.tsx:29`, `pages/athlete/Habits.tsx:397`, `pages/athlete/IntervalSession.tsx:801`

#### DA-062 · Potwierdzenia z pominięciem `ConfirmDialog`

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Wstęp, Cele i nagrody, Kalorie, Sesja interwałów, Ustawienia
- **Jest:** Usunięcie własnego posiłku to dwukrotne dotknięcie tego samego przycisku. Odbiór nagrody, pominięcie wstępu, koniec interwałów i zmiana typu konta mają własne okna.
- **Powinno być:** `ConfirmDialog`, także z trzecią opcją.
- **Poprawka:** Rozszerzyć `ConfirmDialog` o dodatkowy przycisk.
- **Miejsca:** `components/gamification/RewardsGrid.tsx:197`, `components/nutrition/ReadyMeals.tsx:347, 355`, `components/onboarding/SkipOnboardingDialog.tsx:32`, `components/profile/AccountTypeSection.tsx:202`, `components/workout/WorkoutTimeLimitPrompt.tsx:140`, `pages/athlete/IntervalSession.tsx:543, 801`

#### DA-063 · Trwający trening wygląda na cztery sposoby

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Dziś, Trening, Nagrywanie biegu, Szablony treningów, Szczegóły szablonu
- **Jest:** Zdjęcie z przyciskiem na pulpicie, pełny pasek `primary` na dole, kafel z pulsowaniem w szablonach i pełna karta w szczegółach. Przerwane interwały i bieg mają jeszcze inne banery.
- **Powinno być:** Jeden pasek aktywnej sesji dla siłowni, biegu, pompek i interwałów.
- **Poprawka:** Zostawić pasek na dole, a na ekranach tylko zmienić etykietę przycisku.
- **Miejsca:** `components/dashboard/TodayHero.tsx:135`, `components/intervals/IntervalsSection.tsx:220`, `components/workout/ActiveWorkoutWidget.tsx:79`, `pages/athlete/RunRecord.tsx:348`, `pages/athlete/WorkoutDetail.tsx:106`, `pages/athlete/Workouts.tsx:261`

#### DA-064 · Przerwa między seriami w czterech wersjach

- [ ] Waga: **średnia** · sprawdzone: ekran i kod
- **Stan (2.01.2027):** karuzela i pompki mają wspólny `RestRing`; niski pasek w liście serii (`pages/athlete/Log.tsx`) i ekran interwałów zostały osobne.
- **Widoki:** Trening, Nagrywanie biegu, Sesja pompek, Sesja interwałów
- **Jest:** Lista ma pasek `primary` z „1:29”, karuzela pierścień z „01:29” i limonkową poświatą, pompki własny pierścień, interwały kolor wyniku. Różnią się też przyciski pauzy i pominięcia.
- **Powinno być:** Jeden komponent przerwy i jeden kolor.
- **Poprawka:** Wydzielić wspólny `RestRing`.
- **Miejsca:** `components/intervals/IntervalsSection.tsx:60`, `components/workout/RestTimerSlide.tsx:117, 138`, `pages/athlete/IntervalSession.tsx:713`, `pages/athlete/Log.tsx:229, 1284`, `pages/athlete/PushupsSession.tsx:622`

#### DA-065 · Start aktywności w trzech wzorach

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Wyzwania, Trening, Bieganie, Rower
- **Jest:** Bieganie: zdjęcie na całą szerokość i kwadratowy przycisk. Rower i wyzwania: pełny kolorowy kafel z kółkiem. Trening: kafle ze zdjęciem.
- **Powinno być:** Jeden wzór startu dla siłowni, biegu i roweru.
- **Poprawka:** Wybrać zdjęcie z przyciskiem `primary`.
- **Miejsca:** `components/workout/start/TrainingStart.tsx:39`, `pages/athlete/Challenges.tsx:83`, `pages/athlete/Cycling.tsx:91`, `pages/athlete/Running.tsx:203`

#### DA-066 · Lista ćwiczeń treningu w trzech układach

- [ ] Waga: **średnia** · sprawdzone: ekran i kod
- **Stan (2.01.2027):** szczegóły i kalendarz mają wspólną listę; podgląd przed startem (`WorkoutPreviewSheet.tsx`) i edytor zostały osobne.
- **Widoki:** Historia i kalendarz, Szczegóły treningu, Trening, Podopieczny, Mój program, Nowy szablon, Edycja szablonu
- **Jest:** Ten sam trening to kafle z kursywą (dzień planu), lista na liniach z numerem (podgląd) i kafle z numerem w kwadracie (kalendarz).
- **Powinno być:** Jeden komponent listy ćwiczeń.
- **Poprawka:** Użyć `WorkoutExerciseList` wszędzie.
- **Miejsca:** `components/schedule/WorkoutExerciseList.tsx:77`, `components/workout/start/WorkoutPreviewSheet.tsx:23`, `components/workouts/editor/ExerciseSeriesItem.tsx:191`, `pages/athlete/WorkoutPlans.tsx:112`

#### DA-067 · Plan treningowy pokazany czterema kartami

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Dziś, Trening, Plany, Mój program, Szablony treningów
- **Jest:** Zdjęcie z `font-poster` (Trening, Plany), pełny kafel `primary` (Mój program), wiersz (pulpit) i karta bez zdjęcia (archiwum). Nazwa planu ma 4 rozmiary.
- **Powinno być:** Jedna karta planu w dwóch rozmiarach.
- **Poprawka:** Użyć `PlanCoverCard` także w „Moim programie”.
- **Miejsca:** `components/workout/TemplateCards.tsx:144`, `components/workout/start/PlanCards.tsx:166`, `pages/athlete/Dashboard.tsx:491`, `pages/athlete/WorkoutPlans.tsx:334, 388, 447, 715`

#### DA-068 · Karta polecanego trenera w dwóch układach

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Czat, Znajdź trenera
- **Jest:** W czacie i w „Znajdź trenera” ta sama karta ma inne przyciski, pigułki i awatar. Na zwykłej karcie trenera są dwa przyciski prowadzące do tego samego czatu.
- **Powinno być:** Jedna karta, jeden przycisk czatu.
- **Poprawka:** Wydzielić wspólny komponent, usunąć drugi przycisk.
- **Miejsca:** `components/chat/ConversationList.tsx:253, 343`, `pages/athlete/Trainers.tsx:93, 165, 298, 331`

#### DA-069 · Podsumowanie treningu i biegu to dwa różne okna

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Szczegóły treningu, Szczegóły biegu
- **Jest:** Inny rozmiar awatara, podpis i błąd. Dla treningu błąd można ponowić, dla biegu nie.
- **Powinno być:** Jeden `CoachSummaryDialog`.
- **Poprawka:** Użyć go także dla biegu.
- **Miejsca:** `components/workout/CoachSummaryDialog.tsx:64`, `pages/athlete/RunDetail.tsx:266, 271, 282`

#### DA-070 · Wykresy mają różne osie i podpowiedzi

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Profil innej osoby, Ćwiczenia, Trening, Pomiary, Wykresy, Pompki, Szablony treningów
- **Jest:** Oś objętości pokazuje „10k”, profil „14,0 t”, postęp ćwiczenia ma grubszą linię i własną siatkę, a etykiety osi w pompkach zachodzą na siebie.
- **Powinno być:** `ChartContainer` z jednym formatem osi.
- **Poprawka:** Wspólny formatter osi i `ChartTooltipBox`.
- **Miejsca:** `components/measurements/ProgressChart.tsx:104`, `components/pushups/PushupsCharts.tsx:109`, `components/shared/exercises/ProgressDialog.tsx:131`, `components/social/OpenGymStatBars.tsx:392`, `pages/athlete/Progress.tsx:280`

#### DA-071 · Wybór daty i godziny w czterech wersjach

- [ ] Waga: **średnia** · sprawdzone: ekran i kod
- **Stan (2.01.2027):** pola są wspólne; data urodzenia w onboardingu nadal ma trzy listy (dzień, miesiąc, rok), a w profilu jedno pole.
- **Widoki:** Wstęp, Bieganie, Ty, Edycja profilu, Szablony treningów, Szczegóły szablonu
- **Jest:** Natywne pole (bieg, pomiar, profil), trzy listy wyboru (wstęp), własny pasek dni i dwa pola godziny („Zaplanuj trening”) oraz lista zakresów z natywnymi datami.
- **Powinno być:** Jedno pole daty i jedno pole godziny.
- **Poprawka:** Ustalić natywne pole jako wzór.
- **Miejsca:** `components/dashboard/SummaryRangeDialog.tsx:107`, `components/onboarding/steps/BirthDateStep.tsx:50, 137`, `components/running/ManualRunSheet.tsx:186`, `components/workouts/ScheduleWorkoutDialog.tsx:180, 208`, `pages/athlete/ProfileEdit.tsx:327`

#### DA-072 · Ekrany w starym wyglądzie shadcn

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Dziś, Cele i nagrody, Historia i kalendarz, Szablony trenera, Podopieczny
- **Jest:** Ranking, nagrody, formularze szablonów i okno sesji zostały przy `Card` z cieniem, „Etykieta:” z dwukropkiem i wąskich przyciskach.
- **Powinno być:** Wygląd „Magazynu”.
- **Poprawka:** Przepisać na `SectionHeader`, wiersze i `Button`.
- **Miejsca:** `components/admin/plan-form.tsx:112`, `components/admin/workout-form.tsx:141`, `components/gamification/LeaderboardCard.tsx:72, 107, 142`, `components/gamification/RewardsGrid.tsx:110, 129, 142, 159`, `components/schedule/SessionDetailsDialog.tsx:186`

#### DA-073 · Góra ekranu szczegółów w pięciu układach

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Profil innej osoby, Dieta, Szczegóły treningu, Bieg ze Stravy, Szczegóły biegu, Szczegóły jazdy, Profil trenera, Podopieczny, Mój program, Szczegóły szablonu
- **Jest:** Zdjęcie na całą szerokość (trener, bieg, jazda, „Ty”), pełny kafel `primary` (szablon, „Mój program”), karta bez zdjęcia (dieta, historia treningu), wyśrodkowany awatar (profil innej osoby) i zwykły wiersz z awatarem (podopieczny).
- **Powinno być:** Dwa układy: ze zdjęciem i bez.
- **Poprawka:** Zacząć od profilu innej osoby i szczegółów treningu: dać im zdjęcie, jak w „Ty” i w biegu.
- **Miejsca:** `components/cycling/RideHero.tsx:38`, `components/running/RunDetailSections.tsx:73`, `pages/athlete/Diet.tsx:66`, `pages/athlete/HistoryDetail.tsx:381`, `pages/athlete/PublicProfile.tsx:147`, `pages/athlete/TrainerAthlete.tsx:90`, `pages/athlete/TrainerDetail.tsx:194`, `pages/athlete/WorkoutDetail.tsx:106`, `pages/athlete/WorkoutPlans.tsx:334`

#### DA-074 · Szczegóły wyzwania mają własny język graficzny

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Szczegóły wyzwania
- **Jest:** Kursywa 6,5 rem, pochylone elementy, zaokrąglony dół zdjęcia 2 rem, pulsująca poświata i kafle z kolorową lewą krawędzią nie występują na żadnym innym ekranie.
- **Powinno być:** `PhotoBackdrop`, `font-poster`, `StatTile`.
- **Poprawka:** Zostawić tor wyścigu, a resztę przepisać na wspólne elementy.
- **Miejsca:** `pages/athlete/ChallengeDetail.tsx:148, 337, 425, 474, 570, 572`

#### DA-075 · Szybkie wartości bez `Chip`

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Dieta, Nawodnienie, Artykuł, Trening, Kalorie
- **Jest:** Porcje wody, gramy, kalorie „+100”, minuty i gryf mają prostokąty z ramką, bez ramki, segmenty albo chipy.
- **Powinno być:** `Chip` / `ChipRow`.
- **Poprawka:** Zamienić na `Chip`.
- **Miejsca:** `components/hydration/DrinkSheet.tsx:91`, `components/nutrition/AddFoodDialog.tsx:1187`, `components/nutrition/FoodParts.tsx:307, 376, 420`, `components/nutrition/GoalSheet.tsx:61`, `components/workout/PlateCalculator.tsx:95`

#### DA-076 · Plakietki i pigułki składane ręcznie

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** 18 z 61 ekranów (lista w tabeli pokrycia)
- **Jest:** Znaczek „Strava” ma dwa rozmiary i kształty, a statusy, kategorie i „Rekord” są raz okrągłe, raz prostokątne.
- **Powinno być:** `Badge` lub `Pill`.
- **Poprawka:** Zamienić; „Mój” w szablonach ujednolicić w obu widokach listy.

<details><summary>Miejsca: 21 w 13 plikach</summary>

- `components/cycling/RideHero.tsx:38`
- `components/diet/RecipeShelf.tsx:32`
- `components/goals/GoalCard.tsx:89`
- `components/history/HistoryRow.tsx:144`
- `components/knowledge/ArticleCards.tsx:20`
- `components/pet/PetCard.tsx:142`
- `components/running/RunHistoryList.tsx:27`
- `components/workout/start/PlanWeekDays.tsx:111`
- `components/workouts/WorkoutCard.tsx:204, 223, 255, 369`
- `pages/athlete/HistoryDetail.tsx:547, 668`
- `pages/athlete/RunDetailStrava.tsx:250`
- `pages/athlete/Shop.tsx:87, 94`
- `pages/athlete/Trainers.tsx:50, 62, 81, 138`

</details>

#### DA-077 · Własne pola zamiast `Input` i `SearchField`

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Wstęp, Czat, Szczegóły treningu, Wykresy, Nowy szablon, Edycja szablonu i inne ekrany przez wspólny komponent
- **Jest:** Wyszukiwarka ma pole 42 px z ramką, czat pole z innym promieniem i fokusem, edytor serii pola 44 px, a wybór partii mięśni pole z ramką i bez tła.
- **Powinno być:** `Input`, `SearchField`.
- **Poprawka:** Użyć wspólnych pól.
- **Miejsca:** `components/chat/MessageInput.tsx:137`, `components/onboarding/steps/BirthDateStep.tsx:50`, `components/search/AppSearch.tsx:138`, `components/ui/multi-select.tsx:58`, `components/workouts/editor/ExerciseSeriesItem.tsx:72, 307`, `pages/athlete/Progress.tsx:321`

#### DA-078 · Doładowanie listy w siedmiu wersjach

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** 14 z 61 ekranów (lista w tabeli pokrycia)
- **Jest:** „Pokaż więcej”, „Pokaż starsze”, „Pokaż starsze (n)” i „Pokaż wszystkie” jako przycisk z ramką, szary, pigułka albo sam tekst.
- **Powinno być:** `Button variant="outline"` na całą szerokość i jedna etykieta.
- **Poprawka:** Wspólny przycisk `LoadMore`.

<details><summary>Miejsca: 17 w 14 plikach</summary>

- `components/measurements/MeasurementHistory.tsx:139`
- `components/notifications/NotificationBell.tsx:154, 188`
- `components/nutrition/AddFoodDialog.tsx:641`
- `components/pushups/PushupsHistory.tsx:238`
- `components/running/RunDetailSections.tsx:268`
- `components/running/RunHistoryList.tsx:122`
- `components/shared/KnowledgeZoneView.tsx:169`
- `components/social/DiscoverGrid.tsx:159, 242`
- `components/social/OpenGymStatsSections.tsx:390`
- `components/trainer-panel/AthleteWorkoutsTab.tsx:81`
- `components/workout/start/TrainingStart.tsx:282, 288`
- `pages/athlete/Cycling.tsx:157`
- `pages/athlete/History.tsx:531`
- `pages/athlete/KnowledgeZoneManage.tsx:256`

</details>

#### DA-079 · Komunikaty błędu w ramkach składanych ręcznie

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Logowanie, Cele i nagrody, Trening, Kalorie, Pomiary, Plany, Mój program, Ustawienia
- **Jest:** Czerwone pola `bg-destructive/10` różnią się promieniem, ramką i ikoną, choć istnieje `Alert`.
- **Powinno być:** `Alert variant="destructive"`.
- **Poprawka:** Zamienić na `Alert`.
- **Miejsca:** `components/goals/GoalFormSheet.tsx:300`, `components/goals/TrophyGallery.tsx:162`, `components/measurements/AddMeasurementSheet.tsx:290`, `components/nutrition/AddFoodDialog.tsx:1057`, `components/nutrition/FoodPhotoView.tsx:162`, `components/profile/DeleteAccountRow.tsx:107`, `components/workout/PublicPlans.tsx:193`, `components/workout/SetInfoSlide.tsx:138, 484`, `pages/Login.tsx:174`

#### DA-080 · Rozwijane sekcje na cztery sposoby

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Dieta, Szczegóły treningu, Kalorie, Pomiary, Bieg ze Stravy, Szczegóły biegu, Nowy szablon, Edycja szablonu
- **Jest:** `Accordion`, własne przyciski ze stanem, `Collapsible` i natywne `<details>` ze znakiem „›”.
- **Powinno być:** `Accordion`.
- **Poprawka:** Przejść na `Accordion`.
- **Miejsca:** `components/diet/DietParts.tsx:299`, `components/measurements/AddMeasurementSheet.tsx:219`, `components/nutrition/GoalSheet.tsx:325`, `components/nutrition/ReadyMeals.tsx:326`, `components/running/PaceDistribution.tsx:142`, `components/workouts/editor/ExerciseSeriesItem.tsx:384`, `components/workouts/editor/WorkoutEditorForm.tsx:154`

#### DA-081 · Kafelek ikony w czterech wersjach

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Ekipa, Profil innej osoby, Osiągnięcia w profilu, Cele i nagrody, Menu, Podopieczny
- **Jest:** Kwadrat z ramką, barwne tło, sama ikona i szary kafel 32–44 px.
- **Powinno być:** Jeden `IconTile`.
- **Poprawka:** Przenieść `IconTile` do `components/ui`.
- **Miejsca:** `components/challenges/ChallengesBanner.tsx:50`, `components/goals/GoalCard.tsx:84`, `components/quick-add-sheet.tsx:156`, `components/rewards/AchievementTracks.tsx:35`, `components/search/menu-ui.tsx:21`, `components/social/AthleteProfileSections.tsx:310`

#### DA-082 · Dwa znaki powrotu

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Osiągnięcia w profilu, Dieta, Szczegóły treningu, Artykuł, Trening, Kalorie, Szablony trenera, Nowy szablon, Edycja szablonu
- **Jest:** Nagłówek aplikacji ma „‹”, a widoki w arkuszach raz „‹”, raz „←”. Ekran treningu i osiągnięcia mają „←” na stronie.
- **Powinno być:** Jedna ikona powrotu.
- **Poprawka:** `ChevronLeft` wszędzie.
- **Miejsca:** `components/nutrition/FoodParts.tsx:139`, `components/workout/ExercisePreviewPager.tsx:80`, `pages/athlete/Log.tsx:364`, `pages/athlete/ProfileAchievements.tsx:54`

#### DA-083 · Powiększone zdjęcie na trzy sposoby

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Profil innej osoby, Osiągnięcia w profilu, Szczegóły treningu, Podopieczny
- **Jest:** Wspólny podgląd, osobne okno w szczegółach treningu i arkusz bez uchwytu z czatu, który ucina górę zdjęcia.
- **Powinno być:** `ImageLightbox`.
- **Poprawka:** Użyć wspólnego podglądu na pełnym ekranie.
- **Miejsca:** `components/shared/ImageLightbox.tsx:41`, `components/social/AthleteProfileSections.tsx:428`, `pages/athlete/HistoryDetail.tsx:796`

#### DA-084 · Pasek dni w pięciu wersjach

- [ ] Waga: **niska** · sprawdzone: ekran i kod
- **Stan (2.01.2027):** kalendarz, dieta i planowanie mają wspólny `DayTile`, a dziennik i nawodnienie `DayStrip`; pasek tygodnia na „Dziś” został osobny.
- **Widoki:** Dziś, Dieta, Historia i kalendarz, Pompki, Szablony treningów, Szczegóły szablonu
- **Jest:** Nawodnienie i Kalorie mają wspólny `DayStrip`; pulpit, kalendarz, dieta i planowanie mają własne, z innym zaznaczeniem dnia.
- **Powinno być:** `components/ui/day-strip.tsx`.
- **Poprawka:** Rozszerzyć wspólny pasek o warianty.
- **Miejsca:** `components/dashboard/WeekStrip.tsx:51`, `components/pushups/PushupsSettingsSheet.tsx:176`, `components/schedule/DayStrip.tsx:117, 157`, `components/workouts/ScheduleWorkoutDialog.tsx:180`, `pages/athlete/Diet.tsx:278`

#### DA-085 · Awatary poza `Avatar`

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Czat, Artykuł, Menu, Znajdź trenera, Profil trenera, Mój program
- **Jest:** W powiadomieniach awatary są kwadratowe, autor artykułu ma inicjały bez tła, a zdjęcie trenera to zwykły `<img>` i przy błędzie widać zepsuty obrazek.
- **Powinno być:** `Avatar` z `AvatarFallback`.
- **Poprawka:** Użyć `Avatar`.
- **Miejsca:** `components/chat/ConversationList.tsx:264`, `components/notifications/NotificationItem.tsx:93`, `components/trainers/TrainerAvatar.tsx:10`, `pages/athlete/KnowledgeZoneArticle.tsx:264`

#### DA-086 · Znacznik listy raz kwadratowy, raz okrągły

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Nawyki, Lista zakupów
- **Jest:** Nawyki i formularze mają kwadrat, lista zakupów koło.
- **Powinno być:** `Checkbox`.
- **Poprawka:** Ujednolicić kształt.
- **Miejsca:** `pages/athlete/Habits.tsx:938, 981`, `pages/athlete/ShoppingList.tsx:32`

#### DA-087 · Dwa systemy powiadomień

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Dziś, Czat, Dieta, Cele i nagrody, Nawodnienie, Nawyki, Artykuł, Kalorie, Zwierzak, Lista zakupów
- **Jest:** Część ekranów woła `react-hot-toast` bezpośrednio, reszta przez `useToast`. Komunikaty mają raz tytuł z opisem, raz jedno zdanie, a sukces raz z ikoną, raz bez. Powiadomienie push ma trzeci wygląd.
- **Powinno być:** Jeden sposób wywołania i jeden układ.
- **Poprawka:** Przenieść wszystko na `useToast` z akcją „Cofnij”.

<details><summary>Miejsca: 25 w 22 plikach</summary>

- `App.tsx:13`
- `components/chat/MessageInput.tsx:2`
- `components/hydration/useQuickDrink.tsx:1`
- `components/native-push-bridge.tsx:3, 148`
- `components/nutrition/AddFoodDialog.tsx:5`
- `components/nutrition/AddRecipeSheet.tsx:4`
- `components/nutrition/EntrySheet.tsx:3`
- `components/nutrition/FoodPhotoView.tsx:3`
- `components/nutrition/GoalSheet.tsx:3`
- `components/nutrition/GoalSuggestion.tsx:4`
- `components/nutrition/ReadyMeals.tsx:6`
- `components/nutrition/SaveMealSheet.tsx:3`
- `components/pet/PetAdoption.tsx:2`
- `hooks/use-toast.tsx:4, 12`
- `pages/athlete/Chat.tsx:3`
- `pages/athlete/Diet.tsx:4`
- `pages/athlete/Goals.tsx:3`
- `pages/athlete/Habits.tsx:12`
- `pages/athlete/KnowledgeZoneArticle.tsx:11`
- `pages/athlete/Nutrition.tsx:5, 172`
- `pages/athlete/Pet.tsx:2`
- `pages/athlete/ShoppingList.tsx:3`

</details>

#### DA-088 · Nieużywane komponenty

- [x] Waga: **niska** · sprawdzone: kod
- **Widoki:** brak, aplikacja ich nie pokazuje
- **Jest:** Nie znalazłem w kodzie żadnego miejsca, które je renderuje. Mają stary wygląd i zawyżają liczbę wariantów.
- **Powinno być:** Brak martwego kodu w systemie.
- **Poprawka:** Usunąć po potwierdzeniu.
- **Miejsca:** `components/challenges/challenge-ui.tsx:234`, `components/gamification/AchievementNotification.tsx:58`, `components/motion/index.tsx:195, 234, 315`, `components/pushups/pushups-ui.tsx:8`, `components/shared/exercises/ExerciseCard.tsx:102`, `components/workout/ExerciseProgressIndicator.tsx:49`, `components/workout/SetTypeModal.tsx:67`, `components/workout/TemplateCards.tsx:219`

#### DA-089 · Ozdobniki nagłówków używane tylko na jednym ekranie

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Pomiary, Menu, Pompki, Ustawienia
- **Jest:** Ustawienia numerują sekcje 01–07, Menu ma kolorowy znacznik przy nagłówku, a nadtytuł nad sekcją (`kicker`) jest tylko w pomiarach i pompkach.
- **Powinno być:** Ten sam `SectionHeader` bez lokalnych dodatków.
- **Poprawka:** Usunąć numerację i znacznik; `kicker` zostawić tylko tam, gdzie niesie nową informację.
- **Miejsca:** `components/measurements/MeasurementHistory.tsx:44`, `components/measurements/PhotoComparison.tsx:147`, `components/measurements/ProgressChart.tsx:79`, `components/profile/SettingsTab.tsx:106`, `components/pushups/PushupsCharts.tsx:73`, `components/pushups/PushupsHistory.tsx:167`, `components/pushups/PushupsPlan.tsx:24`, `components/search/menu-ui.tsx:35`, `pages/athlete/Menu.tsx:212, 371`, `pages/athlete/Pushups.tsx:158, 173`

#### DA-090 · Wskazówki i notatki w kilku wyglądach

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Dziś, Dieta, Szczegóły treningu, Trening, Kalorie, Ty, Szczegóły szablonu
- **Jest:** Ta sama wskazówka do ćwiczenia ma tło `primary` w historii, a złotą ramkę w szablonie. Uwagi w aplikacji mają raz złote tło, raz ramkę, raz samą lewą krawędź.
- **Powinno być:** Jeden komponent notatki.
- **Poprawka:** Dodać `Note` w dwóch wariantach: informacja i ostrzeżenie.
- **Miejsca:** `components/dashboard/CompleteProfileCard.tsx:35`, `components/nutrition/GoalSuggestion.tsx:109`, `components/profile/ProfileTab.tsx:144`, `components/workout/PlateCalculator.tsx:157`, `components/workout/SetInfoSlide.tsx:466`, `pages/athlete/Diet.tsx:89`, `pages/athlete/HistoryDetail.tsx:646`, `pages/athlete/WorkoutDetail.tsx:272`

#### DA-091 · Pasek akcji na dole ekranu w trzech wersjach

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Ćwiczenia, Szczegóły treningu, Nowy artykuł, Edycja artykułu, Trening, Szablony trenera, Nowy szablon, Edycja szablonu
- **Jest:** Pływająca karta z ramką (szczegóły treningu, edytor artykułu), pasek na całą szerokość (trening w toku) i stopka arkusza filtrów.
- **Powinno być:** Jeden `ActionBar`.
- **Poprawka:** Wydzielić wspólny pasek.
- **Miejsca:** `components/shared/exercises/ExerciseFilters.tsx:233`, `pages/athlete/HistoryDetail.tsx:752`, `pages/athlete/KnowledgeZoneEditor.tsx:329`, `pages/athlete/Log.tsx:1236`

#### DA-092 · Rzędy filtrów raz się zawijają, raz przewijają

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Znajdź trenera
- **Jest:** W „Znajdź trenera” pierwszy rząd chipów zawija się do dwóch wierszy, a drugi pod nim przewija się w bok.
- **Powinno być:** `ChipRow` przewijany w bok.
- **Poprawka:** Usunąć `wrap` z pierwszego rzędu.
- **Miejsca:** `pages/athlete/Trainers.tsx:349, 389`

#### DA-093 · Samouczek wygląda jak z innej aplikacji

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Dziś, Ekipa, Szablony treningów
- **Jest:** Dymek ma przyciski w kształcie pigułek, promień 16–20 px i tytuł w szerokim kroju. Przyciski aplikacji mają promień 6 px. Ostatni przycisk to „Zaczynamy”, a w samouczku z jednym krokiem „Jasne”.
- **Powinno być:** Wygląd `Button` i `Card`.
- **Poprawka:** Podpiąć promienie i kroje z systemu.
- **Miejsca:** `lib/tours/engine.ts:123`, `lib/tours/tour.css:12, 30, 44, 49, 67`

### Stany

#### DA-094 · Brak serwera wygląda jak złe konto

- [x] Waga: **wysoka** · sprawdzone: ekran i kod
- **Widoki:** cała aplikacja
- **Jest:** Gdy profil się nie wczyta i nie ma go w pamięci, aplikacja pokazuje „Ten panel jest przeznaczony dla kont sportowców i trenerów” z przyciskiem „Wyloguj się”.
- **Powinno być:** `LoadError` z ponowieniem.
- **Poprawka:** Sprawdzać błąd pobrania przed rolą.
- **Miejsca:** `components/layouts/AthleteLayout.tsx:46, 149`

#### DA-095 · Błąd serwera pokazany jako „nie znaleziono”

- [x] Waga: **wysoka** · sprawdzone: ekran i kod
- **Widoki:** 12 z 61 ekranów (lista w tabeli pokrycia)
- **Jest:** Dwanaście ekranów szczegółów przy błędzie 500 twierdzi, że rzecz nie istnieje: ankieta, profil, osiągnięcia, ćwiczenie, trening, artykuł, bieg, bieg ze Stravy, jazda, trener, szablon i jego edycja.
- **Powinno być:** `LoadError` z „Spróbuj ponownie”; `NotFound` tylko przy 404.
- **Poprawka:** Odczytać `error` z `useDoc` i rozdzielić oba stany.

<details><summary>Miejsca: 19 w 11 plikach</summary>

- `pages/athlete/CyclingDetail.tsx:27, 46`
- `pages/athlete/ExerciseQuickView.tsx:30, 50`
- `pages/athlete/HistoryDetail.tsx:99, 354`
- `pages/athlete/KnowledgeZoneArticle.tsx:78`
- `pages/athlete/ProfileAchievements.tsx:50`
- `pages/athlete/PublicProfile.tsx:91, 103`
- `pages/athlete/RunDetail.tsx:56, 160`
- `pages/athlete/RunDetailStrava.tsx:208`
- `pages/athlete/Survey.tsx:45, 75`
- `pages/athlete/TrainerDetail.tsx:72, 100`
- `pages/athlete/WorkoutDetail.tsx:32, 87`

</details>

#### DA-096 · Błąd serwera pokazany jako pusto albo zera

- [x] Waga: **wysoka** · sprawdzone: ekran i kod
- **Widoki:** 18 z 61 ekranów (lista w tabeli pokrycia)
- **Jest:** Pulpit zaprasza do dodania znajomych, pompki zaczynają „Od zera do stu”, pomiary „Zacznij mierzyć postępy”, mój program proponuje „Plan szyty na miarę”, a wykresy, bieganie, profil i panel trenera pokazują zera. Tak samo nawyki, historia, czat, trening, mapa, rower, trenerzy, lista zakupów, nowości i szablony.
- **Powinno być:** `LoadError`.
- **Poprawka:** Odczytać `error` ze wspólnych hooków i pokazać `LoadError` przed stanem pustym.

<details><summary>Miejsca: 18 w 17 plikach</summary>

- `components/GymMap.tsx:168`
- `pages/athlete/Chat.tsx:84`
- `pages/athlete/Cycling.tsx:62`
- `pages/athlete/Dashboard.tsx:165`
- `pages/athlete/Habits.tsx:484, 535`
- `pages/athlete/History.tsx:150`
- `pages/athlete/Log.tsx:2417`
- `pages/athlete/Measurements.tsx:33`
- `pages/athlete/Progress.tsx:97`
- `pages/athlete/Pushups.tsx:63`
- `pages/athlete/Running.tsx:110`
- `pages/athlete/ShoppingList.tsx:59`
- `pages/athlete/TrainerPanel.tsx:44`
- `pages/athlete/Trainers.tsx:183`
- `pages/athlete/WhatsNew.tsx:11`
- `pages/athlete/WorkoutPlans.tsx:557`
- `pages/athlete/Workouts.tsx:86`

</details>

#### DA-097 · Ładowanie bez końca i pusty ekran przy błędzie

- [x] Waga: **wysoka** · sprawdzone: ekran i kod
- **Widoki:** Ekipa, Szablony trenera, Ustawienia
- **Jest:** Ekipa przy błędzie zostaje na szkielecie na zawsze. Szablony pokazują sam przycisk „Nowy Trening” i nic pod nim. W ustawieniach sekcja „Dane o zdrowiu” znika.
- **Powinno być:** `LoadError`.
- **Poprawka:** Obsłużyć `error`.
- **Miejsca:** `components/profile/HealthIntegrationsSection.tsx:774`, `pages/athlete/Social.tsx:66, 82`, `pages/athlete/Templates.tsx:32, 188`

#### DA-098 · Nieudany zapis traktowany na pięć sposobów

- [x] Waga: **wysoka** · sprawdzone: ekran i kod
- **Widoki:** Wstęp, Dziś, Czat, Nawodnienie, Nawyki, Pomiary
- **Jest:** Nawyk: komunikat o błędzie, ale arkusz i tak się zamyka, a wpis przepada. Pomiar: arkusz zostaje, komunikat z opisem. Woda: jednocześnie „Nie udało się zapisać” i „Dopisano 250 ml. Cofnij”. Czat: surowy tekst serwera. Trening: „Zapisano offline”. Wstęp pokazuje ten sam błąd dwa razy.
- **Powinno być:** Arkusz zostaje z danymi i jest jeden komunikat.
- **Poprawka:** Wspólna obsługa zapisu; w nawodnieniu chować „Dopisano” przy błędzie.
- **Miejsca:** `components/chat/MessageInput.tsx:96`, `components/hydration/useQuickDrink.tsx:47`, `components/measurements/AddMeasurementSheet.tsx:290`, `components/onboarding/OnboardingWizard.tsx:140`, `hooks/useHydration.ts:186`, `pages/athlete/Habits.tsx:166, 651`

#### DA-099 · Angielski komunikat błędu w formularzu biegu

- [x] Waga: **wysoka** · sprawdzone: ekran i kod
- **Widoki:** Bieganie
- **Jest:** Po wysłaniu pustego „Dodaj bieg ręcznie” pod polami jest „Invalid input: expected number, received NaN”.
- **Powinno być:** Polski komunikat, np. „Podaj dystans”.
- **Poprawka:** Dodać teksty do schematu `zod` dla dystansu i minut.
- **Miejsca:** `components/running/ManualRunSheet.tsx:22, 24`

#### DA-100 · Błąd wczytania w kilku wyglądach

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Czat, Ekipa, Szczegóły wyzwania, Zdrowie, Dieta, Kalorie, Bieg ze Stravy
- **Jest:** Poza `LoadError` są: karta „Nie udało się pobrać diety” z „Odśwież”, zdrowie bez przycisku ponowienia, surowy kod „500” w biegu ze Stravy, szary tekst w gotowych daniach i komunikat na środku w podglądzie dokumentu. Przy wyzwaniu 404 pokazuje „Nie udało się wczytać” zamiast „Nie znaleziono”.
- **Powinno być:** `LoadError`, także w wersji `inline`.
- **Poprawka:** Podmienić na `LoadError`.
- **Miejsca:** `components/chat/DocumentPreview.tsx:127`, `components/nutrition/ReadyMeals.tsx:210`, `components/social/FriendsFeed.tsx:186`, `pages/athlete/ChallengeDetail.tsx:86`, `pages/athlete/Diet.tsx:239`, `pages/athlete/Health.tsx:109`, `pages/athlete/RunDetailStrava.tsx:208`

#### DA-101 · Pusty stan w wielu układach

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** 18 z 61 ekranów (lista w tabeli pokrycia)
- **Jest:** Obok `EmptyState` są: wyśrodkowana ikona w karcie (nagrody), szary tekst w karcie (ranking, ludzie, ulubione siłownie), zdanie kursywą (panel trenera), przerywana ramka (jedzenie) i `EmptyState` bez tytułu. Brak interwału to goły tekst na środku. Główna akcja jest raz `primary`, raz z ramką.
- **Powinno być:** `EmptyState` z tytułem, opisem i jedną akcją; `NoData` w wykresach; `NotFound` przy braku rzeczy.
- **Poprawka:** Uzupełnić tytuły i podmienić ręczne wersje.

<details><summary>Miejsca: 27 w 22 plikach</summary>

- `components/GymMap.tsx:440`
- `components/chat/NewConversationDialog.tsx:142`
- `components/diet/RecipeShelf.tsx:83`
- `components/gamification/LeaderboardCard.tsx:68`
- `components/gamification/RewardsGrid.tsx:127`
- `components/goals/GoalFormSheet.tsx:72`
- `components/health/HealthOverview.tsx:160`
- `components/health/HealthRecoveryCard.tsx:94`
- `components/layouts/AthleteLayout.tsx:46`
- `components/nutrition/AddFoodDialog.tsx:648`
- `components/profile/FavoriteGymsSheet.tsx:79`
- `components/social/OpenGymStatsSections.tsx:562, 685`
- `components/social/PeopleTab.tsx:111, 201`
- `components/trainer-panel/AthleteOverviewTab.tsx:47, 85`
- `components/trainer-panel/PanelSections.tsx:82, 124, 157`
- `components/trainers/TrainerReviews.tsx:159`
- `pages/athlete/Diet.tsx:331`
- `pages/athlete/Hydration.tsx:136`
- `pages/athlete/IntervalSession.tsx:592`
- `pages/athlete/Progress.tsx:480`
- `pages/athlete/Running.tsx:365`
- `pages/athlete/Workouts.tsx:473`

</details>

#### DA-102 · Kółko ładowania zamiast szkieletu

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** 13 z 61 ekranów (lista w tabeli pokrycia)
- **Jest:** Wykresy, czat, powtarzanie treningu, interwały i pompki pokazują kółko w różnych rozmiarach i kolorach. Reszta ekranów ma szkielety.
- **Powinno być:** `Skeleton` o układzie treści; kółko tylko w przycisku.
- **Poprawka:** Zamienić na szkielety.
- **Miejsca:** `components/chat/MessageList.tsx:83`, `components/chat/NewConversationDialog.tsx:87`, `components/goals/GoalFormSheet.tsx:68`, `components/shared/exercises/ExerciseResults.tsx:246`, `components/shared/exercises/ProgressDialog.tsx:118`, `components/workout/ExerciseVariantsToggle.tsx:41`, `pages/GoogleCallback.tsx:82`, `pages/athlete/Chat.tsx:27`, `pages/athlete/IntervalSession.tsx:596`, `pages/athlete/Log.tsx:2692`, `pages/athlete/Progress.tsx:256, 337, 400, 475`, `pages/athlete/PushupsSession.tsx:484`

#### DA-103 · Szkielet nie pasuje do treści

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Dieta, Ćwiczenia, Szczegóły treningu, Artykuł, Trening, Szablony trenera, Panel trenera, Edycja profilu, Nowy szablon, Edycja szablonu
- **Jest:** Panel trenera ma prostokąt 64 px w miejscu zdjęcia 300 px, dieta kafel zamiast nagłówka, szablony jeden blok, a artykuł inną wysokość okładki i margines. Ekran po wczytaniu skacze.
- **Powinno być:** Szkielet o wysokości i marginesach gotowego widoku.
- **Poprawka:** Dopasować wymiary.
- **Miejsca:** `components/shared/exercises/ExerciseResults.tsx:180`, `pages/athlete/HistoryDetail.tsx:337`, `pages/athlete/KnowledgeZoneArticle.tsx:127`, `pages/athlete/Templates.tsx:188`, `pages/athlete/TrainerPanel.tsx:187`

#### DA-104 · Zera i pusty stan przed wczytaniem danych

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Dziś, Wyzwania, Bieganie, Szablony treningów
- **Jest:** Pulpit od razu pokazuje „0/3” i „Zacznij trening”, wyzwania „0-0-0”, szablony „Moje 0”, bieganie „0 biegów”.
- **Powinno być:** Szkielet do czasu danych.
- **Poprawka:** Warunek na `isLoading`.
- **Miejsca:** `components/running/WeeklySummary.tsx:118`, `pages/athlete/Challenges.tsx:107`, `pages/athlete/Dashboard.tsx:165`, `pages/athlete/Workouts.tsx:294`

#### DA-105 · Błąd pola raz przy polu, raz nad przyciskiem, raz w powiadomieniu

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Logowanie, Cele i nagrody, Szczegóły treningu, Trening, Bieganie, Nowy szablon, Edycja szablonu
- **Jest:** Logowanie, nawyki i edytor pokazują błąd pod polem, cel i trofeum czerwony pasek nad przyciskiem, a trening powiadomienie „Błąd walidacji”. Błąd logowania jest tylko w powiadomieniu.
- **Powinno być:** Błąd pod polem.
- **Poprawka:** Użyć `FormMessage`.
- **Miejsca:** `components/goals/GoalFormSheet.tsx:300, 379`, `components/goals/TrophyGallery.tsx:162`, `components/running/ImportRunSheet.tsx:152`, `components/workout/FormFieldWithValidation.tsx:36`, `pages/Login.tsx:54`, `pages/athlete/Log.tsx:1123`

#### DA-106 · Brak wyników wyszukiwania pod trzema nazwami

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** 11 z 61 ekranów (lista w tabeli pokrycia)
- **Jest:** „Nic nie znaleziono” + „Wyczyść filtry”, „Nic nie pasuje” + „Pokaż wszystkie”, „Brak wyników dla…”, „Nikt nie pasuje do…”. W szablonach licznik „Wszystkie 6” stoi nad „Znaleziono 0”.
- **Powinno być:** Jeden tekst i jedna akcja „Wyczyść filtry”.
- **Poprawka:** Wspólny komponent „brak wyników”.
- **Miejsca:** `components/shared/KnowledgeZoneView.tsx:157`, `components/shared/exercises/ExerciseFilters.tsx:243`, `components/social/PeopleTab.tsx:112`, `pages/athlete/KnowledgeZoneManage.tsx:252`, `pages/athlete/Trainers.tsx:453`, `pages/athlete/Workouts.tsx:457, 470`

#### DA-107 · Pulsowanie zamiast `Skeleton`

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Dziś, Czat, Profil innej osoby, Cele i nagrody, Trening, Mapa siłowni, Kalorie, Plany, Szablony trenera, Mój program
- **Jest:** Ręczne `animate-pulse` ma inne tło i tempo.
- **Powinno być:** `Skeleton`.
- **Poprawka:** Podmienić.
- **Miejsca:** `components/chat/ConversationList.tsx:156, 158, 159`, `components/gamification/LeaderboardCard.tsx:54`, `components/gamification/RewardsGrid.tsx:110`, `components/gyms/GymFavorites.tsx:14`, `components/gyms/GymRecentWorkouts.tsx:28`, `components/nutrition/AddFoodDialog.tsx:779`, `components/shared/ImageLightbox.tsx:49`, `components/social/OpenGymBodyMap.tsx:138`, `components/workout/BodyPartsSvg.tsx:111`, `components/workout/PlanImage.tsx:74, 119`

#### DA-108 · Zapis w toku raz z kółkiem, raz bez

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Nawyki, Pomiary, Edycja profilu
- **Jest:** Profil pokazuje kółko i „Zapisz”, formularz biegu „Zapisywanie…”, a nawyk i pomiar tylko przygaszają przycisk.
- **Powinno być:** Kółko w przycisku przy każdym zapisie.
- **Poprawka:** Prop `loading` w `Button`.
- **Miejsca:** `components/measurements/AddMeasurementSheet.tsx:295`, `pages/athlete/Habits.tsx:397`, `pages/athlete/ProfileEdit.tsx:219`

### Ruch i reakcja na dotyk

#### DA-109 · `transition-all` zamiast konkretnych właściwości

- [x] Waga: **średnia** · sprawdzone: kod
- **Widoki:** 14 z 61 ekranów (lista w tabeli pokrycia)
- **Jest:** Animuje także wymiary i odstępy, więc element potrafi drgnąć przy zmianie treści.
- **Powinno być:** Przejście tylko dla koloru, krycia i `transform`, 200–300 ms.
- **Poprawka:** Zamienić na `transition-colors` albo `press`.

<details><summary>Miejsca: 30 w 17 plikach</summary>

- `components/chat/ConversationList.tsx:179`
- `components/chat/NewConversationDialog.tsx:101`
- `components/gamification/RewardsGrid.tsx:159`
- `components/knowledge/ArticleCards.tsx:93`
- `components/rewards/CelebrationPopup.tsx:234`
- `components/running/StartRunDialog.tsx:40, 116, 133`
- `components/ui/accordion.tsx:49`
- `components/workout/CarouselWorkoutView.tsx:580, 652, 732, 778, 833`
- `components/workout/RestTimerSlide.tsx:138, 232`
- `components/workout/RpeSelector.tsx:59`
- `components/workout/SetInfoSlide.tsx:134, 212, 466, 582`
- `components/workout/WorkoutOverviewSheet.tsx:105, 164`
- `pages/athlete/Habits.tsx:333, 365, 452`
- `pages/athlete/HistoryDetail.tsx:532`
- `pages/athlete/Log.tsx:1548`
- `pages/athlete/Shop.tsx:129`
- `pages/athlete/Workouts.tsx:261`

</details>

#### DA-110 · Efekty najechania myszą w aplikacji dotykowej

- [x] Waga: **niska** · sprawdzone: kod
- **Widoki:** 17 z 61 ekranów (lista w tabeli pokrycia)
- **Jest:** Poza `components/ui` jest 94 użyć `hover:` w 51 plikach. Na telefonie nie działają albo zostają po dotknięciu (wiersz „Motyw” w menu, miniatury). Lista pokazuje powiększanie przy najechaniu.
- **Powinno być:** `active:`, `press` i `press-card`.
- **Poprawka:** Usunąć `hover:` albo zamknąć w `@media (hover: hover)`.
- **Miejsca:** `components/knowledge/ArticleCards.tsx:60, 104`, `components/shared/exercises/ExerciseCardGrid.tsx:49`, `components/social/DiscoverGrid.tsx:190`, `components/trainers/TrainerGallery.tsx:26`, `components/workouts/WorkoutCard.tsx:193, 347`, `pages/athlete/Habits.tsx:368`, `pages/athlete/Trainers.tsx:39`, `pages/athlete/Workouts.tsx:277`

#### DA-111 · Wciśnięcie pokazywane na różne sposoby

- [x] Waga: **niska** · sprawdzone: kod
- **Widoki:** Dziś, Ekipa, Dieta, Cele i nagrody, Trening, Mapa siłowni, Lista zakupów, Nowy szablon
- **Jest:** Karty i wiersze zamiast `press-card` i `row-tap` mają ręczne krycie 60, 70 albo 80%. Obok stoją elementy, które się zmniejszają.
- **Powinno być:** `press` dla przycisków, `press-card` dla kart, `row-tap` dla wierszy.
- **Poprawka:** Podmienić klasy.
- **Miejsca:** `components/GymMap.tsx:147`, `components/bottom-nav.tsx:39`, `components/dashboard/NutritionToday.tsx:36`, `components/dashboard/WeekStrip.tsx:25`, `components/diet/DietParts.tsx:136`, `components/intervals/IntervalsSection.tsx:297`, `components/social/FeedCards.tsx:103, 211`, `components/workout/start/PlanCards.tsx:273`, `components/workouts/CreateWorkout.tsx:110`, `pages/athlete/Goals.tsx:42`, `pages/athlete/Log.tsx:1138`, `pages/athlete/ShoppingList.tsx:152`

#### DA-112 · Stałe pulsowanie i podskakiwanie

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Czat, Szczegóły wyzwania, Trening, Mapa siłowni, Bieganie, Bieg ze Stravy, Szczegóły biegu, Znajdź trenera, Profil trenera, Szablony treningów
- **Jest:** Kropka dostępności trenera pulsuje bez końca, także na liście, a puchar po przerwie podskakuje. Podobne kropki na planach i celach są nieruchome.
- **Powinno być:** Ruch tylko przy zmianie stanu.
- **Poprawka:** Zostawić pulsowanie tylko dla położenia na żywo i trwającej sesji.
- **Miejsca:** `components/GymMap.tsx:408`, `components/chat/ConversationList.tsx:257`, `components/quick-add-sheet.tsx:135`, `components/running/RouteMap.tsx:339`, `components/workout/RestTimerSlide.tsx:154`, `pages/athlete/ChallengeDetail.tsx:398`, `pages/athlete/TrainerDetail.tsx:164`, `pages/athlete/Trainers.tsx:65, 301`, `pages/athlete/Workouts.tsx:269`

### Treść

#### DA-113 · Rozpoczęcie treningu nazywa się na pięć sposobów

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Dziś, Historia i kalendarz, Trening, Nagrywanie biegu, Pompki, Sesja pompek, Mój program, Szablony treningów, Szczegóły szablonu
- **Jest:** „Rozpocznij trening”, „Zacznij trening”, „Rozpocznij”, „Trenuj” i „Start”.
- **Powinno być:** „Rozpocznij trening”, a w wąskich miejscach „Start”.
- **Poprawka:** Ujednolicić teksty w PL, EN i DE.

<details><summary>Miejsca: 19 w 13 plikach</summary>

- `components/dashboard/TodayHero.tsx:149, 175`
- `components/intervals/IntervalsSection.tsx:185`
- `components/pushups/PushupsHero.tsx:109, 111`
- `components/schedule/EventSheet.tsx:129`
- `components/workout/TemplateCards.tsx:203, 239`
- `components/workout/start/PlanCards.tsx:269, 284`
- `components/workout/start/PlanWeekDays.tsx:94`
- `components/workouts/WorkoutCard.tsx:86, 287, 401`
- `pages/athlete/Log.tsx:436`
- `pages/athlete/PushupsSession.tsx:566`
- `pages/athlete/RunRecord.tsx:431`
- `pages/athlete/WorkoutDetail.tsx:126`
- `pages/athlete/WorkoutPlans.tsx:148`

</details>

#### DA-114 · Napisanie do trenera nazywa się na pięć sposobów

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Czat, Dieta, Menu, Znajdź trenera, Profil trenera, Podopieczny, Mój program
- **Jest:** „Czat”, „Napisz”, „Napisz na czacie”, „Rozpocznij czat” i „Napisz do trenera”. Na jednej karcie trenera są dwa z nich naraz.
- **Powinno być:** „Napisz do trenera”, a na karcie „Napisz”.
- **Poprawka:** Wybrać jedną parę nazw.
- **Miejsca:** `components/chat/ConversationList.tsx:346`, `components/trainers/TrainerContact.tsx:28, 56, 59`, `pages/athlete/Diet.tsx:100`, `pages/athlete/Menu.tsx:231`, `pages/athlete/TrainerAthlete.tsx:114`, `pages/athlete/Trainers.tsx:93, 165, 279, 331`, `pages/athlete/WorkoutPlans.tsx:83, 761`

#### DA-115 · Podniesiony ciężar ma pięć nazw

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** 11 z 61 ekranów (lista w tabeli pokrycia)
- **Jest:** „Objętość”, „Tonaż”, „Tony”, „Podniesione” i „Podniesiony ciężar”. W szczegółach treningu „Tonaż” i „Objętość” są na jednym ekranie, a w „Wykresach” w jednej karcie.
- **Powinno być:** Jedna nazwa.
- **Poprawka:** Wybrać „Objętość” i zmienić resztę.
- **Miejsca:** `components/dashboard/ProfileSummary.tsx:315`, `components/dashboard/summary-visuals.tsx:257`, `components/rewards/RewardsHero.tsx:72`, `components/rewards/reward-meta.ts:87`, `components/social/AthleteProfileSections.tsx:161, 220`, `components/workout/FinishWorkoutView.tsx:128`, `pages/athlete/Dashboard.tsx:462`, `pages/athlete/HistoryDetail.tsx:459, 635`, `pages/athlete/Progress.tsx:202, 240, 251`, `pages/athlete/Recap.tsx:111`

#### DA-116 · Tętno albo puls, „bpm” albo „ud./min”

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Wstęp, Zdrowie, Bieg ze Stravy, Rower, Szczegóły jazdy
- **Jest:** Bieg ze Stravy ma „Puls średni”, jazda „Śr. tętno”. Jednostka to „bpm”, we wstępie „ud./min”, a w jego podsumowaniu nie ma jej wcale.
- **Powinno być:** „Śr. tętno” i jedna jednostka.
- **Poprawka:** Ujednolicić do „tętno” i „ud./min”.
- **Miejsca:** `components/cycling/ManualRideSheet.tsx:260, 262`, `components/health/HealthRecoveryCard.tsx:24`, `components/onboarding/steps/BirthDateStep.tsx:149`, `components/onboarding/steps/SummaryStep.tsx:183`, `pages/athlete/CyclingDetail.tsx:62, 63`, `pages/athlete/RunDetailStrava.tsx:227, 228`

#### DA-117 · Dziennik jedzenia ma cztery nazwy

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Dziś, Dieta, Nowy artykuł, Edycja artykułu, Artykuł, Kalorie, Ustawienia, Lista zakupów
- **Jest:** „Kalorie” w menu i nagłówku, „dzienniczek”, „dziennik” i „jadłospis” w tekstach. W przepisie przycisk mówi o jadłospisie, a potwierdzenie o dzienniczku. „Szybki wpis” to gdzie indziej „Wpisz kalorie ręcznie”.
- **Powinno być:** Jedna nazwa, np. „Dziennik”.
- **Poprawka:** Wybrać nazwę i podmienić.

<details><summary>Miejsca: 23 w 13 plikach</summary>

- `components/dashboard/NutritionToday.tsx:23`
- `components/diet/DietParts.tsx:103, 140, 182, 323`
- `components/diet/RecipeShelf.tsx:53`
- `components/knowledge/RecipeCard.tsx:68`
- `components/nutrition/AddFoodDialog.tsx:96, 248, 793`
- `components/nutrition/AddRecipeSheet.tsx:134, 147, 155`
- `components/nutrition/GoalSuggestion.tsx:51, 52`
- `components/profile/AppSettingsSections.tsx:695`
- `components/quick-add-sheet.tsx:191, 501`
- `lib/tours/tours.ts:194, 1184`
- `pages/athlete/Diet.tsx:93`
- `pages/athlete/KnowledgeZoneArticle.tsx:256`
- `pages/athlete/Nutrition.tsx:230`

</details>

#### DA-118 · Te same ekrany nazywają się inaczej

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Dziś, Ankieta, Dieta, Artykuł, Mój program, Lista zakupów
- **Jest:** „Ekipa” / „Społeczność”, „Dziś” / „pulpit”, „Historia i kalendarz” / „Grafik” (tablet), „Strefa wiedzy” / „Baza wiedzy”, „Osiągnięcia” / „Odznaki”, „Mój program” / „Mój plan”, a „Strefa wiedzy” raz z małą, raz z wielką literą w „Wiedzy”.
- **Powinno być:** Nazwa z nagłówka ekranu wszędzie, także w „Wróć do…”.
- **Poprawka:** Jedna mapa nazw w `athlete-nav.ts`.

<details><summary>Miejsca: 18 w 9 plikach</summary>

- `components/bottom-nav.tsx:142, 157`
- `components/dashboard/KnowledgeSlider.tsx:43`
- `components/diet/RecipeShelf.tsx:90`
- `lib/athlete-nav.ts:96, 112, 151, 167, 282`
- `lib/tours/tours.ts:73, 1102`
- `pages/athlete/Dashboard.tsx:49, 51, 488`
- `pages/athlete/KnowledgeZoneArticle.tsx:149`
- `pages/athlete/Survey.tsx:79`
- `pages/athlete/WorkoutPlans.tsx:702, 705`

</details>

#### DA-119 · Ta sama ocena i przerwa mają różne słowa

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Szczegóły treningu, Trening, Plany, Pompki, Sesja pompek, Sesja interwałów, Mój program
- **Jest:** Po pompkach: „Za łatwo / W sam raz / Za trudno”, po interwałach „Lekko / W sam raz / Ciężko”. Przerwa to „Przerwa” albo „Odpoczynek”, także w dwóch widokach jednego treningu.
- **Powinno być:** Jeden zestaw słów.
- **Poprawka:** Ujednolicić do „Przerwa” i jednej skali.
- **Miejsca:** `components/intervals/IntervalLogDetail.tsx:119`, `components/pushups/pushups-format.ts:16, 18`, `components/workout/PublicPlans.tsx:67`, `components/workout/RestTimerSlide.tsx:171`, `components/workout/start/PlanWeekDays.tsx:68`, `lib/intervals/session-log.ts:22, 24`, `pages/athlete/IntervalSession.tsx:652`, `pages/athlete/Log.tsx:1284`, `pages/athlete/PushupsSession.tsx:211, 496, 724`

#### DA-120 · Skróty dni tygodnia w czterech zestawach

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Dziś, Nawyki, Historia i kalendarz, Podopieczny, Mój program i inne ekrany przez wspólny komponent
- **Jest:** „Pon / Czw / Sob / Ndz”, „Pn / Cz / So / Nd”, „pn / czw / sob / nd” i skróty z biblioteki dat („pon.”, „niedz.”). Nawyki pokazują dwa zestawy na jednym ekranie.
- **Powinno być:** Jeden zestaw we wspólnym module.
- **Poprawka:** Eksportować skróty z `i18n`.
- **Miejsca:** `components/dashboard/WeekStrip.tsx:51`, `components/history/HistoryRow.tsx:25`, `components/schedule/DayStrip.tsx:117`, `components/ui/day-strip.tsx:15`, `pages/athlete/Habits.tsx:75, 81, 952`, `pages/athlete/WorkoutPlans.tsx:42`

#### DA-121 · Daty w wielu formatach

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Czat, Ekipa, Profil innej osoby, Osiągnięcia w profilu, Zdrowie, Historia i kalendarz, Szczegóły treningu, Trening, Podopieczny, Ty
- **Jest:** „Piątek, 1 Stycznia 2027” (wielka litera miesiąca przez `capitalize`), „piątek, 1 stycznia”, „1 sty”, „1.01”, „1.01.2027”. „Dziś” jest też jako „Dzisiaj”. Nowy trening dostaje nazwę „Trening 1.01”.
- **Powinno być:** „1 stycznia 2027”, w wąskich miejscach „1 sty”.
- **Poprawka:** Usunąć `capitalize`; wspólna funkcja dat.
- **Miejsca:** `components/chat/MessageList.tsx:31`, `components/dashboard/summary-visuals.tsx:219, 278`, `components/intervals/IntervalLogDetail.tsx:102`, `components/intervals/IntervalsSection.tsx:103`, `components/schedule/DayStrip.tsx:117`, `components/social/social-format.ts:15`, `pages/athlete/History.tsx:559`, `pages/athlete/HistoryDetail.tsx:295, 392`, `pages/athlete/Log.tsx:2639`

#### DA-122 · Kropka zamiast przecinka w liczbach

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Profil innej osoby, Osiągnięcia w profilu, Szczegóły treningu, Trening, Mapa siłowni, Kalorie, Wykresy, Podopieczny, Szczegóły szablonu
- **Jest:** Po polsku „102.5 kg × 3”, „+12.4%”, „82.4 kg”, RIR „0.5”, RPE „6.5”, ocena siłowni „4.6” i oś „96.5”. Obok są poprawne „184,3 t” i „82,4”.
- **Powinno być:** `formatNumber` / `formatDecimal`.
- **Poprawka:** Przepuścić te miejsca przez wspólny formatter.
- **Miejsca:** `components/GymMap.tsx:91`, `components/nutrition/GoalSheet.tsx:117`, `components/social/AthleteProfileSections.tsx:295`, `components/workout/PlateCalculator.tsx:81, 116`, `components/workout/RpeSelector.tsx:59`, `lib/set-actions.ts:58`, `pages/athlete/HistoryDetail.tsx:191, 491`, `pages/athlete/Log.tsx:186, 1324`, `pages/athlete/Progress.tsx:208, 351`, `pages/athlete/WorkoutDetail.tsx:262`

#### DA-123 · Tempo i czas zapisane różnie

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Historia i kalendarz, Trening, Bieganie, Nagrywanie biegu, Bieg ze Stravy, Szczegóły biegu, Podopieczny
- **Jest:** W historii tempo to 5'27"/km, na ekranach biegu 5:27 /km, a w porównaniu „min/km”. Zegar przerwy: 1:29 i 01:29. W interwałach obok siebie „1 min”, „1:30” i „20 s”.
- **Powinno być:** „5:27 /km” i „1:29”.
- **Poprawka:** Wszędzie `formatPaceSec` i jeden zegar.
- **Miejsca:** `components/running/RunDetailSections.tsx:141, 165`, `components/running/running-format.ts:61`, `components/schedule/agenda.ts:43, 46`, `components/workout/RestTimerSlide.tsx:66`, `pages/athlete/Log.tsx:169`, `pages/athlete/RunRecord.tsx:62`

#### DA-124 · Trzy waluty nagród i ich odmiany

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Szczegóły wyzwania, Cele i nagrody, Menu, Zwierzak
- **Jest:** XP, „pkt” i FitCoins. Nazwa monety jest raz odmieniana („FitCoinów”), raz nie („Za mało FitCoins”), a zakończony cel daje „+50 pkt”, choć wyzwania tygodnia „+60 XP”.
- **Powinno być:** XP za poziom, FitCoiny do wydawania, odmiana wszędzie.
- **Poprawka:** Usunąć „pkt”, odmieniać przez `plural`.
- **Miejsca:** `components/gamification/LeaderboardCard.tsx:142`, `components/gamification/RewardsGrid.tsx:188`, `components/goals/CompletedGoals.tsx:20`, `components/pet/PetAdoption.tsx:109`, `components/rewards/WeeklyQuests.tsx:30`, `pages/athlete/ChallengeDetail.tsx:736`, `pages/athlete/Goals.tsx:285`, `pages/athlete/Menu.tsx:182`, `pages/athlete/Pet.tsx:319`

#### DA-125 · Pytania przed usunięciem sformułowane na trzy sposoby

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** 14 z 61 ekranów (lista w tabeli pokrycia)
- **Jest:** „Usunąć ten cel?”, „Usuń trening” z opisem „Czy na pewno…” i „Czy na pewno chcesz usunąć…?”. Nieodwracalność opisana jest czterema zdaniami. Wylogowanie gościa ma dwa różne okna zależnie od ekranu, a zwykłego użytkownika Ustawienia wylogowują bez pytania.
- **Powinno być:** Tytuł „Usunąć …?”, opis skutku, przycisk „Usuń”.
- **Poprawka:** Jeden szablon tekstu w `ConfirmDialog`.

<details><summary>Miejsca: 31 w 16 plikach</summary>

- `components/gamification/RewardsGrid.tsx:202`
- `components/intervals/IntervalsSection.tsx:366`
- `components/measurements/MeasurementHistory.tsx:155`
- `components/profile/DeleteAccountRow.tsx:100, 102`
- `components/profile/HealthIntegrationsSection.tsx:753, 754`
- `components/pushups/PushupsHistory.tsx:137, 138`
- `components/schedule/SessionDetailsDialog.tsx:328, 329`
- `components/shared/exercises/ExercisesListView.tsx:397, 398, 412`
- `pages/athlete/CyclingDetail.tsx:109, 110`
- `pages/athlete/Goals.tsx:350, 351`
- `pages/athlete/Habits.tsx:834, 835`
- `pages/athlete/History.tsx:556, 557`
- `pages/athlete/Menu.tsx:416`
- `pages/athlete/Settings.tsx:12, 37`
- `pages/athlete/Templates.tsx:208, 209, 256, 257`
- `pages/athlete/Workouts.tsx:511, 512`

</details>

#### DA-126 · Forma męska albo ukośnik

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Dziś, Cele i nagrody, Historia i kalendarz, Pomiary, Bieganie, Podopieczny, Ustawienia
- **Jest:** „Wpisz to, co zmierzyłeś”, „jesteś dumny”, „podniosłeś” i „zdobyłeś” w samouczkach, „Potwierdziłeś”, „zbudowałeś” obok „przygotowałeś(-aś)” i „czułeś/aś”.
- **Powinno być:** Zdania bez rodzaju, np. „Wpisz zmierzone wartości”.
- **Poprawka:** Przeredagować.
- **Miejsca:** `components/goals/TrophyGallery.tsx:88`, `components/guest-gate.tsx:53`, `components/measurements/AddMeasurementSheet.tsx:183`, `components/profile/DeleteAccountRow.tsx:109`, `components/running/ManualRunSheet.tsx:200`, `components/schedule/SessionDetailsDialog.tsx:140`, `lib/tours/tours.ts:64, 614, 680, 685, 788, 1287, 1324`

#### DA-127 · Dwa wzory na ten sam szacowany rekord

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Profil innej osoby, Szczegóły treningu, Wykresy
- **Jest:** Szczegóły treningu i profil liczą 1RM wzorem Epleya, „Wykresy” wzorem Brzyckiego. Ta sama seria daje więc zwykle dwa różne wyniki.
- **Powinno być:** Jeden wzór.
- **Poprawka:** Przejść na Epleya także w „Wykresach”.
- **Miejsca:** `lib/opengym-stats/recovery.ts:76`, `pages/athlete/HistoryDetail.tsx:678`, `pages/athlete/Progress.tsx:317`

#### DA-128 · Narzędzia deweloperskie widoczne dla użytkownika

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Ćwiczenia, Trening, Nagrywanie biegu
- **Jest:** Arkusz ćwiczenia pokazuje „ID” z przyciskiem „Kopiuj”, menu ćwiczenia ma „Kopiuj ID”. Przy biegu z głosowym trenerem jest przycisk „Test”, a jego błąd mówi o `ELEVENLABS_API_KEY`.
- **Powinno być:** Tylko w wersji deweloperskiej.
- **Poprawka:** Schować za `import.meta.env.DEV`.
- **Miejsca:** `components/running/CoachTestButton.tsx:17`, `components/shared/exercises/ExerciseCardParts.tsx:155`, `components/shared/exercises/ExerciseDetailDialog.tsx:189, 196`, `pages/athlete/RunRecord.tsx:142, 146, 334`

#### DA-129 · Imię jednego trenera wpisane na stałe

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Czat
- **Jest:** Pusty czat zaprasza do rozmowy z konkretną osobą z imienia, nawet gdy karta obok pokazuje innego polecanego trenera.
- **Powinno być:** Imię z danych trenera.
- **Poprawka:** Wstawić `leadTrainer.name`, a bez trenera tekst bez imienia.
- **Miejsca:** `components/chat/ConversationList.tsx:30, 267, 280, 346`

#### DA-130 · Samouczek opisuje coś, czego nie ma na ekranie

- [x] Waga: **średnia** · sprawdzone: ekran i kod
- **Widoki:** Dziś, Ekipa, Nawyki, Strefa wiedzy, Profil trenera
- **Jest:** Na „Dziś” mówi o „limonkowym kółku” i „pomarańczowej obwódce”. Pasek dni pokazuje kreskę w kolorze wyniku, który w domyślnym schemacie jest kremowy. W „Odkrywaj” wymienia trzy układy, a są dwa („Siatka” i „Posty”). W nawykach każe nacisnąć „Opcje”, a jest ikona trzech kropek. U trenera mówi o danych po lewej i przyciskach po prawej, a przyciski są pod spodem. W strefie wiedzy wspomina ołówek, którego sportowiec nie ma.
- **Powinno być:** Opis zgodny z widokiem, bez nazw kolorów zależnych od schematu i bez opisu położenia.
- **Poprawka:** Poprawić tekst w trzech językach.
- **Miejsca:** `lib/tours/tours.ts:29, 277, 582, 1103, 1498`

#### DA-131 · Przyjęcie, ponowienie i czyszczenie filtrów pod różnymi nazwami

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** 16 z 61 ekranów (lista w tabeli pokrycia)
- **Jest:** „Przyjmuję” / „Przyjmij” / „Akceptuj”, „Rewanż” / „Jeszcze raz” / „Wyzwij ponownie”, „Wyczyść filtry” / „Zresetuj wszystkie filtry” / „Pokaż wszystkie”.
- **Powinno być:** Po jednej nazwie na akcję.
- **Poprawka:** Ujednolicić teksty.
- **Miejsca:** `components/challenges/ChallengeCard.tsx:163, 202`, `components/shared/exercises/ExerciseFilters.tsx:243`, `components/social/FriendButton.tsx:53`, `components/social/PeopleTab.tsx:146`, `components/trainer-panel/PanelSections.tsx:99`, `pages/athlete/ChallengeDetail.tsx:155, 209, 741`, `pages/athlete/KnowledgeZoneManage.tsx:256`, `pages/athlete/Trainers.tsx:382, 453`, `pages/athlete/Workouts.tsx:470`

#### DA-132 · Wielkie Litery W Środku Nazw

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Czat, Ekipa, Ćwiczenia, Cele i nagrody, Nawyki, Trening, Szablony trenera, Znajdź trenera
- **Jest:** „Dodaj Nawyk”, „Zapisz Trening”, „Dzienny Check-in”, „Polecany Trener Główny” obok „Dodaj cel” i „Zapisz zmiany”.
- **Powinno być:** Pisownia zdaniowa.
- **Poprawka:** Zmienić wielkość liter.

<details><summary>Miejsca: 35 w 12 plikach</summary>

- `components/admin/plan-form.tsx:112, 120, 164, 167, 207, 226, 239`
- `components/admin/workout-form.tsx:141, 149, 204, 207, 228, 323`
- `components/chat/ConversationList.tsx:254`
- `components/shared/exercises/ExerciseCardParts.tsx:160`
- `components/shared/exercises/ExerciseForm.tsx:218`
- `components/shared/exercises/ExercisesListView.tsx:43, 347`
- `components/social/EditPostDialog.tsx:93`
- `pages/athlete/Goals.tsx:174, 282, 305`
- `pages/athlete/Habits.tsx:182, 198, 397, 854, 1004`
- `pages/athlete/Log.tsx:1050`
- `pages/athlete/Templates.tsx:130, 142, 154, 166, 185, 226`
- `pages/athlete/Trainers.tsx:298`

</details>

#### DA-133 · Znak minus i duże liczby w różnych zapisach

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Dziś, Profil innej osoby, Pomiary, Wykresy, Podsumowanie, Ty i inne ekrany przez wspólny komponent
- **Jest:** Zmiana to raz „−0,4” (minus), a tam, gdzie plus doklejono ręcznie, „-0,4” (łącznik). Ciężar to „84 200 kg”, „24,8 t”, „184 t” i „184,3 t”.
- **Powinno być:** Minus U+2212 i jedna zasada przejścia na tony.
- **Poprawka:** Użyć `Trend` i jednej funkcji ciężaru.
- **Miejsca:** `components/dashboard/ProfileSummary.tsx:413`, `components/measurements/PhotoComparison.tsx:198`, `components/ui/stat.tsx:126`, `pages/athlete/Dashboard.tsx:479`, `pages/athlete/Progress.tsx:499`

#### DA-134 · Okresy pod różnymi nazwami

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Profil innej osoby, Zdrowie, Pomiary, Wykresy, Bieganie, Ty
- **Jest:** „30d / 90d / 1R”, „30 dni / 90 dni”, „3 miesiące”, „3 mies.” oraz „Wszystko” i „Cały czas”.
- **Powinno być:** Jeden zestaw etykiet.
- **Poprawka:** Wspólna lista okresów.
- **Miejsca:** `components/dashboard/SummaryRangeDialog.tsx:24, 27`, `components/measurements/ProgressChart.tsx:17`, `components/running/WeeklySummary.tsx:29`, `components/social/OpenGymStatsSections.tsx:188, 677, 679`, `pages/athlete/Progress.tsx:78, 79, 80, 81`

#### DA-135 · Tytuły komunikatów: „Sukces”, „Sukces!”, „Błąd”, „Błąd!”

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** większość ekranów, także przez wspólne komponenty
- **Jest:** Część komunikatów mówi, co się stało („Szablon usunięty”), część zaczyna się od pustego „Sukces!”. Nie ma zasady co do wykrzyknika i kropki.
- **Powinno być:** Tytuł mówi, co się stało, bez „Sukces”.
- **Poprawka:** Przenieść treść z opisu do tytułu.

<details><summary>Miejsca: 108 w 48 plikach</summary>

- `components/auth/ResendVerification.tsx:25`
- `components/cycling/ManualRideSheet.tsx:137`
- `components/goals/ShareGoalDialog.tsx:76`
- `components/history/WorkoutLogEditor.tsx:79, 83, 94, 98`
- `components/intervals/IntervalEditorSheet.tsx:236`
- `components/intervals/IntervalsSection.tsx:285`
- `components/profile/AppSettingsSections.tsx:335, 367`
- `components/profile/AvatarUploadDialog.tsx:145, 173`
- `components/profile/FavoriteGymsSheet.tsx:52`
- `components/profile/HealthIntegrationsSection.tsx:426, 508, 517, 568, 630, 641, 663, 671, 717, 735`
- `components/profile/IntegrationsSection.tsx:126, 128, 167, 169`
- `components/pushups/PushupsHistory.tsx:54`
- `components/running/ManualRunSheet.tsx:92`
- `components/schedule/SessionDetailsDialog.tsx:108, 116, 139, 146, 167, 175`
- `components/shared/ImageCropDialog.tsx:129`
- `components/shared/ShareStoryDialog.tsx:74`
- `components/shared/exercises/ExerciseForm.tsx:184, 196, 199, 386, 391`
- `components/shared/exercises/ExercisesListView.tsx:173, 189, 199, 214, 223, 239, 250`
- `components/social/CreatePostDialog.tsx:124, 136`
- `components/social/DiscoverGrid.tsx:88`
- `components/social/EditPostDialog.tsx:66, 75`
- `components/social/FeedCards.tsx:280`
- `components/social/LikeButton.tsx:91`
- `components/social/NicknameSetup.tsx:92, 100`
- `components/social/PostCard.tsx:54`
- `components/social/StatusComposer.tsx:52`
- `components/workout/PublicPlans.tsx:146, 346`
- `components/workout/start/PlanCards.tsx:139, 150, 161`
- `components/workouts/CreateWorkout.tsx:59, 66`
- `components/workouts/EditWorkout.tsx:41, 45`
- `components/workouts/ScheduleWorkoutDialog.tsx:109, 116`
- `pages/ForgotPassword.tsx:38`
- `pages/athlete/CyclingDetail.tsx:78`
- `pages/athlete/History.tsx:295`
- `pages/athlete/HistoryDetail.tsx:269, 324`
- `pages/athlete/IntervalSession.tsx:535`
- `pages/athlete/Log.tsx:841, 1031`
- `pages/athlete/ProfileEdit.tsx:161, 278`
- `pages/athlete/PublicProfile.tsx:142`
- `pages/athlete/Pushups.tsx:93`
- `pages/athlete/PushupsSession.tsx:410`
- `pages/athlete/RunRecord.tsx:304`
- `pages/athlete/Templates.tsx:60, 64, 72, 77, 84, 87, 95, 99, 107, 112, 119, 122`
- `pages/athlete/TrainerPanel.tsx:144, 159`
- `pages/athlete/WorkoutDetail.tsx:58, 65`
- `pages/athlete/WorkoutPlans.tsx:629, 654, 667`
- `pages/athlete/Workouts.tsx:211, 231`
- `pages/athlete/You.tsx:55`

</details>

#### DA-136 · Cudzysłowy i wielokropki

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** 17 z 61 ekranów (lista w tabeli pokrycia)
- **Jest:** Nazwy są w „…”, “…” i "…", także na jednym ekranie. Wielokropek to raz „…”, raz trzy kropki.
- **Powinno być:** Polskie „ ” i znak „…”.
- **Poprawka:** Zamienić znaki w tekstach.

<details><summary>Miejsca: 33 w 22 plikach</summary>

- `components/gamification/RewardsGrid.tsx:239`
- `components/knowledge/CoverField.tsx:60`
- `components/nutrition/AddFoodDialog.tsx:789, 810`
- `components/nutrition/ReadyMeals.tsx:214, 295`
- `components/nutrition/SaveMealSheet.tsx:79`
- `components/shared/exercises/ExerciseForm.tsx:417`
- `components/shared/exercises/ExercisesListView.tsx:398`
- `components/social/CreatePostDialog.tsx:232, 261`
- `components/social/EditPostDialog.tsx:116, 145`
- `components/social/NicknameSetup.tsx:196, 216`
- `components/workout/CarouselWorkoutView.tsx:659`
- `components/workouts/ScheduleWorkoutDialog.tsx:232`
- `components/workouts/editor/ExerciseSeriesItem.tsx:395`
- `components/workouts/editor/WorkoutEditorForm.tsx:163`
- `pages/ForgotPassword.tsx:90`
- `pages/GoogleCallback.tsx:83`
- `pages/Login.tsx:111, 189`
- `pages/Register.tsx:333`
- `pages/athlete/Habits.tsx:637, 644, 659, 835`
- `pages/athlete/HistoryDetail.tsx:318`
- `pages/athlete/Log.tsx:411, 2030`
- `pages/athlete/Nutrition.tsx:156, 171`

</details>

#### DA-137 · Pisownia i słowa obce

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** 11 z 61 ekranów (lista w tabeli pokrycia)
- **Jest:** „Email” / „e-mail”, „avatar” / „awatar” / „zdjęcie profilowe”, „Nickname” / „nick”, „Challenge” / „Wyzwanie”, „Węglowodany” / „Węgle”.
- **Powinno być:** Jedno słowo na pojęcie, polskie tam, gdzie istnieje.
- **Poprawka:** Spisać słowniczek i poprawić.

<details><summary>Miejsca: 17 w 12 plikach</summary>

- `components/knowledge/RecipeFields.tsx:17`
- `components/nutrition/FoodParts.tsx:162`
- `components/profile/AvatarUploadDialog.tsx:174, 207, 274`
- `components/profile/ProfileHero.tsx:80`
- `components/social/NicknameSetup.tsx:23, 151`
- `components/social/PeopleTab.tsx:88`
- `components/workout/start/PlanCards.tsx:118`
- `components/workout/start/PlanWeekDays.tsx:112`
- `pages/ForgotPassword.tsx:71`
- `pages/Register.tsx:233, 255`
- `pages/athlete/ProfileEdit.tsx:111, 170`
- `pages/athlete/You.tsx:55`

</details>

#### DA-138 · Błędy językowe

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Czat, Trening, Bieganie, Bieg ze Stravy, Znajdź trenera, Profil trenera
- **Jest:** „Stracisz bezpowrotnie 1 seria”, „zaczynasz ?”, „specjalizacji..”, „ze Strava” i „z Stravy” obok „ze Stravy”, „do 24h” obok „do 24 h”.
- **Powinno być:** Poprawna odmiana i spacje.
- **Poprawka:** Poprawić teksty.
- **Miejsca:** `components/chat/ConversationList.tsx:285, 303`, `components/trainers/trainer-meta.ts:22`, `components/workout/FinishWorkoutView.tsx:191`, `lib/tours/tours.ts:1346`, `pages/athlete/RunDetailStrava.tsx:300`, `pages/athlete/Running.tsx:169, 176, 184, 235, 378`

#### DA-139 · Dwie sekcje o tym samym u trenera

- [x] Waga: **niska** · sprawdzone: ekran i kod
- **Widoki:** Profil trenera
- **Jest:** „Opinie podopiecznych” i „Co mówią podopieczni” stoją na jednym profilu.
- **Powinno być:** Jedna sekcja opinii.
- **Poprawka:** Połączyć: ocena i cytaty razem.
- **Miejsca:** `components/trainers/TrainerProfileSections.tsx:163`, `components/trainers/TrainerReviews.tsx:95`

### Widżety Androida

#### DA-140 · Widżety nie używają barw aplikacji

- [ ] Waga: **średnia** · sprawdzone: kod
- **Stan (2.01.2027):** kod gotowy i się kompiluje; zostało obejrzeć na telefonie.
- **Widoki:** widżety
- **Jest:** Akcent `#FF6A29` zamiast `#F76833`, tło `#161618` zamiast `#20232A`, a wynik w limonce `#C3F037`, choć w domyślnym schemacie aplikacji jest kremowy `#D5C8B6`. Nie ma wersji jasnej ani schematów.
- **Powinno być:** Kolory z `globals.css`, zasoby `values` i `values-night`.
- **Poprawka:** Przepisać wartości i dodać wariant jasny.
- **Miejsca:** `android/app/src/main/res/values/pet_widget_colors.xml:4, 5`, `android/app/src/main/res/values/widget_colors.xml:3, 4, 5`

#### DA-141 · Przyciski i teksty widżetów są za małe

- [ ] Waga: **średnia** · sprawdzone: kod
- **Stan (2.01.2027):** kod gotowy i się kompiluje; zostało obejrzeć na telefonie.
- **Widoki:** widżety
- **Jest:** Przyciski mają 30–38 dp, a podpisy 10–11 sp.
- **Powinno być:** Cel dotyku 48 dp i tekst od 12 sp.
- **Poprawka:** Powiększyć, w małych widżetach zostawić jedną akcję.

<details><summary>Miejsca: 18 w 5 plikach</summary>

- `android/app/src/main/res/layout/widget_pet.xml:63, 121, 149, 177, 195`
- `android/app/src/main/res/layout/widget_pet_small.xml:32`
- `android/app/src/main/res/layout/widget_session.xml:131, 142, 237, 254, 268`
- `android/app/src/main/res/layout/widget_stats.xml:32, 52, 138, 183, 228, 235`
- `android/app/src/main/res/layout/widget_stats_small.xml:47`

</details>

#### DA-142 · Emoji zamiast ikon aplikacji

- [ ] Waga: **niska** · sprawdzone: kod
- **Stan (2.01.2027):** kod gotowy i się kompiluje; zostało obejrzeć na telefonie.
- **Widoki:** widżety
- **Jest:** Chomik, ogień i serce to emoji systemowe, inne na każdym telefonie. Aplikacja ma własne rysunki zwierzaka i ikony.
- **Powinno być:** Grafiki z aplikacji.
- **Poprawka:** Dodać drawable.
- **Miejsca:** `android/app/src/main/res/layout/widget_pet.xml:23, 68`, `android/app/src/main/res/layout/widget_pet_small.xml:37, 54`, `android/app/src/main/res/layout/widget_stats.xml:25`, `android/app/src/main/res/layout/widget_stats_small.xml:24`

## Pokrycie: ekrany

61 z 61 ekranów. Każdy był wyrenderowany w stanach podstawowych: ładowanie, błąd, pusto, jeden wpis, pełno, długie teksty. Kolumna „Stany dodatkowe” wymienia resztę. Przekierowania bez własnego ekranu nie są liczone.

| Ekran | Adres | Stany dodatkowe | Sprawdzono | Znaleziska DA- |
| --- | --- | --- | --- | --- |
| Logowanie | `/login` | puste pola, błąd logowania, konto nieaktywne, zgoda na analitykę, Halloween, gość | ekran | 004, 006, 008, 020, 036, 042, 043, 056, 079, 105, 135, 136 |
| Rejestracja | `/register` | walidacja, siła hasła, konto z gościa, potwierdzenie „Sprawdź skrzynkę” | ekran | 004, 006, 008, 020, 029, 036, 043, 056, 135, 136, 137 |
| Nie pamiętam hasła | `/forgot-password` | błąd, wysłano link, ustawienie nowego hasła | ekran | 004, 006, 008, 020, 036, 043, 056, 135, 136, 137 |
| Powrót z Google | `/auth/google` | oczekiwanie, błąd | ekran | 102, 136 |
| Wstęp | `/athlete/onboarding` | powitanie, 7 pytań, podsumowanie, pominięcie, błąd zapisu, tablet | ekran | 003, 006, 010, 014, 017, 054, 062, 071, 077, 098, 116 |
| Dziś | `/athlete/dashboard` | role, trening w toku, offline, odrzucone zmiany, samouczek, zgoda, śnieg, Halloween, nowości, zwierzak, reklama | ekran | 004, 006, 020, 026, 027, 028, 032, 035, 038, 048, 053, 057, 058, 059, 060, 063, 067, 072, 076, 084, 087, 090, 093, 096, 098, 104, 107, 109, 110, 111, 113, 115, 117, 118, 120, 125, 126, 130, 131, 133, 135 |
| Czat | `/athlete/chat` | lista, rozmowa, pusty z polecanym trenerem, szukanie, zdjęcie, dokument PDF i CSV, wybór plików, błąd wysyłki, gość | ekran | 003, 005, 006, 007, 019, 042, 068, 077, 085, 087, 096, 098, 100, 101, 102, 107, 109, 112, 114, 121, 129, 132, 138 |
| Ankieta | `/athlete/surveys/:id` | wypełnianie, wysłana, zamknięta, brak | ekran | 002, 004, 032, 043, 050, 054, 056, 095, 118 |
| Ekipa | `/athlete/social` | 3 zakładki, bez profilu, szukanie, własny post, zaproszenia, pusto, cisza, błędy, gość, samouczek | ekran | 003, 006, 008, 017, 019, 033, 041, 043, 048, 061, 078, 081, 093, 097, 100, 101, 106, 110, 111, 121, 130, 131, 132, 135, 136, 137 |
| Profil innej osoby | `/athlete/social/profile/:id` | ukryty dla znajomych i dla wszystkich, serie / zmęczenie / siła, partia mięśni, linki | ekran | 003, 004, 006, 008, 010, 012, 017, 021, 022, 023, 041, 042, 048, 056, 057, 070, 073, 078, 081, 083, 095, 101, 107, 115, 121, 122, 127, 131, 133, 134, 135 |
| Osiągnięcia w profilu | `/athlete/social/profile/:id/achievements` | lista, brak | ekran | 002, 005, 006, 023, 048, 081, 082, 083, 095, 115, 121, 122 |
| Wyzwania | `/athlete/challenges` | zaproszenie, trwające, wysłane, historia, gość | ekran | 003, 006, 008, 010, 017, 018, 033, 041, 057, 065, 104, 131 |
| Szczegóły wyzwania | `/athlete/challenges/:id` | 7 stanów: od zaproszenia po wygraną, przegraną, odrzucone i wygasłe | ekran | 003, 006, 008, 010, 017, 020, 041, 048, 057, 074, 100, 112, 124, 131 |
| Zdrowie | `/athlete/health` | 3 okresy, 2 metryki, ponowne połączenie, brak danych | ekran | 006, 056, 058, 100, 101, 116, 121, 134 |
| Dieta | `/athlete/diet` | dni planu, brak planu, błąd planu, przepisy | ekran | 003, 004, 006, 007, 008, 011, 020, 028, 032, 037, 038, 042, 043, 048, 054, 055, 056, 057, 058, 059, 073, 075, 076, 080, 082, 084, 087, 090, 100, 101, 103, 109, 110, 111, 114, 117, 118, 137 |
| Ćwiczenia | `/athlete/exercises` | lista i siatka, filtry, sortowanie, warianty, brak wyników | ekran | 003, 020, 031, 041, 042, 048, 054, 056, 061, 070, 091, 102, 103, 106, 110, 125, 128, 131, 132, 135, 136 |
| Szczegóły ćwiczenia | `/athlete/exercise/:id` | z opisem i bez, brak | ekran | 004, 006, 032, 037, 095 |
| Cele i nagrody | `/athlete/goals` | 4 zakładki, menu celu, za mało monet, trofea, kadrowanie, gratulacje, gość | ekran | 003, 006, 008, 012, 013, 018, 020, 024, 025, 028, 034, 037, 047, 060, 062, 072, 076, 079, 081, 087, 101, 102, 105, 107, 109, 111, 115, 124, 125, 126, 132, 135, 136 |
| Nawodnienie | `/athlete/hydration` | dziś, dzień wcześniejszy, 7 i 30 dni, cofnięcie, błąd zapisu | ekran | 008, 055, 075, 087, 098, 101 |
| Nawyki | `/athlete/habits` | tydzień i miesiąc, 3 rodzaje częstotliwości, zapis, błąd, kolejka offline | ekran | 003, 020, 024, 035, 040, 041, 042, 055, 056, 061, 086, 087, 096, 098, 108, 109, 110, 120, 125, 130, 132, 136 |
| Historia i kalendarz | `/athlete/history` | 7 filtrów, tydzień i miesiąc, 5 rodzajów wpisów, sesja z trenerem jako trener i sportowiec | ekran | 001, 003, 006, 018, 041, 042, 043, 053, 058, 060, 066, 072, 076, 078, 084, 096, 113, 120, 121, 123, 125, 126, 135 |
| Szczegóły treningu | `/athlete/history/:id` | podsumowanie, edycja, podsumowanie trenera, zdjęcie, dziennik interwału | ekran | 001, 003, 006, 010, 012, 018, 024, 028, 031, 038, 041, 042, 043, 048, 051, 052, 055, 061, 066, 069, 073, 076, 077, 080, 082, 083, 090, 091, 095, 102, 103, 105, 106, 109, 110, 115, 119, 121, 122, 127, 131, 135, 136 |
| Strefa wiedzy | `/athlete/knowledge-zone` | kategorie, szukanie, brak wyników, trener | ekran | 004, 032, 076, 078, 106, 109, 110, 130 |
| Artykuły trenera | `/athlete/knowledge-zone/manage` | statusy, kategorie, sortowanie, menu, brak wyników | ekran | 078, 106, 131 |
| Nowy artykuł | `/athlete/knowledge-zone/manage/new` | edycja i podgląd, HTML, przepis, walidacja, link, wyczyszczenie | ekran | 004, 006, 008, 032, 043, 076, 091, 109, 110, 117, 136, 137 |
| Edycja artykułu | `/athlete/knowledge-zone/manage/:id` | edycja i podgląd, HTML, link, zapis wyłączony i aktywny | ekran | 004, 006, 008, 032, 043, 076, 091, 109, 110, 117, 136, 137 |
| Artykuł | `/athlete/knowledge-zone/:id` | artykuł, przepis, lista zakupów, dodanie do dziennika | ekran | 003, 004, 006, 007, 008, 011, 012, 032, 043, 048, 050, 054, 055, 056, 075, 076, 082, 085, 087, 095, 103, 109, 110, 117, 118, 137 |
| Trening | `/athlete/log` | start, lista i karuzela, przerwa, superseria, zakończenie, zapis, pusty trening, wznowienie, limit czasu, plany, interwały, Spotify, regeneracja, błąd zapisu | ekran | 003, 004, 006, 007, 008, 010, 011, 012, 017, 018, 020, 022, 024, 031, 035, 041, 042, 043, 048, 052, 054, 055, 059, 060, 063, 064, 065, 066, 067, 070, 075, 076, 078, 079, 082, 090, 091, 096, 102, 103, 105, 106, 107, 109, 110, 111, 112, 113, 115, 119, 121, 122, 123, 125, 128, 131, 132, 135, 136, 137, 138 |
| Mapa siłowni | `/athlete/map` | szukanie, brak wyników, karta siłowni, blisko mnie | ekran | 042, 096, 101, 107, 111, 112, 122 |
| Kalorie | `/athlete/nutrition` | 4 stany propozycji celu, 7 stanów celu, dodawanie jedzenia (zdjęcie, kod, szukanie, dania, wpis ręczny), kopiowanie dnia | ekran | 003, 006, 007, 008, 011, 018, 038, 043, 048, 054, 055, 056, 059, 060, 062, 075, 078, 079, 080, 082, 087, 090, 100, 101, 107, 117, 122, 136, 137 |
| Pomiary | `/athlete/measurements` | wykres i okresy, zdjęcia obok i suwak, zapis, błąd | ekran | 003, 006, 008, 027, 041, 042, 043, 055, 056, 070, 078, 079, 080, 089, 096, 098, 108, 125, 126, 133, 134 |
| Menu | `/athlete/menu` | gość, trener, śnieg, szukanie, powiadomienia, szybkie dodawanie | ekran | 006, 008, 020, 033, 043, 081, 085, 089, 114, 124, 125 |
| Zwierzak | `/athlete/pet` | adopcja, 4 zakładki, skrzynia, przebieranie, pokój, gość | ekran | 003, 008, 018, 019, 024, 026, 054, 058, 087, 115, 124 |
| Plany | `/athlete/plans` | karty planów, start planu, wybór dni | ekran | 003, 006, 010, 041, 055, 067, 079, 107, 119, 135 |
| Wykresy | `/athlete/progress` | 4 zakładki, 5 okresów, wybór ćwiczenia, pusto | ekran | 006, 012, 034, 056, 070, 077, 096, 101, 102, 115, 122, 127, 133, 134 |
| Podsumowanie | `/athlete/recap` | tydzień i miesiąc, poprzednie okresy | ekran | 001, 003, 038, 056, 061, 115, 133, 135 |
| Bieganie | `/athlete/running` | źródła, synchronizacja, trening w toku, start, import GPX z błędem, bieg ręczny | ekran | 003, 006, 008, 011, 017, 018, 020, 023, 030, 033, 038, 041, 043, 048, 050, 054, 057, 058, 059, 060, 065, 071, 076, 078, 096, 099, 101, 104, 105, 109, 112, 123, 126, 131, 134, 135, 138 |
| Nagrywanie biegu | `/athlete/running/record` | start, bieg, pauza, cel, głosowy trener, zapis, błąd, odrzucenie, przerwany bieg | ekran | 006, 016, 020, 028, 043, 063, 064, 113, 123, 128, 135 |
| Bieg ze Stravy | `/athlete/running/strava/:id` | strefy, tempo progowe, mapa na pełnym ekranie, błąd | ekran | 001, 004, 018, 028, 030, 039, 057, 058, 073, 076, 078, 080, 095, 100, 112, 116, 123, 138 |
| Szczegóły biegu | `/athlete/running/:id` | strefy, tempo progowe, mapa, kilometry, podsumowanie trenera | ekran | 004, 018, 028, 030, 039, 057, 058, 069, 073, 078, 080, 095, 112, 123 |
| Rower | `/athlete/cycling` | historia, jazda na zewnątrz i stacjonarna | ekran | 003, 006, 018, 033, 038, 041, 043, 048, 058, 065, 078, 096, 116, 135 |
| Szczegóły jazdy | `/athlete/cycling/:id` | dane, notatki, usunięcie | ekran | 001, 002, 004, 058, 073, 076, 095, 116, 125, 135 |
| Pompki | `/athlete/pushups` | plan, test, poziomy, historia, poradnik | ekran | 003, 004, 007, 011, 054, 070, 078, 084, 089, 096, 113, 119, 125, 135 |
| Sesja pompek | `/athlete/pushups/session` | dotyk i przycisk, przerwa, test, ocena, zakończenie, przerwanie | ekran | 004, 007, 017, 054, 056, 064, 102, 113, 119, 135 |
| Sesja interwałów | `/athlete/intervals/session` | odliczanie, praca, przerwa, pauza, wznowienie, konflikt sesji, ocena, zły klucz | ekran | 004, 043, 054, 056, 061, 062, 064, 101, 102, 119, 135 |
| Szablony trenera | `/athlete/templates` | treningi i plany, formularz treningu, formularz planu, usunięcie, brak | ekran | 003, 005, 031, 041, 042, 043, 048, 051, 072, 082, 091, 097, 102, 103, 106, 107, 110, 125, 131, 132, 135 |
| Znajdź trenera | `/athlete/trainers` | filtry, brak wyników, mój trener, wyróżniony, gość, trener | ekran | 001, 004, 006, 020, 068, 076, 085, 092, 096, 106, 110, 112, 114, 131, 132, 138 |
| Profil trenera | `/athlete/trainers/:id` | mój trener, zapytanie wysłane, nowe zapytanie, galeria | ekran | 003, 004, 006, 008, 037, 041, 043, 048, 049, 060, 073, 085, 095, 101, 110, 112, 114, 130, 138, 139 |
| Panel trenera | `/athlete/trainer-panel` | bez podopiecznych, z podopiecznymi, wejście bez roli | ekran | 001, 004, 005, 033, 096, 101, 103, 131, 135 |
| Podopieczny | `/athlete/trainer-panel/:id` | 4 zakładki, bez danych | ekran | 004, 005, 006, 018, 021, 022, 023, 034, 048, 053, 058, 066, 072, 073, 076, 078, 081, 083, 101, 114, 115, 120, 121, 122, 123, 125, 126, 135 |
| Mój program | `/athlete/workout-plans` | aktywne i archiwum, dzień planu, bez trenera, plan publiczny, zakończenie | ekran | 003, 004, 006, 010, 013, 018, 024, 032, 037, 041, 043, 055, 066, 067, 073, 079, 085, 096, 107, 113, 114, 118, 119, 120, 135 |
| Ustawienia | `/athlete/settings` | gość, trener, integracje, zgody, limit, brak połączenia, offline | ekran | 003, 004, 006, 008, 020, 036, 041, 042, 043, 056, 062, 079, 089, 097, 117, 125, 126, 135 |
| Sklep | `/athlete/shop` | kategorie, produkt, galeria | ekran | 006, 010, 017, 076, 109 |
| Lista zakupów | `/athlete/shopping-list` | do kupienia, kupione, dodawanie | ekran | 001, 013, 024, 028, 042, 060, 076, 086, 087, 096, 101, 111, 117, 118 |
| Co nowego | `/athlete/whats-new` | lista nowości | ekran | 006, 015, 032, 046, 059, 096 |
| Ty | `/athlete/you` | 3 zakładki statystyk, zakresy, zmęczenie i siła, zdjęcie, siłownie, gość, trener, niepełny profil | ekran | 001, 003, 006, 023, 041, 042, 046, 054, 057, 059, 061, 071, 090, 096, 101, 115, 121, 133, 134, 135, 137 |
| Edycja profilu | `/athlete/you/edit` | gość, trener, zapis w toku, zmiana adresu e-mail | ekran | 019, 042, 050, 054, 071, 103, 108, 135, 137 |
| Szablony treningów | `/athlete/workouts` | lista i siatka, zakres, kategorie, sortowanie, trening w toku, brak wyników, samouczek | ekran | 003, 006, 007, 020, 042, 044, 045, 049, 054, 059, 063, 067, 070, 071, 076, 084, 093, 096, 101, 102, 104, 106, 109, 110, 112, 113, 125, 131, 135, 136 |
| Nowy szablon | `/athlete/workouts/create` | pusty, szkic, walidacja, niezapisane zmiany | ekran | 003, 006, 010, 031, 041, 042, 043, 048, 051, 055, 061, 066, 077, 080, 082, 091, 102, 103, 105, 106, 110, 111, 131, 135, 136 |
| Szczegóły szablonu | `/athlete/workouts/:id` | trening w toku, zaplanowanie | ekran | 004, 006, 037, 043, 049, 054, 063, 071, 073, 084, 090, 095, 113, 122, 135, 136 |
| Edycja szablonu | `/athlete/workouts/:id/edit` | serie, menu serii, superseria, tempo i wskazówka, walidacja | ekran | 001, 003, 006, 010, 031, 041, 042, 043, 048, 051, 055, 066, 077, 080, 082, 091, 095, 102, 103, 105, 106, 110, 131, 135, 136 |

Te problemy siedzą też we wspólnych komponentach i nagłówku, więc widać je również na ekranach, przy których nie ma ich w tabeli: DA-001, DA-009, DA-018, DA-019, DA-020, DA-034, DA-038, DA-042, DA-077, DA-109, DA-120, DA-133.

## Pokrycie: arkusze, okna i menu

138 z 138 nakładek. „Ekran” znaczy: otwarta w ciemnym i jasnym motywie. „Zgodny” znaczy: poza uwagami do wspólnych komponentów nic nie znalazłem.

| Nakładka | Rodzaj | Miejsce | Sprawdzono | Znaleziska DA- |
| --- | --- | --- | --- | --- |
| Poddać wyzwanie? | potwierdzenie | `pages/athlete/ChallengeDetail.tsx:242` | ekran | zgodny |
| Usunąć tę jazdę? | potwierdzenie | `pages/athlete/CyclingDetail.tsx:106` | ekran | 125 |
| Usunąć ten cel? | potwierdzenie | `pages/athlete/Goals.tsx:347` | ekran | 125 |
| Opcje nawyku | menu | `pages/athlete/Habits.tsx:428` | ekran | zgodny |
| Usunąć ten nawyk? | potwierdzenie | `pages/athlete/Habits.tsx:829` | ekran | 125, 136 |
| Dodaj lub edytuj nawyk | arkusz | `pages/athlete/Habits.tsx:841` | ekran | 003, 040, 041, 055, 061, 098, 108, 109, 110, 132 |
| Usunąć ten trening? | potwierdzenie | `pages/athlete/History.tsx:553` | ekran | 121, 125 |
| Zdjęcie z treningu | arkusz | `pages/athlete/HistoryDetail.tsx:796` | ekran | 083 |
| Masz niezakończone interwały | okno | `pages/athlete/IntervalSession.tsx:543` | ekran | 062 |
| Odrzucić ten trening? | potwierdzenie | `pages/athlete/IntervalSession.tsx:576` | ekran | zgodny |
| Zakończyć interwały? | okno | `pages/athlete/IntervalSession.tsx:801` | ekran | 061, 062 |
| Odrzucić zmiany? | potwierdzenie | `pages/athlete/KnowledgeZoneEditor.tsx:341` | ekran | zgodny |
| Sortowanie artykułów | menu | `pages/athlete/KnowledgeZoneManage.tsx:238` | ekran | zgodny |
| Opcje artykułu | menu | `pages/athlete/KnowledgeZoneManage.tsx:296` | ekran | zgodny |
| Usunąć artykuł? | potwierdzenie | `pages/athlete/KnowledgeZoneManage.tsx:331` | ekran | zgodny |
| Wybór RIR | dymek | `pages/athlete/Log.tsx:1512` | ekran | 007, 052, 109 |
| Usunąć ćwiczenie? | potwierdzenie | `pages/athlete/Log.tsx:2055` | ekran | 042 |
| Usunąć serię? | potwierdzenie | `pages/athlete/Log.tsx:2380` | ekran | zgodny |
| Wylogować się? | potwierdzenie | `pages/athlete/Menu.tsx:413` | ekran | 125 |
| Wybór ćwiczenia do wykresu siły | lista wyboru | `pages/athlete/Progress.tsx:324` | ekran | zgodny |
| Odrzucić wynik? | potwierdzenie | `pages/athlete/PushupsSession.tsx:768` | ekran | zgodny |
| Podsumowanie biegu | arkusz | `pages/athlete/RunDetail.tsx:266` | ekran | 069 |
| Odrzucić bieg? | potwierdzenie | `pages/athlete/RunRecord.tsx:548` | ekran | zgodny |
| Wylogować konto gościa? | potwierdzenie | `pages/athlete/Settings.tsx:34` | ekran | 125 |
| Produkt w sklepie | arkusz | `pages/athlete/Shop.tsx:114` | ekran | 006, 109 |
| Usuń trening | potwierdzenie | `pages/athlete/Templates.tsx:202` | ekran | 125 |
| Usuń plan | potwierdzenie | `pages/athlete/Templates.tsx:250` | ekran | 125 |
| Dzień planu | arkusz | `pages/athlete/WorkoutPlans.tsx:112` | ekran | 003, 041, 043, 066, 113 |
| Zakończyć plan? | potwierdzenie | `pages/athlete/WorkoutPlans.tsx:297` | ekran | zgodny |
| Usunąć plan z archiwum? | potwierdzenie | `pages/athlete/WorkoutPlans.tsx:503` | ekran | zgodny |
| Sortowanie szablonów | menu | `pages/athlete/Workouts.tsx:348` | ekran | zgodny |
| Usunąć szablon? | potwierdzenie | `pages/athlete/Workouts.tsx:508` | ekran | 125 |
| Poziom planu | lista wyboru | `components/admin/plan-form.tsx:138` | ekran | 051, 072 |
| Trening w dniu planu | lista wyboru | `components/admin/plan-form.tsx:263` | ekran | 051, 072 |
| Poziom treningu | lista wyboru | `components/admin/workout-form.tsx:167` | ekran | 051, 072 |
| Typ serii w starym formularzu | lista wyboru | `components/admin/workout-form.tsx:342` | ekran | 051, 072 |
| Rzuć wyzwanie | arkusz | `components/challenges/ChallengeSheet.tsx:136` | ekran | 003, 006, 008, 017, 041 |
| Opcje rozmowy | menu | `components/chat/ChatView.tsx:100` | ekran | zgodny |
| Usunąć tę rozmowę? | potwierdzenie | `components/chat/ChatView.tsx:125` | ekran | zgodny |
| Podgląd dokumentu z czatu | arkusz | `components/chat/DocumentPreview.tsx:107` | ekran | 100 |
| Nowa wiadomość | arkusz | `components/chat/NewConversationDialog.tsx:68` | ekran | 003, 006, 007, 101, 102, 109 |
| Jazda wpisana ręcznie | arkusz | `components/cycling/ManualRideSheet.tsx:198` | ekran | 003, 006, 041, 043, 048, 116, 135 |
| Zakres podsumowania | arkusz | `components/dashboard/SummaryRangeDialog.tsx:107` | ekran | 041, 061, 071, 134 |
| Zgłoś błąd | arkusz | `components/feedback/FeedbackSheet.tsx:93` | ekran | 008, 043 |
| Potwierdź odbiór nagrody | arkusz | `components/gamification/RewardsGrid.tsx:198` | ekran | 062, 125, 136 |
| Opcje celu | menu | `components/goals/GoalCard.tsx:112` | ekran | zgodny |
| Dodaj lub edytuj cel | arkusz | `components/goals/GoalFormSheet.tsx:195` | ekran | 006, 079, 105 |
| Zaktualizuj postęp | arkusz | `components/goals/GoalFormSheet.tsx:353` | ekran | 006, 105 |
| Udostępnij cel | arkusz | `components/goals/ShareGoalDialog.tsx:119` | ekran | 003, 135 |
| Nowe trofeum | arkusz | `components/goals/TrophyGallery.tsx:85` | ekran | 008, 079, 105, 126 |
| Podgląd trofeum | arkusz | `components/goals/TrophyGallery.tsx:224` | ekran | zgodny |
| Odrzucić zmiany? | potwierdzenie | `components/history/WorkoutLogEditor.tsx:143` | ekran | zgodny |
| Dodaj lub zmień napój | arkusz | `components/hydration/DrinkSheet.tsx:41` | ekran | 008, 055, 075 |
| Ustawienia nawodnienia | arkusz | `components/hydration/HydrationSettingsSheet.tsx:39` | ekran | 008 |
| Nowy interwał | arkusz | `components/intervals/IntervalEditorSheet.tsx:242` | ekran | 011, 041, 055, 135 |
| Szczegóły interwału | arkusz | `components/intervals/IntervalsSection.tsx:151` | ekran | 003, 043, 113 |
| Przywrócić oryginał? | potwierdzenie | `components/intervals/IntervalsSection.tsx:360` | ekran | 125 |
| Dodaj link | arkusz | `components/knowledge/ArticleBodyEditor.tsx:397` | ekran | zgodny |
| Nowy pomiar | arkusz | `components/measurements/AddMeasurementSheet.tsx:177` | ekran | 003, 006, 008, 041, 042, 043, 055, 079, 080, 098, 108, 126 |
| Usunąć ten pomiar? | potwierdzenie | `components/measurements/MeasurementHistory.tsx:150` | ekran | 125 |
| Wybór zdjęcia do porównania | lista wyboru | `components/measurements/PhotoComparison.tsx:181` | ekran | zgodny |
| Powiadomienia | arkusz | `components/notifications/NotificationBell.tsx:86` | ekran | 041, 059, 060, 078 |
| Dodaj jedzenie | arkusz | `components/nutrition/AddFoodDialog.tsx:385` | ekran | 003, 006, 008, 043, 060, 075, 078, 079, 087, 101, 107, 117, 136 |
| Przepis do dziennika | arkusz | `components/nutrition/AddRecipeSheet.tsx:128` | ekran | 003, 008, 043, 087, 117 |
| Wpis w dzienniku jedzenia | arkusz | `components/nutrition/EntrySheet.tsx:34` | ekran | 003, 087 |
| Dzienny cel kalorii | arkusz | `components/nutrition/GoalSheet.tsx:47` | ekran | 006, 008, 043, 054, 055, 075, 080, 087, 122 |
| Zapisz jako posiłek | arkusz | `components/nutrition/SaveMealSheet.tsx:39` | ekran | 003, 008, 043, 048, 087, 136 |
| Niezapisane zmiany | arkusz | `components/offline-banner.tsx:116` | ekran | zgodny |
| Usunąć niezapisane zmiany? | potwierdzenie | `components/offline-banner.tsx:138` | ekran | zgodny |
| Na pewno pominąć? | okno | `components/onboarding/SkipOnboardingDialog.tsx:32` | ekran | 003, 006, 062 |
| Profil zwierzaka | arkusz | `components/pet/PetProfileSheet.tsx:77` | ekran | 003 |
| Typ konta | arkusz | `components/profile/AccountTypeSection.tsx:157` | ekran | 003, 041, 043, 062 |
| Zmienić konto na konto trenera? | okno | `components/profile/AccountTypeSection.tsx:202` | ekran | 062 |
| Zmień zdjęcie profilowe | arkusz | `components/profile/AvatarUploadDialog.tsx:192` | ekran | 003, 061, 135, 137 |
| Usunąć konto? | arkusz | `components/profile/DeleteAccountRow.tsx:95` | ekran | 003, 041, 043, 079, 125, 126 |
| Ulubione siłownie | arkusz | `components/profile/FavoriteGymsSheet.tsx:60` | ekran | 003, 041, 054, 101, 135 |
| Połącz dane o zdrowiu | arkusz | `components/profile/HealthConsentSheet.tsx:68` | ekran | zgodny |
| Usunąć dane o zdrowiu? | potwierdzenie | `components/profile/HealthIntegrationsSection.tsx:875` | ekran | 125 |
| Zmień hasło | arkusz | `components/profile/PasswordRow.tsx:116` | ekran | 003, 041, 043 |
| Sesja pompek z historii | arkusz | `components/pushups/PushupsHistory.tsx:63` | ekran | 003 |
| Usunąć ten wpis? | potwierdzenie | `components/pushups/PushupsHistory.tsx:134` | ekran | 125 |
| Poziomy pompek | arkusz | `components/pushups/PushupsLevelSheet.tsx:37` | ekran | 003, 007 |
| Ustawienia pompek | arkusz | `components/pushups/PushupsSettingsSheet.tsx:92` | ekran | 003, 011, 054, 084 |
| Dodaj | arkusz | `components/quick-add-sheet.tsx:448` | ekran | 003, 055, 059, 081, 112, 117 |
| Gratulacje | pełny ekran | `components/rewards/CelebrationPopup.tsx:182` | ekran | 006, 109 |
| Import biegu z GPX | arkusz | `components/running/ImportRunSheet.tsx:105` | ekran | 003, 006, 041, 043, 058, 105 |
| Dodaj bieg ręcznie | arkusz | `components/running/ManualRunSheet.tsx:122` | ekran | 003, 006, 008, 041, 043, 048, 071, 099, 126, 135 |
| Tempo progowe | dymek | `components/running/PaceDistribution.tsx:66` | ekran | 039 |
| Rozpocznij bieg | arkusz | `components/running/StartRunDialog.tsx:105` | ekran | 003, 109 |
| Wydarzenie z kalendarza | arkusz | `components/schedule/EventSheet.tsx:226` | ekran | 003, 041, 043, 053, 113 |
| Szczegóły sesji z trenerem | arkusz | `components/schedule/SessionDetailsDialog.tsx:186` | ekran | 053, 072, 125, 126, 135 |
| Status sesji | lista wyboru | `components/schedule/SessionDetailsDialog.tsx:236` | kod: tylko dla trenera, a aplikacja zawsze przekazuje `isTrainer={false}` | zgodny |
| Usunąć sesję? | potwierdzenie | `components/schedule/SessionDetailsDialog.tsx:321` | kod: tylko dla trenera, a aplikacja zawsze przekazuje `isTrainer={false}` | 125 |
| Kadrowanie zdjęcia | arkusz | `components/shared/ImageCropDialog.tsx:141` | ekran | 003, 135 |
| Powiększone zdjęcie | arkusz | `components/shared/ImageLightbox.tsx:41` | ekran | 083, 107 |
| Udostępnij jako Story | arkusz | `components/shared/ShareStoryDialog.tsx:116` | ekran | 003, 061, 135 |
| Menu starej karty ćwiczenia | menu | `components/shared/exercises/ExerciseCard.tsx:102` | kod: komponent nieużywany | 088 |
| Menu ćwiczenia | menu | `components/shared/exercises/ExerciseCardParts.tsx:152` | ekran | 128, 132 |
| Szczegóły ćwiczenia | arkusz | `components/shared/exercises/ExerciseDetailDialog.tsx:269` | ekran | 003, 006, 128 |
| Sortowanie ćwiczeń | menu | `components/shared/exercises/ExerciseFilters.tsx:155` | ekran | zgodny |
| Filtry ćwiczeń | arkusz | `components/shared/exercises/ExerciseFilters.tsx:195` | ekran | 003, 041, 091, 106, 131 |
| Dodaj lub edytuj ćwiczenie | arkusz | `components/shared/exercises/ExerciseForm.tsx:215` | ekran | 003, 041, 054, 056, 061, 132, 135, 136 |
| Usunąć to ćwiczenie? | potwierdzenie | `components/shared/exercises/ExercisesListView.tsx:391` | ekran | 125, 136 |
| Usunąć WSZYSTKIE ćwiczenia? | potwierdzenie | `components/shared/exercises/ExercisesListView.tsx:409` | kod: tylko administrator w osobnej aplikacji | 125 |
| Postęp w ćwiczeniu | arkusz | `components/shared/exercises/ProgressDialog.tsx:108` | ekran | 003, 020, 070, 102 |
| Film z profilu | arkusz | `components/social/AthleteProfileSections.tsx:428` | ekran | 083 |
| Utwórz nowy post | arkusz | `components/social/CreatePostDialog.tsx:160` | ekran | 061, 135, 136 |
| Podgląd posta | arkusz | `components/social/DiscoverGrid.tsx:249` | ekran | 041 |
| Usunąć ten post? | potwierdzenie | `components/social/DiscoverGrid.tsx:278` | ekran | zgodny |
| Edytuj Post | arkusz | `components/social/EditPostDialog.tsx:91` | ekran | 003, 048, 061, 132, 135, 136 |
| Okres statystyk mięśni | menu | `components/social/OpenGymStatsSections.tsx:288` | ekran | zgodny |
| Opcje znajomego | menu | `components/social/PeopleTab.tsx:236` | ekran | zgodny |
| Usunąć ze znajomych? | potwierdzenie | `components/social/PeopleTab.tsx:313` | ekran | zgodny |
| Opcje posta | menu | `components/social/PostCard.tsx:128` | ekran | zgodny |
| Zapytaj o współpracę | arkusz | `components/trainers/TrainerInquirySheet.tsx:68` | ekran | 003, 008, 041, 043 |
| Co nowego | arkusz | `components/whats-new/WhatsNewHost.tsx:85` | ekran | 015, 041 |
| Wybierz ćwiczenie | arkusz | `components/workout/AddExerciseSheet.tsx:181` | ekran | 031 |
| Podsumowanie treningu | arkusz | `components/workout/CoachSummaryDialog.tsx:64` | ekran | 069 |
| Odrzucić trening? | potwierdzenie | `components/workout/FinishWorkoutView.tsx:182` | ekran | 138 |
| Kalkulator talerzy | arkusz | `components/workout/PlateCalculator.tsx:77` | ekran | 003, 041, 054, 075, 090, 122 |
| Start planu publicznego | arkusz | `components/workout/PublicPlans.tsx:154` | ekran | 003, 006, 041, 055, 079 |
| Kolejność dni | arkusz | `components/workout/PublicPlans.tsx:243` | ekran | 003, 041 |
| Oznacz jako wykonany | arkusz | `components/workout/PublicPlans.tsx:354` | ekran | 003 |
| Opcje serii | arkusz | `components/workout/SetActionsSheet.tsx:179` | ekran | 003, 006, 010, 055 |
| Wybierz typ serii | arkusz | `components/workout/SetTypeModal.tsx:67` | kod: komponent nieużywany | 088 |
| Podgląd szablonu | arkusz | `components/workout/TemplateCards.tsx:172` | ekran | 003, 113 |
| Niezapisane zmiany | okno | `components/workout/UnsavedChangesDialog.tsx:29` | ekran | 061 |
| Przegląd treningu | arkusz | `components/workout/WorkoutOverviewSheet.tsx:77` | ekran | 006, 012, 017, 041, 042, 109 |
| Zakończyć trening? | okno | `components/workout/WorkoutTimeLimitPrompt.tsx:140` | ekran | 062 |
| Cały plan | arkusz | `components/workout/start/PlanCards.tsx:166` | ekran | 003, 041, 067 |
| Zakończyć plan? | potwierdzenie | `components/workout/start/PlanCards.tsx:221` | ekran | zgodny |
| Trening z planu trenera | arkusz | `components/workout/start/TrainingStart.tsx:248` | ekran | 041 |
| Podgląd treningu z planu | arkusz | `components/workout/start/WorkoutPreviewSheet.tsx:23` | ekran | 003, 006, 066 |
| Zaplanuj trening | arkusz | `components/workouts/ScheduleWorkoutDialog.tsx:137` | ekran | 049, 054, 071, 084, 135, 136 |
| Opcje szablonu | menu | `components/workouts/WorkoutCard.tsx:75` | ekran | 113 |
| Opcje ćwiczenia | menu | `components/workouts/editor/ExerciseSeriesItem.tsx:209` | ekran | zgodny |
| Więcej opcji serii | menu | `components/workouts/editor/ExerciseSeriesItem.tsx:352` | ekran | zgodny |
| Usunąć ćwiczenie lub serie? | potwierdzenie | `components/workouts/editor/WorkoutEditorForm.tsx:251` | ekran | zgodny |

## Pokrycie: elementy globalne i role

| Element | Stany | Sprawdzono | Znaleziska |
| --- | --- | --- | --- |
| Nagłówek i dolna nawigacja | każda trasa, powrót, liczniki, tablet | ekran | DA-001, DA-009 |
| Brak sieci | brak sieci, czekające zmiany, zmiana odrzucona | ekran | DA-028, DA-035 |
| Trwający trening i interwały | pasek na dole, Dziś, Trening | ekran; wersja natywna z kodu | DA-006, DA-063 |
| Samouczek | 57 adresów, 245 kroków | ekran: wszystkie kroki w ciemnym motywie, w jasnym wybrane | DA-046, DA-093, DA-130 |
| Zgoda na analitykę | pierwsze uruchomienie | ekran | zgodny |
| Komunikaty | sukces, błąd, cofnij, trzy naraz | ekran | DA-087, DA-135 |
| Gratulacje i konfetti | odznaka, poziom, skrzynka, kilka naraz | ekran; ruch z kodu | DA-006, DA-109 |
| Śnieg i Halloween | włączone w ustawieniach publicznych | ekran; ruch z kodu | zgodny |
| Co nowego | okno po aktualizacji, ekran z historią | ekran | DA-015, DA-041 |
| Reklamy | miniatura, karta, pełna szerokość | ekran | DA-010 |
| Awaria ekranu | błąd w kodzie ekranu | ekran | zgodny |
| Role | gość, sportowiec, sportowiec z trenerem, trener | ekran | DA-068, DA-090, DA-094 |
| Widżety Androida | 5 układów | kod | DA-140, DA-141, DA-142 |

## Do decyzji

Tu wzorzec przeczy sam sobie albo milczy, więc od Twojej odpowiedzi zależy, do czego równać ekrany. Ostatnia kolumna to moja rekomendacja.

| Temat | Stan dziś | Rekomendacja |
| --- | --- | --- |
| Opis systemu | `README.md:31, 95, 99, 102` opisuje system „Sztanga”, kroje Barlow i Figtree, kolumnę 480 px i nieistniejący `DailyBar.tsx`. Kod używa „Magazynu”, Archivo i 540 px. | Przepisać README na „Magazyn”. |
| Zapasowy krój | `globals.css:926, 980, 1504, 1818` odwołuje się do nieużywanego `Figtree Variable`. | Zamienić na krój podstawowy. |
| Szerokość arkusza | Arkusze mają najwyżej 480 px, a kolumna aplikacji 540 px, więc na szerszym telefonie arkusz jest węższy od ekranu. | Arkusz na szerokość kolumny (`--column-max`). |
| Skala promieni | `rounded-lg` i `rounded-xl` to te same 8 px, a `rounded-2xl` 12 px. Nazwy sugerują różnicę, której nie ma. | Zostawić wartości, w opisie systemu podać jedną nazwę na każdą. |
| Tytuł okna i arkusza | `AlertDialogTitle` ma 18 px i półgrubą czcionkę, `SheetTitle` 20 px i pogrubioną. | Wszędzie 20 px, pogrubione. |
| Kafle czy lista z liniami | Podobne listy są raz kaflami na tle karty, raz wierszami z cienką linią. | Kafel dla rzeczy, którą się otwiera; linia dla wierszy danych. |
| Kolor `volt` | Wynik, ale też wybrany element i kropka przerwy w interwałach (`components/intervals/IntervalStructure.tsx:8`, `components/intervals/interval-colors.ts:8`). | `volt` dla wyniku i wybranego elementu. Przerwa w kolorze neutralnym. |
| Kolor `food` | Jedzenie, rekordy, trofea, monety i ostrzeżenia. | Osobne tokeny dla nagrody i ostrzeżenia. |
| Góra ekranu | Zdjęcie na całą szerokość albo barwny kafel, bez reguły. | Zdjęcie dla treści (trener, artykuł, bieg), kafel dla narzędzi. |
| Słowniczek | e-mail / email, awatar / avatar, nick / nickname, Strefa / Baza wiedzy, Wyzwanie / Challenge. | E-mail, awatar, nick, Baza wiedzy, Wyzwanie. |
| Skala wysiłku w serii | Lista zapisuje RIR (ile powtórzeń zostało), karuzela RPE (wysiłek w skali do 10). | RIR: łatwiej je wyjaśnić jednym zdaniem. |
| Brak wartości | Raz „—”, raz „–”, raz „-”. | „—” w całej aplikacji. |
| Zły adres | Nieznany adres bez komunikatu przenosi na „Dziś” (`App.tsx:299`). | Zostawić, ale pokazać krótki komunikat. |

## Stany niewyrenderowane

Tych fragmentów nie zobaczyłem na ekranie, oceniłem je tylko z kodu. Listę wyznacza pomiar wykonanych linii, więc obejmuje też drobiazgi, na przykład jedną ikonę w warunku.

<details><summary>Nieużywany kod: 27 fragmentów</summary>

Komponenty, których aplikacja nigdzie nie pokazuje.

- `components/animate-reveal.tsx:25, 34`
- `components/gamification/AchievementNotification.tsx:58-87, 96`
- `components/motion/index.tsx:195, 234, 297, 315`
- `components/shared/exercises/ExerciseCard.tsx:62-80, 89-113, 121-149`
- `components/ui/command.tsx:30-32, 44-46, 76, 105, 134`
- `components/workout/ExerciseProgressIndicator.tsx:49, 57-72, 82-84, 101-110, 117-122`
- `components/workout/SetTypeModal.tsx:46-49, 62-80, 91-108, 117-123, 140, 162`

</details>

<details><summary>Części wspólnych komponentów: 23 fragmenty</summary>

Podmenu, strzałki karuzeli, etykiety grup i podobne elementy. Żaden obejrzany ekran ich nie pokazał.

- `components/ui/alert.tsx:26, 39, 51`
- `components/ui/carousel.tsx:205, 220-221, 234, 249-250`
- `components/ui/day-strip.tsx:62`
- `components/ui/dropdown-menu.tsx:27, 37, 47, 99, 108-110, 176`
- `components/ui/multi-select.tsx:64-66, 79`
- `components/ui/photo-banner.tsx:84-86, 106`
- `components/ui/select.tsx:106, 141`
- `components/ui/sheet.tsx:98`
- `components/ui/stat.tsx:77, 84`

</details>

<details><summary>Rysunki i ozdoby (zwierzak, ubrania, śnieg, kształty): 33 fragmenty</summary>

Warianty rysunków wybierane losowo albo zależnie od przedmiotu. Uznałem je za celowe.

- `components/dashboard/TankCard.tsx:132`
- `components/onboarding/OnboardingBackdrop.tsx:48-51`
- `components/onboarding/OnboardingPoster.tsx:84-85, 95`
- `components/pet/PetAvatar.tsx:1, 340-348, 369-374, 455-472, 488-522, 530-541, 563-583, 592-599, 608-614, 623-627, 640-664, 748, 759-776, 784-791, 870, 907-930, 964, 982-990, 999, 1014-1017, 1079-1103, 1126-1129, 1137-1140, 1173, 1180`
- `components/pet/PetRoom.tsx:1063-1064, 1157-1160, 1172`
- `components/shop/GarmentArt.tsx:28-49`

</details>

<details><summary>Tylko w aplikacji na Androida: 31 fragmentów</summary>

Przeglądarka nie udostępnia tych funkcji: Health Connect, przypomnienia, czujnik zbliżeniowy, powiadomienia systemowe.

- `components/hydration/HydrationSettingsSheet.tsx:82-84, 117, 163-168, 175-177, 186`
- `components/native-push-bridge.tsx:142, 150-157`
- `components/profile/AppSettingsSections.tsx:518, 525, 657, 664, 714, 721`
- `components/profile/HealthIntegrationsSection.tsx:172, 202-205, 310-317, 327-331, 343-353, 363-368, 376, 385-387, 774, 794`
- `components/profile/OfflineDataSection.tsx:123-138, 160-166`
- `components/pushups/PushupsSettingsSheet.tsx:175-180, 199-201, 211`
- `components/running/CoachBanner.tsx:61-90`
- `components/workout/ActiveWorkoutWidget.tsx:81-83`
- `components/workout/DetectedGym.tsx:25-39`

</details>

<details><summary>Bez tokenu mapy albo przeglądarki z WebGL: 12 fragmentów</summary>

Ekrany zastępcze mapy i powtórka trasy 3D. Kafelki mapy były zablokowane.

- `components/GymMap.tsx:53-57, 69, 96-97, 349, 392`
- `components/running/LiveRouteMap.tsx:103`
- `components/running/MapUnavailable.tsx:8-14`
- `components/running/RouteMap.tsx:268, 337-340, 349-350, 358-359`
- `components/running/RouteThumbnail.tsx:67`

</details>

<details><summary>Widok trenera w oknie sesji, którego aplikacja nie otwiera: 6 fragmentów</summary>

Aplikacja zawsze otwiera to okno jako sportowiec.

- `components/schedule/SessionDetailsDialog.tsx:202-247, 297-299, 308-313, 320-324, 333-334, 341`

</details>

<details><summary>Dymki wykresów po przytrzymaniu palcem: 16 fragmentów</summary>

Pojawiają się tylko przy dotyku wykresu.

- `components/health/health-ui.tsx:99-101`
- `components/hydration/HydrationHistory.tsx:26-28`
- `components/pushups/PushupsCharts.tsx:30-32`
- `components/social/AthleteProfileSections.tsx:226-228`
- `components/social/OpenGymStatBars.tsx:406-407, 416, 438`
- `components/ui/chart.tsx:154, 164, 198, 208-213, 233-246, 284, 297, 304-306`
- `pages/athlete/Progress.tsx:522-524`

</details>

<details><summary>Kółko w przycisku podczas zapisu: 38 fragmentów</summary>

Widoczne ułamek sekundy, zanim przyjdzie odpowiedź.

- `components/admin/plan-form.tsx:206`
- `components/admin/workout-form.tsx:227`
- `components/chat/MessageAttachments.tsx:82`
- `components/cycling/ManualRideSheet.tsx:306`
- `components/goals/GoalFormSheet.tsx:306`
- `components/goals/TrophyGallery.tsx:167`
- `components/hydration/DrinkSheet.tsx:123`
- `components/intervals/IntervalEditorSheet.tsx:330`
- `components/notifications/NotificationBell.tsx:187`
- `components/nutrition/EntrySheet.tsx:136`
- `components/nutrition/FoodParts.tsx:103`
- `components/nutrition/GoalSheet.tsx:439`
- `components/profile/AccountTypeSection.tsx:226`
- `components/profile/AvatarUploadDialog.tsx:272`
- `components/profile/ExportDataSection.tsx:31`
- `components/profile/FavoriteGymsSheet.tsx:123`
- `components/profile/HealthConsentSheet.tsx:132`
- `components/profile/IntegrationsSection.tsx:187`
- `components/profile/PasswordRow.tsx:131-138, 171-175`
- `components/quick-add-sheet.tsx:401`
- `components/running/ManualRunSheet.tsx:208`
- `components/shared/exercises/ExerciseForm.tsx:415-416, 463`
- `components/social/CreatePostDialog.tsx:260`
- `components/social/DiscoverGrid.tsx:241`
- `components/social/EditPostDialog.tsx:144`
- `components/social/NicknameSetup.tsx:168-181, 215`
- `components/social/PeopleTab.tsx:280`
- `components/workout/PublicPlans.tsx:256`
- `components/workout/WorkoutTimeLimitPrompt.tsx:154`
- `pages/athlete/IntervalSession.tsx:682`
- `pages/athlete/KnowledgeZoneArticle.tsx:374`
- `pages/athlete/KnowledgeZoneEditor.tsx:336`
- `pages/athlete/Pet.tsx:233`
- `pages/athlete/ProfileEdit.tsx:177-181, 219`

</details>

<details><summary>Wariant z animacją (przebiegi miały ograniczony ruch): 14 fragmentów</summary>

Zrzuty robiłem z ograniczonym ruchem, żeby były powtarzalne.

- `components/onboarding/steps/BirthDateStep.tsx:157`
- `components/onboarding/steps/SummaryStep.tsx:43, 53`
- `components/pet/PetCard.tsx:92-112`
- `components/pet/PetStage.tsx:160`
- `components/profile/ProfileHero.tsx:70-72, 85, 136`
- `components/quick-add-sheet.tsx:126-136`
- `components/rewards/CelebrationPopup.tsx:100, 136, 263`
- `components/trainers/TrainerProfileSections.tsx:16`
- `pages/athlete/Menu.tsx:115-130`

</details>

<details><summary>Wyłączone flagą: 1 fragment</summary>

Skróty w Menu są wyłączone w kodzie.

- `pages/athlete/Menu.tsx:359`

</details>

<details><summary>Filmy i nieudane wczytanie obrazka: 12 fragmentów</summary>

Atrapa nie miała filmów, a obrazki zawsze się wczytywały.

- `components/chat/PdfPages.tsx:74`
- `components/gyms/GymLogo.tsx:29-30`
- `components/knowledge/CoverField.tsx:47-48`
- `components/nutrition/AddFoodDialog.tsx:827`
- `components/shared/exercises/ExerciseCardParts.tsx:63-64`
- `components/shared/exercises/ExerciseDetailDialog.tsx:66-68, 76`
- `components/social/CreatePostDialog.tsx:194`
- `components/social/PostMedia.tsx:18, 47-51`
- `pages/athlete/ExerciseQuickView.tsx:71`
- `pages/athlete/Nutrition.tsx:170-172`

</details>

<details><summary>Błędy pojedynczych operacji: 21 fragmentów</summary>

Rzadkie odpowiedzi serwera dla jednej czynności.

- `components/challenges/ChallengeSheet.tsx:243, 270`
- `components/cycling/ManualRideSheet.tsx:219`
- `components/dashboard/SummaryRangeDialog.tsx:151`
- `components/gamification/RewardsGrid.tsx:142-148`
- `components/goals/GoalFormSheet.tsx:379-384`
- `components/health/HealthOverview.tsx:98, 158, 200`
- `components/health/health-ui.tsx:176-182`
- `components/knowledge/ArticleBodyEditor.tsx:426-431`
- `components/measurements/AddMeasurementSheet.tsx:290`
- `components/pushups/PushupsHistory.tsx:237`
- `components/running/RunHistoryList.tsx:121`
- `components/trainer-panel/AthleteNutritionTab.tsx:71`
- `components/workout/FormFieldWithValidation.tsx:33`
- `components/workouts/editor/ExerciseSeriesItem.tsx:243`
- `pages/athlete/Cycling.tsx:156`
- `pages/athlete/Log.tsx:2360, 2691-2692`
- `pages/athlete/RunDetail.tsx:282`

</details>

<details><summary>Pozostałe warianty danych: 252 fragmenty</summary>

Zależą od szczególnego układu danych, którego atrapa nie miała.

- `components/ads/AdSlot.tsx:85-91, 125-127, 206-210`
- `components/challenges/ChallengeCard.tsx:146`
- `components/challenges/ChallengeSheet.tsx:259, 306`
- `components/challenges/challenge-ui.tsx:138-143, 234-236`
- `components/chat/ConversationList.tsx:214, 238`
- `components/chat/DocumentPreview.tsx:50-52, 78, 142-146`
- `components/chat/MessageAttachments.tsx:90`
- `components/chat/MessageList.tsx:147`
- `components/chat/PdfPages.tsx:126-128`
- `components/cycling/ManualRideSheet.tsx:251-253`
- `components/dashboard/DailyGoals.tsx:152`
- `components/dashboard/DashboardPromos.tsx:130, 210, 283, 336`
- `components/dashboard/HydrationToday.tsx:36`
- `components/dashboard/ProfileSummary.tsx:370-374`
- `components/dashboard/summary-visuals.tsx:277-281, 348`
- `components/diet/DietParts.tsx:141, 163-169, 258-259, 305, 319, 346`
- `components/gamification/RewardsGrid.tsx:58`
- `components/goals/GoalFormSheet.tsx:72`
- `components/goals/ShareGoalDialog.tsx:156`
- `components/goals/TrophyGallery.tsx:120-122, 131, 206-207`
- `components/gyms/GymFavorites.tsx:33`
- `components/health/HealthRecoveryCard.tsx:94`
- `components/history/HistoryRow.tsx:241`
- `components/hydration/DrinkSheet.tsx:104`
- `components/hydration/HydrationHero.tsx:55`
- `components/intervals/IntervalEditorSheet.tsx:302-303`
- `components/intervals/IntervalLogDetail.tsx:48-54, 62, 122-130, 142-144, 157-158, 166-178`
- `components/intervals/IntervalsSection.tsx:56, 82-84, 92-104, 114-115, 122-123, 182, 198-199`
- `components/knowledge/ArticleCards.tsx:38-39`
- `components/layouts/AthleteLayout.tsx:161`
- `components/layouts/OnboardingLayout.tsx:40`
- `components/measurements/AddMeasurementSheet.tsx:231-239`
- `components/measurements/PhotoComparison.tsx:23-24, 79, 88-102`
- `components/notifications/NotificationBell.tsx:147-153`
- `components/nutrition/AddFoodDialog.tsx:498-504, 596-601, 608-610, 636-641, 655-665, 728-732`
- `components/nutrition/AddRecipeSheet.tsx:179-191`
- `components/nutrition/EntrySheet.tsx:110`
- `components/nutrition/FoodParts.tsx:205`
- `components/nutrition/FoodPhotoView.tsx:307`
- `components/nutrition/GoalSheet.tsx:241-242`
- `components/nutrition/ReadyMeals.tsx:132-142, 150-157, 208-210, 361-363`
- `components/onboarding/OnboardingWizard.tsx:166-167`
- `components/onboarding/steps/NameStep.tsx:64-68`
- `components/pet/ChestReveal.tsx:14-16`
- `components/pet/ItemArt.tsx:794-796`
- `components/pet/PetAdoption.tsx:101`
- `components/pet/PetCheer.tsx:43, 53`
- `components/pet/PetProfileSheet.tsx:169`
- `components/pet/PetStage.tsx:169-173`
- `components/profile/DeleteAccountRow.tsx:114, 129-132`
- `components/profile/FavoriteGymsSheet.tsx:79`
- `components/profile/IntegrationsSection.tsx:236, 243`
- `components/profile/PasswordRow.tsx:154`
- `components/profile/ProfileHero.tsx:97, 158, 166`
- `components/pushups/PushupsCharts.tsx:117-135, 143-150`
- `components/pushups/PushupsHistory.tsx:76, 190`
- `components/pushups/pushups-ui.tsx:8-10`
- `components/quick-add-sheet.tsx:534-537`
- `components/rewards/AchievementTracks.tsx:84`
- `components/rewards/CelebrationPopup.tsx:129, 241`
- `components/rewards/ConfettiBurst.tsx:127`
- `components/running/AdvancedGoalBuilder.tsx:269, 282`
- `components/running/ImportRunSheet.tsx:142-144, 158-159`
- `components/running/RunDetailSections.tsx:71, 267`
- `components/running/RunHistoryList.tsx:79`
- `components/schedule/EventSheet.tsx:54-55, 62-76`
- `components/schedule/WorkoutExerciseList.tsx:97, 106, 197`
- `components/shared/ImageLightbox.tsx:49`
- `components/shared/ShareStoryDialog.tsx:139`
- `components/shared/exercises/ExerciseDetailDialog.tsx:86, 183`
- `components/shared/exercises/ExerciseFilters.tsx:122, 168-174`
- `components/shared/exercises/ExerciseForm.tsx:342-348, 355, 434-436, 446-449`
- `components/shared/exercises/ExerciseResults.tsx:166-172`
- `components/shared/exercises/ExercisesListView.tsx:277-283`
- `components/social/AchievementsSection.tsx:44`
- `components/social/AthleteProfileSections.tsx:430`
- `components/social/CrewWeek.tsx:74`
- `components/social/DiscoverGrid.tsx:152-158, 266`
- `components/social/FeedCards.tsx:197-199, 211`
- `components/social/FriendsActivityFeed.tsx:101`
- `components/social/FriendsFeed.tsx:223-227, 312-313`
- `components/social/OpenGymStatBars.tsx:76, 425`
- `components/social/OpenGymStatsSections.tsx:308, 374, 493-498, 531-545, 552-554, 584-585, 685, 723`
- `components/trainer-panel/AthleteRewardsTab.tsx:25`
- `components/trainer-panel/PanelSections.tsx:174`
- `components/trainers/TrainerProfileSections.tsx:76`
- `components/trainers/TrainerReviews.tsx:146`
- `components/whats-new/UpdateCard.tsx:113`
- `components/workout/CarouselWorkoutView.tsx:593`
- `components/workout/CoachSummaryDialog.tsx:71, 78-87`
- `components/workout/ExerciseVariantsToggle.tsx:40-46, 53, 107-118`
- `components/workout/FinishWorkoutView.tsx:100, 107, 160`
- `components/workout/MuscleRecovery.tsx:70-71`
- `components/workout/PlanImage.tsx:40-44, 74, 119-130, 137-139`
- `components/workout/PlateCalculator.tsx:115-119`
- `components/workout/RestTimerSlide.tsx:167-168, 262`
- `components/workout/SetInfoSlide.tsx:369-374, 394, 402, 476-486`
- `components/workout/SpotifyWidget.tsx:143-154`
- `components/workout/TemplateCards.tsx:80, 219-246`
- `components/workout/WorkoutOverviewSheet.tsx:124, 181`
- `components/workout/start/PlanCards.tsx:195`
- `components/workout/start/PlanCovers.tsx:50`
- `components/workout/start/PlanWeekDays.tsx:81, 111, 122`
- `components/workout/start/TrainingRow.tsx:18`
- `components/workout/start/TrainingStart.tsx:276-281`
- `components/workouts/CreateWorkout.tsx:82`
- `components/workouts/WorkoutCard.tsx:444, 459`
- `components/workouts/editor/ExerciseSeriesItem.tsx:334-340`
- `pages/athlete/ChallengeDetail.tsx:509, 636`
- `pages/athlete/Challenges.tsx:137, 165`
- `pages/athlete/Chat.tsx:205, 219`
- `pages/athlete/Diet.tsx:132`
- `pages/athlete/Habits.tsx:297-303, 311, 941`
- `pages/athlete/HistoryDetail.tsx:617, 719`
- `pages/athlete/IntervalSession.tsx:758, 784`
- `pages/athlete/KnowledgeZoneEditor.tsx:69`
- `pages/athlete/KnowledgeZoneManage.tsx:172, 274-275`
- `pages/athlete/Log.tsx:490, 2044, 2051, 2114, 2264-2270, 2290-2296`
- `pages/athlete/Menu.tsx:77-78`
- `pages/athlete/Onboarding.tsx:22`
- `pages/athlete/ProfileAchievements.tsx:33`
- `pages/athlete/ProfileEdit.tsx:362-371`
- `pages/athlete/Progress.tsx:286-289, 361-364, 425-427, 480, 540`
- `pages/athlete/PublicProfile.tsx:170, 189, 197`
- `pages/athlete/PushupsSession.tsx:528-532, 676-691`
- `pages/athlete/RunDetail.tsx:214`
- `pages/athlete/RunRecord.tsx:356, 372-374, 387-390, 456-457`
- `pages/athlete/Running.tsx:90, 365`
- `pages/athlete/Shop.tsx:45, 56, 69, 153, 193-195`
- `pages/athlete/TrainerDetail.tsx:213-215, 223`
- `pages/athlete/WorkoutDetail.tsx:107, 150-156`
- `pages/athlete/WorkoutPlans.tsx:143-144, 254, 488-490`
- `pages/athlete/Workouts.tsx:406-415`
- `pages/athlete/You.tsx:37`

</details>

## Co celowo pominąłem

- Kolory marek Strava, Spotify i Google oraz barwy talerzy olimpijskich.
- Ciemne zdjęcia z białym tekstem, pętle tła i rysunki zwierzaka.
- Systemowy wygląd pól daty i godziny: zależy od telefonu.
- Dziwne wartości w zmyślonych danych, na przykład bardzo długi czas treningu.
