import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { cspOf } from './security';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

describe('CSP and referrer (spec §5)', () => {
  const csp = cspOf(html);
  it('locks scripts, styles, fonts and workers to the app itself', () => {
    for (const d of ['default-src', 'script-src', 'style-src', 'font-src', 'worker-src', 'manifest-src']) expect(csp[d]).toEqual(["'self'"]);
  });
  it('lets the app talk only to the station directory', () => {
    expect(csp['connect-src']).toEqual(["'self'", 'https://all.api.radio-browser.info', 'https://*.api.radio-browser.info']);
  });
  it('plays audio from HTTPS stations only', () => expect(csp['media-src']).toEqual(['https:']));
  it('blocks plugins, base rewrites and form posts', () => {
    for (const d of ['object-src', 'base-uri', 'form-action']) expect(csp[d]).toEqual(["'none'"]);
  });
  it('sends no referrer', () => expect(html).toMatch(/<meta name="referrer" content="no-referrer">/));
  // nosemgrep: unknown-value-with-script-tag -- reads index.html as text to check order; nothing is rendered
  it('CSP comes before any script', () => expect(html.indexOf('Content-Security-Policy')).toBeLessThan(html.indexOf('<script')));
});
