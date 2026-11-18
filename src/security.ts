// src/security.ts — read the meta CSP out of index.html (used by the security tests)
export function cspOf(html: string): Record<string, string[]> {
  const m = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/);
  const out: Record<string, string[]> = {};
  for (const part of (m?.[1] ?? '').split(';')) {
    const [name, ...values] = part.trim().split(/\s+/);
    if (name) out[name] = values;
  }
  return out;
}
