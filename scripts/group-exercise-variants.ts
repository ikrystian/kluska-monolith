import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type mongoose from 'mongoose';

/**
 * Grupuje publiczne ćwiczenia w "ćwiczenie główne + warianty" i zapisuje
 * w każdym wariancie `variantOf` = ID ćwiczenia głównego. Okno wyboru ćwiczenia
 * pokazuje wtedy tylko ćwiczenia główne, a warianty po kliknięciu
 * "Pokaż warianty".
 *
 * Klucz grupy to angielska nazwa źródłowa (`original_name`) bez sprzętu,
 * pozycji (siedząc/stojąc/klęcząc/leżąc), strony (jednorącz, naprzemiennie),
 * chwytu i dopisków wersji ("v. 2", nawiasy), z zachowaniem rozróżnień
 * anatomicznych (np. leg curl ≠ biceps curl, leg press ≠ shoulder press,
 * straight-arm pulldown ≠ triceps pushdown, stretching ≠ strength).
 * Ćwiczeniem głównym zostaje najpopularniejsze w grupie (`popularity`,
 * z pominięciem klipów "form check" i jednostronnych "(left)/(right)",
 * potem najkrótsza nazwa).
 *
 * Skrypt liczy grupy od zera i nadpisuje `variantOf` publicznych ćwiczeń
 * (także ręcznie ustawione). Własne ćwiczenia sportowców i trenerów pomija.
 *
 *   npx tsx scripts/group-exercise-variants.ts             # podgląd, bez zapisu
 *   npx tsx scripts/group-exercise-variants.ts --apply     # zapis do bazy
 *   npx tsx scripts/group-exercise-variants.ts --top 80    # ile grup wypisać
 *   npx tsx scripts/group-exercise-variants.ts --json athlete-spa/opengym-exercises-pl.json
 *                                                         # podgląd z pliku openGym, bez bazy
 */

const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const argValue = (flag: string) => {
  const index = args.indexOf(flag);
  return index > -1 ? args[index + 1] : undefined;
};
const TOP = Number(argValue('--top')) || 60;
const JSON_PATH = argValue('--json');

// --- Klucz grupy ---------------------------------------------------------

/** Sprzęt (najpierw dłuższe frazy). Usuwany razem z "with/on/using (a/the)" przed nim. */
const EQUIPMENT = [
  'olympic barbell', 'ez barbell', 'ez bar', 'ez-bar', 'fat bar', 'trap bar', 'hex bar', 'safety bar',
  'smith machine', 'smith', 'leverage machine', 'lever', 'power sled', 'sled machine', 'sled',
  'resistance bands?', 'mini bands?', 'bands?', 'banded',
  'suspension trainer', 'suspension straps?', 'suspended', 'suspension', 'suspender', 'trx',
  'stability ball', 'exercise ball', 'swiss ball', 'gym ball', 'bosu ball', 'bosu',
  'medicine ball', 'weight plate', 'plate loaded', 'plates?',
  'bottle weighted', 'bottle',
  'dumbbells?', 'barbells?', 'kettlebells?', 'cable', 'landmine', 'sandbag', 'weighted bag', 'bag',
  'body ?weight', 'weighted', 'self assisted', 'box assisted', 'assisted', 'machine', 'rings?',
];

/** Pozycja, strona i chwyt (bez jedno-/dwunożności — ta jest obsługiwana kontekstowo). */
const MODIFIERS = [
  'half kneeling', 'tall kneeling', 'kneeling', 'seated', 'sitting', 'standing',
  '(?:one|single|1)[ -](?:arm|hand|handed)', '(?:two|double)[ -](?:arm|hand|handed)',
  'alternat(?:e|ing)', 'unilateral', 'bilateral', 'alternate[ -]arm',
  '(?:close|wide|narrow|neutral|parallel|reverse|overhand|underhand|mixed|hammer)[ -]grip',
  'wide stance', 'narrow stance', 'wide hand',
  'overhand', 'underhand', 'pronated', 'supinated', 'male', 'female', 'form check', 'pov',
  'left', 'right',
];

