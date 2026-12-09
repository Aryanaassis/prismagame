import { readFileSync } from 'fs';
import { join } from 'path';
import { OBJECT_NAMES, objectName } from '../objects';

const ROOT = join(__dirname, '..', '..', '..', '..');
const content = JSON.parse(readFileSync(join(ROOT, 'server', 'content', 'alpha.json'), 'utf8')) as { objects: { id: string; name: string }[] };

describe('objetos no cliente (spec 008 FR-010)', () => {
  it('espelham ids e nomes do conteúdo do servidor', () => {
    expect(OBJECT_NAMES).toEqual(Object.fromEntries(content.objects.map((o) => [o.id, o.name])));
  });

  it('objeto desconhecido mostra o próprio id', () => {
    expect(objectName('TOTEM')).toBe('TOTEM');
    expect(objectName('TREE')).toBe('Árvore');
  });
});
