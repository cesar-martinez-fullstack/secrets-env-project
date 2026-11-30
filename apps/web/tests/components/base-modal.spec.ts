import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const source = readFileSync(
  join(import.meta.dir, '..', '..', 'src', 'components', 'ui', 'BaseModal.vue'),
  'utf8',
);
const template = source.slice(source.indexOf('<template>'), source.indexOf('<style'));

// There is no DOM here: a drag that starts inside and ends outside clicks the backdrop (ISS-050).
describe('BaseModal', () => {
  it('should not close from a pointer event on the backdrop', () => {
    const closingHandlers = [...template.matchAll(/@(\w+)[.\w]*="([^"]*[Cc]lose[^"]*)"/g)];

    expect(closingHandlers.map((match) => match[1])).toEqual(['click']);
    expect(template).not.toContain('.self=');
  });

  it('should still close with its button and with Escape', () => {
    expect(template).toContain(`@click="emit('close')"`);
    expect(source).toContain("event.key === 'Escape'");
  });
});