const EQUIPMENT_RX = new RegExp(`\\b(?:(?:with|on|using) (?:an? |the )?)?(?:${EQUIPMENT.join('|')})\\b`, 'g');
const MODIFIER_RX = new RegExp(`\\b(?:${MODIFIERS.join('|')})\\b`, 'g');
const LEG_COUNT_RX = /\b(?:one|single|1|two|double)[ -](?:leg|legged|legs)\b/g;
const TRAILING_PHRASES_RX =
  /\b(?:with rope attachment|rope attachment|with rope|with towel|with support|wall supported|with rack|without rack|with chains?|on stability ball|on exercise ball|on bosu ball|on a chair|on bench|on a bench|with floor|on floor|high pulley)\b/g;
/** Słowa, które po wycięciu reszty zostają na brzegu ("on", "with"...). */
const DANGLING_RX =
  /^(?:with|on|and|to|a|an|the|in|using|from|for|at)\s+|\s+(?:with|on|and|to|a|an|the|in|using|from|for|at)$/;

/** Jednowyrazowe nazwy dwuznaczne bez kontekstu kończyny/partii. */
const AMBIGUOUS_HEAD = new Set([
  'curl', 'extension', 'press', 'raise', 'kickback', 'lift', 'pull', 'push',
  'fly', 'stand', 'bridge', 'stretch', 'walk', 'hold', 'kick',
]);

const KEEP_LEG_HEADS = new Set(['curl', 'extension', 'press', 'raise', 'kickback', 'lift', 'kick']);
const KEEP_LEG_EXCLUSIONS = [
  'calf', 'biceps', 'triceps', 'wrist', 'shoulder', 'bench', 'chest',
  'hip', 'knee', 'back', 'neck', 'glute', 'tibialis', 'close_grip_press',
];

const KEEP_LYING_SUFFIXES = [
  'triceps extension', 'leg curl', 'leg raise', 'leg press', 'leg hip raise',
  'knee raise', 'floor press', 'biceps curl', 'curl', 'fly', 'extension',
];

const SINGLE_DOUBLE_STRIPPABLE = new Set([
  'front squat', 'calf raise', 'calf press', 'lat pulldown', 'power clean',
  'spider curl', 'decline overhead sit up', 'concentration curl', 'push press',
  'snatch', 'jerk', 'windmill', 'jump rope', 'stiff leg deadlift',
]);

const SCOPED_AMBIGUOUS_KEYS = new Set([
  'stand', 'walk', 'scissors', 'side stretch', 'lift', 'skier', 'archer',
  'raise', 'press', 'push', 'pull', 'pulldown', 'kick', 'leg kick',
  'leg raise', 'lying leg raise', 'straight leg raise', 'side push up', 'shoulder tap',
]);

