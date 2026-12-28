/** Turns documents sent in the chat into something the app can show. The readers are loaded when first needed. */

export interface SheetTable {
  name: string;
  rows: string[][];
  /** The document has more rows or columns than are shown. */
  isCut: boolean;
}

const MAX_ROWS = 500;
const MAX_COLUMNS = 50;

/** UTF-8 or UTF-16; anything else is taken for the Windows encoding older Polish files are in. */
export function decodeText(data: ArrayBuffer): string {
  const [first, second] = new Uint8Array(data, 0, Math.min(2, data.byteLength));
  if (first === 0xff && second === 0xfe) return new TextDecoder('utf-16le').decode(data);
  if (first === 0xfe && second === 0xff) return new TextDecoder('utf-16be').decode(data);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(data);
  } catch {
    return new TextDecoder('windows-1250').decode(data);
  }
}

function toTable(name: string, rows: string[][]): SheetTable {
  const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
  return {
    name,
    rows: rows.slice(0, MAX_ROWS).map(row => Array.from({ length: Math.min(width, MAX_COLUMNS) }, (_, i) => row[i] ?? '')),
    isCut: rows.length > MAX_ROWS || width > MAX_COLUMNS,
  };
}

export function parseCsv(name: string, text: string): SheetTable {
  // Excel separates with semicolons wherever the comma is the decimal mark, as in Poland.
  const firstLine = text.split(/\r?\n/, 1)[0];
  const separator = [';', '\t', ','].reduce((best, s) => (firstLine.split(s).length > firstLine.split(best).length ? s : best));

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let isQuoted = false;
  const endRow = () => {
    row.push(cell);
    rows.push(row);
    row = [];
    cell = '';
  };
  // One row more than is shown tells that there are more.
  for (let i = 0; i < text.length && rows.length <= MAX_ROWS; i += 1) {
    const char = text[i];
    if (isQuoted) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else isQuoted = false;
    } else if (char === '"' && cell === '') isQuoted = true;
    else if (char === separator) {
      row.push(cell);
      cell = '';
    } else if (char === '\n') endRow();
    else if (char !== '\r') cell += char;
  }
  if (cell || row.length > 0) endRow();
  return toTable(name, rows);
}

/** Excel dates carry no time zone; the reader returns them as UTC. */
function cellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return '';
    const [day, time] = value.toISOString().split('T');
    return time.startsWith('00:00:00') ? day : `${day} ${time.slice(0, 5)}`;
  }
  // 0.1 + 0.2 in a formula is not worth seventeen digits.
  if (typeof value === 'number') return String(Number(value.toPrecision(12)));
  return String(value);
}

export async function readSheets(data: ArrayBuffer): Promise<SheetTable[]> {
  const { default: readExcelFile } = await import('read-excel-file/universal-single-thread');
  const sheets = await readExcelFile(data);
  return sheets.map(({ sheet, data: rows }) => toTable(sheet, rows.map(row => row.map(cellText))));
}

const PAGE_STYLE = `
  body { margin: 0 auto; max-width: 48rem; padding: 1.25rem; font: 15px/1.6 system-ui, sans-serif; color: #111; background: #fff; overflow-wrap: anywhere; }
  img { max-width: 100%; height: auto; }
  table { border-collapse: collapse; width: 100%; }
  td, th { border: 1px solid #ccc; padding: 4px 8px; vertical-align: top; }
  h1 { font-size: 1.5rem; } h2 { font-size: 1.25rem; } h3 { font-size: 1.1rem; }
`;

/** A Word document as a web page of its own. Untrusted: show it only in a sandboxed frame. */
export async function wordToPage(data: ArrayBuffer): Promise<string> {
  const { default: mammoth } = await import('mammoth');
  const { value } = await mammoth.convertToHtml({ arrayBuffer: data });
  const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">`;
  return `<!doctype html><meta charset="utf-8">${policy}<meta name="viewport" content="width=device-width"><style>${PAGE_STYLE}</style>${value}`;
}
