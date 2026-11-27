# #leniwakluska: app showcase (treatment)

**Format.** 1920×1080 (16:9), 30 fps, ~25 s, 128 BPM (1 beat = 0.469 s). Polish on-screen copy, no narration, music and effects synthesized in code (`tools/music.mjs`).

**Idea.** The real app (captured from localhost:5173 in guest mode at 390×844 @3x) on a phone, over sport photos that change on the beat. The phone and the photos never stand still together: when the phone holds, the background cuts; when the background holds, the phone moves.

**Route.** Montage. Every cut lands on a beat. Phone screens change like real app navigation (push, sheet, scroll).

## Beat map

| Beats | s | Shot | Phone | Background | Copy |
|---|---|---|---|---|---|
| 0–8 | 0–3.75 | HOOK: giant words left, phone right | login (the app's own "ĆWICZ MĄDRZEJ.") | cuts every beat: press, deadlift, plates, meal, runners, stairs | ĆWICZ → MĄDRZEJ. → TRENUJ → JEDZ → BIEGAJ → ROŚNIJ |
| 8–16 | 3.75–7.5 | burst: phone whips left | onboarding → 175 cm → 75 kg → "Gotowe, Kasia!" | gym photos every 2 beats | 6 PYTAŃ. 1 MINUTA. |
| 16–24 | 7.5–11.25 | phone whips right | Trening → templates → Booty & Legs → live workout | every beat | TRENUJ Z PLANEM. |
| 24–28 | 11.25–13.1 | **THE STOP**: camera pushes into the set row | live workout ×2.2 | deadlift-dark, dimmed | KAŻDA SERIA SIĘ LICZY. Check lands on beat 26 |
| 28–32 | 13.1–15 | counter 0→5626, build | exercises → exercise detail | half-beat cuts into the drop | 5626 ĆWICZEŃ |
| 32–40 | 15–18.75 | **PEAK**: features every 2 beats, phone alternates sides | running, recipe, article, plans | each feature's own photo | BIEGAJ Z GPS / JEDZ MĄDRZE / STREFA WIEDZY / PLAN SZYTY NA MIARĘ |
| 40–44 | 18.75–20.6 | acceleration: one feature per beat (rhymes with the hook) | shop, pet, calories, level | every beat | SKLEP / ZWIERZAK / KALORIE / POZIOMY |
| 44–48 | 20.6–22.5 | landing: three phones fan in | dashboard + templates + live workout | runners at dusk | (none) |
| 48–54 | 22.5–25.3 | end card: phones drop, logo slams | none | deadlift-dark | #LENIWAKLUSKA · ĆWICZ MĄDRZEJ. · Lightweight, baby! · app.leniwakluska.pl |

**Energy curve.** Hit at 0, a burst of cuts through the first 11 s, one stop (24–28), a build (28–32), the peak (32–44, accelerating to one cut per beat), then the landing.

**Palette.** The app's own colours: background `#0e0f11`, orange `hsl(15 100% 57%)`, lime `hsl(75 86% 58%)`, cream `#f5f2ea`. Type: Barlow Condensed 900 and Figtree, the app's fonts.

**Material.** Screens: `materials/screens` (fresh guest-mode captures). Photos: the project's own landing/app images (`landing/public/images`, `src/assets/auth-gym.jpg`). Logo: `src/assets/logo-mark.png`.