const SYNONYMS: [RegExp, string][] = [
  [/\b(\d+)\s+degrees?\b/g, '$1°'],
  [/\brevers\b/g, 'reverse'],
  [/\bside bent\b/g, 'side bend'],
  [/\bscapula\b/g, 'scapular'],
  [/\bspinal\b/g, 'spine'],
  [/\brdl\b/g, 'romanian deadlift'],
  [/\bpush\s*ups?\b/g, 'push up'],
  [/\bpull\s*ups?\b/g, 'pull up'],
  [/\bchin\s*ups?\b/g, 'chin up'],
  [/\bsit\s*ups?\b/g, 'sit up'],
  [/\bpull\s*downs?\b/g, 'pulldown'],
  [/\bpush\s*downs?\b/g, 'pushdown'],
  [/\bpull\s*aparts?\b/g, 'pull apart'],
  [/\bcross\s*overs?\b/g, 'crossover'],
  [/\bkick\s*backs?\b/g, 'kickback'],
  [/\bstep\s*ups?\b/g, 'step up'],
  [/\broll\s*outs?\b/g, 'rollout'],
  [/\bwood\s*chops?\b/g, 'woodchop'],
  [/\btoss\b/g, 'throw'],
  [/\btorso\b/g, 'trunk'],
  [/\brotate\b/g, 'rotational'],
  [/\btwisting\b/g, 'twist'],
  [/\bbackward lunge\b/g, 'rear lunge'],
  [/\blateral lunge\b/g, 'side lunge'],
  [/\bforward raise\b/g, 'front raise'],
  [/\bbiceps?\b/g, 'biceps'],
  [/\btriceps?\b/g, 'triceps'],
  [/\bdips\b/g, 'dip'],
  [/\bcurls\b/g, 'curl'],
  [/\bsquats\b/g, 'squat'],
  [/\blunges\b/g, 'lunge'],
  [/\bcrunches\b/g, 'crunch'],
  [/\braises\b/g, 'raise'],
  [/\brows\b/g, 'row'],
  [/\bkickbacks\b/g, 'kickback'],
  [/\bthrusts\b/g, 'thrust'],
  [/\bcircles\b/g, 'circle'],
  [/\btwists\b/g, 'twist'],
  [/\btucks\b/g, 'tuck'],
  [/\bjumps\b/g, 'jump'],
  [/\bbends\b/g, 'bend'],
  [/\bclimbers\b/g, 'climber'],
  [/\bextensions\b/g, 'extension'],
  [/\bshoulders\b/g, 'shoulder'],
  [/\bhamstrings\b/g, 'hamstring'],
  [/\badductors\b/g, 'adductor'],
  [/\bobliques\b/g, 'oblique'],
  [/\bflexors\b/g, 'flexor'],
  [/\bbacks\b/g, 'back'],
  [/\bwrists\b/g, 'wrist'],
  [/\btowels\b/g, 'towel'],
  [/\bglutes\b/g, 'glute'],
  [/\bknees\b/g, 'knee'],
  [/\bchains\b/g, 'chain'],
  [/\bstiff legged\b/g, 'stiff leg'],
  [/\bstraight legs\b/g, 'straight leg'],
];

const FORM_CHECK_CUES_RX =
  /\b(?:front view|side view|back view|start position|end position|knee end position|knee middle position|arms body|grip width|forearms|arms|hips|butt|elbows|shoulder|thighs|wrist|legs|back)\b/g;

function stripDangling(input: string): string {
  let key = input.replace(/\s+/g, ' ').trim();
  for (let previous = ''; previous !== key; ) {
    previous = key;
    key = key.replace(DANGLING_RX, '').trim();
  }
  return key;
}

function cleanParentheticals(source: string): string {
  return source.replace(/\(([^)]*)\)/g, (_, rawInner: string) => {
    const inner = rawInner.trim().toLowerCase();
    if (inner.includes('pistol')) return ' pistol ';
    if (inner.includes('straight arm') && (source.includes('pushdown') || source.includes('pulldown'))) {
      return ' straight arm ';
    }
    return ' ';
  });
}

export interface VariantKeyMeta {
  bodyPart?: string;
  target?: string;
  category?: string;
}

/**
 * Klucz grupy wariantów z angielskiej nazwy ćwiczenia i metadanych anatomicznych, np.
 * "dumbbell standing single arm arnold press" → "arnold press".
 */
