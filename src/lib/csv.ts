export type CsvCell = string | number | null | undefined;

const FORMULA_START = /^[=+\-@\t\r]/;

function cell(value: CsvCell): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return String(value);
  const text = FORMULA_START.test(value) ? `'${value}` : value;
  if (/[",\r\n]/.test(text) || text !== text.trim()) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function toCsv(rows: CsvCell[][]): string {
  return "\uFEFF" + rows.map((row) => row.map(cell).join(",") + "\r\n").join("");
}

// A response body sent in chunks. Vercel limits a buffered function response to 4.5 MB; a streamed one is not limited.
export function streamText(text: string, chunkChars = 64 * 1024): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let position = 0;
  return new ReadableStream({
    pull(controller) {
      if (position >= text.length) return controller.close();
      let end = Math.min(text.length, position + chunkChars);
      const last = text.charCodeAt(end - 1);
      if (end < text.length && last >= 0xd800 && last <= 0xdbff) end += 1; // never split a surrogate pair
      controller.enqueue(encoder.encode(text.slice(position, end)));
      position = end;
    },
  });
}
