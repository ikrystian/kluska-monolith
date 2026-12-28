import type { GeoPoint } from '@/lib/geo';

export const MAX_GPX_BYTES = 10 * 1024 * 1024;

const escapeXml = (text: string) =>
  text.replace(/[<>&"']/g, char => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[char] ?? char);

/** A recorded run as a GPX 1.1 file. */
export function buildGpx(points: GeoPoint[], name: string): string {
  const track = points
    .map(({ lat, lng, at, alt }) => {
      const ele = alt == null ? '' : `<ele>${alt}</ele>`;
      return `      <trkpt lat="${lat}" lon="${lng}">${ele}<time>${new Date(at).toISOString()}</time></trkpt>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Leniwa Kluska" xmlns="http://www.topografix.com/GPX/1/1">
  <trk>
    <name>${escapeXml(name)}</name>
    <type>running</type>
    <trkseg>
${track}
    </trkseg>
  </trk>
</gpx>
`;
}

/** `no_times`: a planned route rather than a run. */
export type GpxError = 'invalid' | 'no_times' | 'not_a_run';

export class GpxParseError extends Error {
  readonly code: GpxError;

  constructor(code: GpxError) {
    super(code);
    this.code = code;
  }
}

/** The timed points of every track in the file, in order. */
export function parseGpx(xml: string): GeoPoint[] {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) throw new GpxParseError('invalid');
  // Any namespace: files differ in GPX version and prefixes.
  const all = (parent: Document | Element, tag: string) => Array.from(parent.getElementsByTagNameNS('*', tag));

  const type = all(doc, 'trk').flatMap(trk => all(trk, 'type'))[0]?.textContent ?? '';
  if (/cycl|bik|rid(e|ing)|swim/i.test(type)) throw new GpxParseError('not_a_run');

  const nodes = all(doc, 'trkpt');
  if (nodes.length === 0) throw new GpxParseError('invalid');

  const points: GeoPoint[] = [];
  for (const node of nodes) {
    const lat = Number.parseFloat(node.getAttribute('lat') ?? '');
    const lng = Number.parseFloat(node.getAttribute('lon') ?? '');
    const at = Date.parse(all(node, 'time')[0]?.textContent?.trim() ?? '');
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Number.isNaN(at)) continue;
    // Devices repeat a point now and then; time has to move forward.
    if (points.length > 0 && at <= points[points.length - 1].at) continue;
    const alt = Number.parseFloat(all(node, 'ele')[0]?.textContent ?? '');
    points.push(Number.isFinite(alt) ? { lat, lng, at, alt } : { lat, lng, at });
  }
  if (points.length < 2) throw new GpxParseError('no_times');
  return points;
}