export function variantGroupKey(originalName: string, meta: VariantKeyMeta = {}): string {
  const orig = originalName.toLowerCase().trim();
  const bp = meta.bodyPart ?? '';
  const tgt = meta.target ?? '';
  const cat = meta.category ?? '';
  const isFormCheck = orig.includes('(form check)');

  let s = cleanParentheticals(orig)
    .replace(/\b(?:v\.?\s?\d+|version\s?\d+)\b/g, ' ')
    .replace(/\bvariation\b/g, ' ')
    .replace(/[–—]/g, ' ')
    .replace(/\s+-\s+/g, ' ')
    .replace(/(\w)-(\w)/g, '$1 $2');

  for (const [pattern, replacement] of SYNONYMS) s = s.replace(pattern, replacement);

  if (isFormCheck) {
    s = s.replace(FORM_CHECK_CUES_RX, ' ').replace(/\bchest bench press\b/g, 'bench press');
  }

  // Chronione frazy przed wycinaniem sprzętu i modyfikatorów
  s = s
    .replace(/\breverse\s+grip\s+(?:biceps\s+)?curl\b/g, 'reverse curl')
    .replace(/\breverse\s+band\b/g, 'band')
    .replace(/\bclose\s+grip\s+press\b/g, 'close_grip_press')
    .replace(/\bpull\s+in\b/g, 'pull_in')
    .replace(/\bwide\s+to\s+narrow\b/g, 'wide_to_narrow')
    .replace(/\b(\w+)\s+bench\s+press\b/g, '$1 bench_press')
    .replace(/\bbench\s+press\b/g, 'bench_press')
    .replace(/\bbench\s+dip\b/g, 'bench_dip')
    .replace(/\bboxing\s+bag\b/g, 'boxing_bag')
    .replace(/\bdouble\s+leg\s+stretch\b/g, 'double_leg_stretch')
    .replace(/^bar\s+/, '');

  const full = s.replace(/\s+/g, ' ').trim();
  s = full.replace(TRAILING_PHRASES_RX, ' ');
  if (s.trim() !== 'plate push') {
    s = s.replace(EQUIPMENT_RX, ' ');
  }
  s = s.replace(MODIFIER_RX, ' ').replace(/\bbox\s+(?=.*pull up\b)/g, '');

  if (
    !s.includes('wide_to_narrow') &&
    !s.includes('wide legged') &&
    !s.includes('wide angle') &&
    !s.includes('wide plank')
  ) {
    s = s
      .replace(
        /\b(?:wide|narrow)\s+(?=chin up|pull up|pulldown|bench_press|military press|shrug|back wide shrug|back shrug|push up|row|hack squat|air squat|leg press|curl|pullover|squat)\b/g,
        ''
      )
      .replace(/\b(?:wide|narrow)\s+(?=press|row|squat)\b/g, '');
  }

  s = s.replace(/\s+/g, ' ').trim();

  // Wytnij "single/one/two leg", ale zachowaj "leg", jeśli reszta byłaby niejednoznaczna
  const noLeg = stripDangling(s.replace(LEG_COUNT_RX, ' '));
  const head = noLeg ? noLeg.split(' ').pop()! : '';
  const keepLeg =
    AMBIGUOUS_HEAD.has(noLeg) ||
    (KEEP_LEG_HEADS.has(head) && !KEEP_LEG_EXCLUSIONS.some((w) => noLeg.includes(w)));
  s = keepLeg ? s.replace(/\b(?:one|single|1|two|double)[ -](?:leg|legged|legs)\b/g, 'leg') : noLeg;

  const withoutSingleDouble = s.replace(/\b(?:single|double)\b/g, ' ').replace(/\s+/g, ' ').trim();
  if (SINGLE_DOUBLE_STRIPPABLE.has(withoutSingleDouble)) {
    s = withoutSingleDouble;
  }

  s = stripDangling(s);

  if (s === 'lying femoral' || s === 'lying hamstring curl' || (s === 'lying knee flexion' && tgt === 'hamstrings')) {
    s = 'lying leg curl';
  }
  if (s.startsWith('lying ') && !KEEP_LYING_SUFFIXES.some((suf) => s.endsWith(suf))) {
    s = s.slice('lying '.length).trim();
  }

  s = s
    .replace(/bench_press/g, 'bench press')
    .replace(/bench_dip/g, 'bench dip')
    .replace(/close_grip_press/g, 'close grip press')
    .replace(/pull_in/g, 'pull in')
    .replace(/wide_to_narrow/g, 'wide to narrow')
    .replace(/boxing_bag/g, 'boxing bag')
    .replace(/double_leg_stretch/g, 'double leg stretch')
    .replace(/\bleg calf raise\b/g, 'calf raise')
    .replace(/\bwrist reverse curl\b/g, 'reverse wrist curl')
    .replace(/\bpreacher hammer curl\b/g, 'hammer preacher curl')
    .replace(/\bcircles arm\b/g, 'arm circle')
    .replace(/\bupper body resistance dead bug\b/g, 'upper body dead bug')
    .replace(/\bsupported\s+(?=squat\b)/g, '')
    .replace(/\bchain\s+(?=sumo deadlift\b)/g, '')
    .replace(/\blateral side plank\b/g, 'side plank');

  s = stripDangling(s);

  // Kanonizacja synonimów ruchowych
  if ((s === 'biceps curl' || s === 'curl' || s === 'arm curl') && (bp === 'upper arms' || bp === 'lower arms')) {
    if (!s.includes('to ears')) s = 'biceps curl';
  } else if ((s === 'lying biceps curl' || s === 'lying curl') && bp === 'upper arms') {
    s = 'lying biceps curl';
  } else if ((s === 'incline biceps curl' || s === 'incline curl') && bp === 'upper arms') {
    s = 'incline biceps curl';
  } else if (s === 'drag biceps curl' || s === 'drag curl') {
    s = 'drag curl';
  } else if ((s === 'hammer curl' || s === 'leg hammer curl' || s === 'lying leg hammer curl') && bp === 'upper arms') {
    s = 'hammer curl';
  } else if ((s === 'triceps pushdown' || s === 'pushdown') && tgt === 'triceps') {
    s = 'triceps pushdown';
  } else if (
    s === 'straight arm pushdown' ||
    s === 'lat pushdown' ||
    s === 'incline pushdown' ||
    s === 'side straight arm lat pulldown' ||
    (orig.includes('straight arm') && (orig.includes('pushdown') || orig.includes('pulldown')))
  ) {
    s = 'straight arm pulldown';
  } else if (
    (s === 'lat pulldown' ||
      s === 'pulldown' ||
      s === 'front lat pulldown' ||
      s === 'lateral pulldown' ||
      s === 'bar lateral pulldown' ||
      s === 'lateral wide pulldown') &&
    tgt === 'lats'
  ) {
    s = 'lat pulldown';
  } else if ((s === 'triceps extension' || s === 'extension') && tgt === 'triceps') {
    s = 'triceps extension';
  } else if ((s === 'lying triceps extension' || s === 'lying extension') && tgt === 'triceps') {
    s = 'lying triceps extension';
  } else if (
    s === 'high pulley overhead triceps extension' ||
    s === 'bar high pulley overhead triceps extension' ||
    s === 'high pulley straight bar overhead triceps extension' ||
    s === 'bar overhead triceps extension' ||
    s === 'rope overhead triceps extension' ||
    s === 'straight bar overhead triceps extension'
  ) {
    s = 'overhead triceps extension';
  } else if ((s === 'rope incline triceps extension' || s === 'incline extension') && tgt === 'triceps') {
    s = 'incline triceps extension';
  } else if ((s === 'triceps dip' || s === 'dip' || s === 'triceps dip floor') && tgt === 'triceps') {
    s = 'triceps dip';
  } else if ((s === 'bench dip on floor' || s === 'dip on floor' || s === 'three bench dip') && tgt === 'triceps') {
    s = 'bench dip';
  } else if (s === 'kickback') {
    s = tgt === 'triceps' ? 'triceps kickback' : 'leg kickback';
  } else if (orig.includes('bench seated press') && bp === 'shoulders') {
    s = 'shoulder press';
  } else if (s === 'close grip press' && bp === 'shoulders') {
    s = 'shoulder press';
  } else if (s === 'overhead shoulder press') {
    s = 'shoulder press';
  } else if (s === 'behind neck shoulder press') {
    s = 'behind neck press';
  } else if (s === 'bottoms up shoulder press') {
    s = 'bottoms up press';
  } else if (s === 'front shoulder raise') {
    s = 'front raise';
  } else if ((s === 'incline press' || s === 'incline bench press') && (bp === 'chest' || bp === 'upper arms')) {
    s = 'incline bench press';
  } else if ((s === 'decline press' || s === 'decline bench press') && (bp === 'chest' || bp === 'upper arms')) {
    s = 'decline bench press';
  } else if (s === 'incline hammer chest press') {
    s = 'incline hammer press';
  } else if (s === 'floor chest press') {
    s = 'floor press';
  } else if (s === 'lying chest press') {
    s = 'lying press';
  } else if (s === 'press' && bp === 'chest') {
    s = orig.includes('on floor') ? 'floor press' : 'chest press';
  } else if (s === 'incline bench row' || s === 'incline row') {
    s = 'incline row';
  } else if ((s === 'chest fly' || s === 'fly') && bp === 'chest') {
    s = 'chest fly';
  } else if ((s === 'decline chest fly' || s === 'decline fly') && bp === 'chest') {
    s = 'decline fly';
  } else if ((s === 'floor chest fly' || s === 'floor fly' || s === 'lying floor fly') && bp === 'chest') {
    s = 'floor fly';
  } else if ((s === 'low chest fly' || s === 'low fly') && bp === 'chest') {
    s = 'low fly';
  } else if (s === 'leg bridge' || s === 'bridge' || s === 'butt bridge' || s === 'hip bridge') {
    s = tgt === 'glutes' ? 'glute bridge' : `${bp} bridge`;
  } else if (s === 'thrust' && tgt === 'glutes') {
    s = 'hip thrust';
  } else if (s === 'farmers carry' || s === 'farmers walk') {
    s = 'farmers walk';
  } else if ((s === 'reverse fly' || s === 'rear delt fly' || s === 'rear fly') && (bp === 'shoulders' || bp === 'back')) {
    s = 'reverse fly';
  } else if ((s === 'bent over reverse fly' || s === 'bent over rear delt fly') && (bp === 'shoulders' || bp === 'back')) {
    s = 'bent over reverse fly';
  } else if ((s === 'ab crunch' || s === 'crunch' || s === 'crunch floor' || s === 'crunch up') && bp === 'waist' && tgt === 'abs') {
    s = 'crunch';
  } else if (s === 'oblique crunch floor') {
    s = 'oblique crunch';
  } else if (s === 'lying toe touch floor') {
    s = 'lying toe touch';
  } else if (s === 'shoulder press sit up') {
    s = 'press sit up';
  } else if ((s === 'side twist' || s === 'twist side') && tgt === 'obliques') {
    s = 'twist';
  } else if ((s === 'external shoulder rotation' || s === 'shoulder external rotation') && tgt === 'rear delts') {
    s = 'external rotation';
  } else if (s === 'bulgarian squat') {
    s = 'bulgarian split squat';
  } else if (s === 'bench front squat' || s === 'front bench squat' || s === 'front chest squat') {
    s = 'front squat';
  } else if (s === 'bench full squat') {
    s = 'full squat';
  } else if (s === 'jump box' || s === 'jump on fit box' || s === 'jump step box') {
    s = 'jump box';
  } else if (s === 'floor hyperextension' || s === 'lying floor hyperextension') {
    s = 'hyperextension';
  } else if (s === 'floor glute ham raise') {
    s = 'glute ham raise';
  } else if (s === 'floor calf raise' || s === 'wall calf raise' || s === 'leg calf raise') {
    s = 'calf raise';
  } else if (s === 'floor tibialis raise') {
    s = 'tibialis raise';
  } else if (s === 'floor tibialis press') {
    s = 'tibialis press';
  } else if ((s === 'overhead biceps curl' || s === 'overhead curl') && bp === 'upper arms') {
    s = 'overhead biceps curl';
  } else if ((s === 'inner biceps curl' || s === 'inner curl') && bp === 'upper arms') {
    s = 'inner biceps curl';
  } else if ((s === 'lying supine biceps curl' || s === 'lying supine curl') && bp === 'upper arms') {
    s = 'lying supine biceps curl';
  } else if (s === 'rope hammer preacher curl') {
    s = 'hammer preacher curl';
  } else if ((s === 'squeeze bench press' || s === 'squeeze press') && bp === 'chest') {
    s = 'squeeze bench press';
  } else if ((s === 'svend bench press' || s === 'svend press') && bp === 'chest') {
    s = 'svend press';
  } else if ((s === 'front plank' || s === 'plank') && tgt === 'abs') {
    s = 'front plank';
  } else if ((s === 'ab rollout' || s === 'rollout') && tgt === 'abs') {
    s = 'rollout';
  } else if (s === 'high knee lunge' || s === 'high knees lunge') {
    s = 'high knee lunge';
  } else if (s === 'hip flexor' && cat === 'stretching') {
    s = 'hip flexor stretch';
  } else if (s.includes('pistol') && s.includes('squat') && !s.includes('jump')) {
    s = 'pistol squat';
  } else if (s === 'quick feet run' || s === 'quick feet') {
    s = 'quick feet';
  } else if (orig.includes('elliptical') && (s.includes('walk') || s.includes('walking'))) {
    s = 'elliptical walk';
  } else if (s === 'warrior pose' || s === 'warrior pose i virabhadrasana' || s === 'warrior pose virabhadrasana') {
    s = 'warrior pose';
  } else if (s === 'squatting toe stretch' || s === 'toe squat stretch') {
    s = 'toe squat stretch';
  } else if (s === 'roll ball foot' || s === 'roll foot') {
    s = 'roll foot';
  } else if (s === 'roll ball tibialis anterior' || s === 'roll tibialis anterior') {
    s = 'roll tibialis anterior';
  } else if (s === 'roll ball iliopsoas' || s === 'roll iliopsoas') {
    s = 'roll iliopsoas';
  } else if (s === 'roll ball tensor fasciae latae' || s === 'roll tensor fasciae latae') {
    s = 'roll tensor fasciae latae';
  } else if ((s === 'half leg circle' || s === 'leg half circle' || s === 'half circle') && tgt === 'glutes') {
    s = 'half leg circle';
  } else if (s === 'raise single arm push up' || s === 'raise single leg push up') {
    s = orig;
  }

  if (cat === 'stretching') {
    s = `${s} [stretch]`;
  }

  if (SCOPED_AMBIGUOUS_KEYS.has(s) && (bp || tgt)) {
    s = `${s} [${bp}/${tgt}]`;
  }

  return s || full;
}

