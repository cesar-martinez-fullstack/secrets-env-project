/**
 * Parser y serializador de archivos .env — formato dotenv clásico.
 * Soporta: comentarios (#), prefijo `export`, comillas simples/dobles y
 * espacios alrededor del `=`. Se usa en la importación masiva y exportación.
 */

export interface ParsedEnvEntry {
  name: string;
  value: string;
}

export interface ParseEnvResult {
  entries: ParsedEnvEntry[];
  invalidLines: number;
  duplicates: number;
}

export function parseEnvContent(content: string): ParseEnvResult {
  const result: ParseEnvResult = { entries: [], invalidLines: 0, duplicates: 0 };
  const seen = new Map<string, number>();

  const lines = content.split(/\r?\n/);
  for (const rawLine of lines) {
    let line = rawLine.trim();
    if (line.length === 0 || line.startsWith('#')) continue;

    // Prefijo opcional `export `
    if (/^export\s+/.test(line)) {
      line = line.replace(/^export\s+/, '');
    }

    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) {
      result.invalidLines++;
      continue;
    }

    const name = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();

    value = unquote(value);

    if (!/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(name)) {
      result.invalidLines++;
      continue;
    }

    if (seen.has(name)) {
      // dotenv: la última definición gana
      result.duplicates++;
      const index = seen.get(name)!;
      result.entries[index] = { name, value };
    } else {
      seen.set(name, result.entries.length);
      result.entries.push({ name, value });
    }
  }

  return result;
}

export interface StringifyEnvOptions {
  header?: string;
}

export function stringifyEnv(entries: ParsedEnvEntry[], options: StringifyEnvOptions = {}): string {
  const parts: string[] = [];
  if (options.header) {
    for (const line of options.header.split('\n')) {
      parts.push(`# ${line}`);
    }
    parts.push('');
  }
  for (const entry of entries) {
    parts.push(`${entry.name}=${formatEnvValue(entry.value)}`);
  }
  return parts.join('\n') + '\n';
}

const ONLY_KNOWN_ESCAPES = /^(?:[^\\]|\\[\\"nr])*$/;
const ESCAPED: Record<string, string> = { '\\': '\\\\', '"': '\\"', '\n': '\\n', '\r': '\\r' };
const UNESCAPED: Record<string, string> = { '\\\\': '\\', '\\"': '"', '\\n': '\n', '\\r': '\r' };

function isWrappedIn(value: string, quote: string): boolean {
  return value.length >= 2 && value.startsWith(quote) && value.endsWith(quote);
}

function unquote(value: string): string {
  if (isWrappedIn(value, "'")) return value.slice(1, -1);
  if (!isWrappedIn(value, '"')) return value;
  const inner = value.slice(1, -1);
  // Con cualquier otra barra invertida se deja literal: así no se rompe una ruta de Windows escrita a mano.
  if (!ONLY_KNOWN_ESCAPES.test(inner)) return inner;
  return inner.replace(/\\[\\"nr]/g, (sequence) => UNESCAPED[sequence]!);
}

function formatEnvValue(value: string): string {
  if (!/^\s|\s$|[#'"\n\r=]/.test(value)) return value;
  // Entre comillas simples todo es literal para cualquier lector de dotenv, no solo para este.
  if (/["\\]/.test(value) && !/['\n\r]/.test(value)) return `'${value}'`;
  return `"${value.replace(/[\\"\n\r]/g, (character) => ESCAPED[character]!)}"`;
}
