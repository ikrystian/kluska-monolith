import { formatNumber, t } from '@/i18n';
import { recapDuration, recapRangeLabel, recapVolume, type Recap } from '@/lib/recap';
import {
  COLORS,
  FONT_BODY,
  FONT_DISPLAY,
  FONT_HEADLINE,
  SHARE_SIZES,
  canvasToPngBlob,
  ensureFonts,
  setFittedFont,
  setLetterSpacing,
} from '@/lib/share-canvas';

/** Renders a week or month in numbers as an Instagram Story (safe areas: see share-canvas). */

const { width: WIDTH, height: HEIGHT } = SHARE_SIZES.story;
const MARGIN = 104;
const CONTENT_WIDTH = WIDTH - MARGIN * 2;
const ROWS_TOP = 700;
const ROWS_BOTTOM = 1620;

function recapRows({ totals }: Recap): { label: string; value: string }[] {
  const volume = recapVolume(totals.volume);
  return [
    { label: t('Treningi'), value: totals.workouts > 0 ? String(totals.workouts) : '' },
    { label: t('Czas'), value: totals.minutes > 0 ? recapDuration(totals.minutes) : '' },
    { label: t('Objętość'), value: totals.volume > 0 ? `${volume.value} ${volume.unit}` : '' },
    { label: t('Bieganie'), value: totals.runKm > 0 ? `${formatNumber(totals.runKm)} km` : '' },
    { label: t('Rower'), value: totals.rideKm > 0 ? `${formatNumber(totals.rideKm)} km` : '' },
    { label: t('Rekordy'), value: totals.records > 0 ? String(totals.records) : '' },
  ].filter(row => row.value);
}

export async function renderRecapShareImage(recap: Recap): Promise<Blob> {
  await ensureFonts();

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  const background = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  background.addColorStop(0, '#2B303A');
  background.addColorStop(1, COLORS.background);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.text;
  ctx.font = `700 34px ${FONT_HEADLINE}`;
  setLetterSpacing(ctx, 6);
  ctx.fillText('LENIWAKLUSKA', WIDTH / 2, 300);

  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.ember;
  ctx.font = `700 30px ${FONT_HEADLINE}`;
  setLetterSpacing(ctx, 8);
  ctx.fillText((recap.period === 'week' ? t('Mój tydzień') : t('Mój miesiąc')).toUpperCase(), MARGIN, 440);

  ctx.fillStyle = COLORS.text;
  setLetterSpacing(ctx, 0);
  const title = recapRangeLabel(recap).toUpperCase();
  setFittedFont(ctx, title, 800, FONT_DISPLAY, CONTENT_WIDTH, 132, 64);
  ctx.fillText(title, MARGIN, 580);

  const rows = recapRows(recap);
  const rowHeight = Math.min(190, (ROWS_BOTTOM - ROWS_TOP) / Math.max(rows.length, 1));
  rows.forEach((row, i) => {
    const top = ROWS_TOP + i * rowHeight;
    ctx.fillStyle = 'rgba(237, 224, 208, 0.22)';
    ctx.fillRect(MARGIN, top, CONTENT_WIDTH, 2);

    const baseline = top + rowHeight / 2 + 32;
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.muted;
    ctx.font = `600 42px ${FONT_BODY}`;
    ctx.fillText(row.label, MARGIN, baseline);

    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.text;
    setFittedFont(ctx, row.value, 800, FONT_DISPLAY, CONTENT_WIDTH * 0.6, 104, 48);
    ctx.fillText(row.value, WIDTH - MARGIN, baseline);
  });

  return canvasToPngBlob(canvas);
}