// --- Grupowanie ----------------------------------------------------------

export interface GroupableExercise {
  id: string;
  name: string;
  original_name?: string;
  popularity?: number;
  bodyPart?: string;
  target?: string;
  category?: string;
}

export interface VariantGroup<T extends GroupableExercise> {
  key: string;
  main: T;
  variants: T[];
}

/** Dzieli ćwiczenia na grupy; ćwiczenie główne = najpopularniejsze (poza form-check/left-right), potem najkrótsza nazwa. */
export function groupExerciseVariants<T extends GroupableExercise>(exercises: T[]): VariantGroup<T>[] {
  const byKey = new Map<string, T[]>();
  for (const exercise of exercises) {
    const key = variantGroupKey(exercise.original_name || exercise.name, {
      bodyPart: exercise.bodyPart,
      target: exercise.target,
      category: exercise.category,
    });
    const list = byKey.get(key);
    if (list) list.push(exercise);
    else byKey.set(key, [exercise]);
  }

  const penalty = (exercise: T) => {
    const orig = (exercise.original_name || '').toLowerCase();
    if (orig.includes('(form check)')) return 2;
    if (/\((left|right)\)/.test(orig)) return 1;
    return 0;
  };
  const rank = (exercise: T) => (exercise.original_name || exercise.name).length;

  return [...byKey].map(([key, members]) => {
    const sorted = [...members].sort(
      (a, b) =>
        penalty(a) - penalty(b) ||
        (b.popularity ?? -1) - (a.popularity ?? -1) ||
        rank(a) - rank(b) ||
        a.name.localeCompare(b.name, 'pl') ||
        a.id.localeCompare(b.id)
    );
    return { key, main: sorted[0], variants: sorted.slice(1) };
  });
}

function printSummary<T extends GroupableExercise>(groups: VariantGroup<T>[]) {
  const total = groups.reduce((sum, group) => sum + 1 + group.variants.length, 0);
  const withVariants = groups.filter((group) => group.variants.length > 0);
  const variantCount = withVariants.reduce((sum, group) => sum + group.variants.length, 0);

  console.log(`\nĆwiczeń: ${total}`);
  console.log(`Grup (= ćwiczeń głównych na liście wyboru): ${groups.length}`);
  console.log(`Grup z wariantami: ${withVariants.length}, wariantów razem: ${variantCount}`);

  const sizes = new Map<string, number>();
  for (const group of groups) {
    const size = group.variants.length;
    const bucket = size === 0 ? '0' : size <= 2 ? '1-2' : size <= 5 ? '3-5' : size <= 10 ? '6-10' : size <= 20 ? '11-20' : '21+';
    sizes.set(bucket, (sizes.get(bucket) ?? 0) + 1);
  }
  console.log('Liczba wariantów w grupie:', Object.fromEntries(sizes));

  const label = (exercise: T) =>
    exercise.original_name && exercise.original_name !== exercise.name
      ? `${exercise.name}  —  ${exercise.original_name}`
      : exercise.name;

  console.log(`\nNajwiększe grupy (top ${TOP}):`);
  for (const group of [...withVariants].sort((a, b) => b.variants.length - a.variants.length).slice(0, TOP)) {
    console.log(`\n[${group.key}] ${group.variants.length} wariantów`);
    console.log(`  ★ ${label(group.main)}`);
    for (const variant of group.variants.slice(0, 12)) console.log(`    · ${label(variant)}`);
    if (group.variants.length > 12) console.log(`    … i ${group.variants.length - 12} więcej`);
  }
}

// --- Podgląd z pliku openGym ----------------------------------------------

function previewFromJson(file: string) {
  const raw = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), file), 'utf8')) as {
    exercises: {
      id: string;
      name: string;
      name_pl?: string;
      bodyPart?: string;
      target?: string;
      category?: string;
      translations?: { pl?: { name?: string } };
    }[];
  };
  const exercises = raw.exercises.map((e) => ({
    id: String(e.id),
    name: e.translations?.pl?.name || e.name_pl || e.name,
    original_name: e.name,
    bodyPart: e.bodyPart,
    target: e.target,
    category: e.category,
  }));
  printSummary(groupExerciseVariants(exercises));
}

// --- Baza ----------------------------------------------------------------

interface ExerciseDoc {
  _id: mongoose.Types.ObjectId;
  name: string;
  original_name?: string;
  ownerId?: string | null;
  popularity?: number;
  variantOf?: string | null;
  bodyPart?: string;
  target?: string;
  category?: string;
}

async function main() {
  if (JSON_PATH) {
    previewFromJson(JSON_PATH);
    return;
  }

  // Ładowane dopiero tu: podgląd z pliku (--json) działa bez zależności projektu.
  const { default: dotenv } = await import('dotenv');
  const { default: mongoose } = await import('mongoose');
  dotenv.config({ path: path.resolve(process.cwd(), '.env') });

  const uri = process.env.MONGO_DB_URI;
  if (!uri) throw new Error('Brak MONGO_DB_URI w .env');
  await mongoose.connect(uri);
  try {
    await syncVariants(mongoose);
  } finally {
    await mongoose.disconnect();
  }
}

async function syncVariants(mongoose: typeof import('mongoose').default) {
  const collection = mongoose.connection.db!.collection<ExerciseDoc>('exercises');

  const docs = await collection
    .find(
      { $or: [{ ownerId: 'public' }, { ownerId: { $exists: false } }, { ownerId: null }] },
      { projection: { name: 1, original_name: 1, ownerId: 1, popularity: 1, variantOf: 1, bodyPart: 1, target: 1, category: 1 } }
    )
    .toArray();

  const groups = groupExerciseVariants(docs.map((doc) => ({ ...doc, id: String(doc._id) })));
  printSummary(groups);

  // Docelowy stan: ćwiczenie główne bez `variantOf`, warianty wskazują na główne.
  const target = new Map<string, string | null>();
  for (const group of groups) {
    target.set(group.main.id, null);
    for (const variant of group.variants) target.set(variant.id, group.main.id);
  }
  const changes = docs.filter((doc) => (doc.variantOf ?? null) !== (target.get(String(doc._id)) ?? null));
  console.log(`\nDo zmiany: ${changes.length} z ${docs.length}`);

  if (!APPLY) {
    console.log('Podgląd — nic nie zapisano. Uruchom z --apply, aby zapisać.');
  } else if (changes.length) {
    const BATCH = 500;
    for (let i = 0; i < changes.length; i += BATCH) {
      const ops = changes.slice(i, i + BATCH).map((doc) => {
        const variantOf = target.get(String(doc._id)) ?? null;
        return {
          updateOne: {
            filter: { _id: doc._id },
            update: variantOf ? { $set: { variantOf } } : { $unset: { variantOf: '' as const } },
          },
        };
      });
      const result = await collection.bulkWrite(ops, { ordered: false });
      console.log(`Zapisano ${Math.min(i + BATCH, changes.length)}/${changes.length} (zmienione: ${result.modifiedCount})`);
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
