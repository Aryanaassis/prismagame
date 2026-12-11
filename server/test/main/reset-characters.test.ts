import { parseResetCharactersArgs } from '../../src/main/reset-characters';

describe('reset-characters CLI (II-10)', () => {
  it('recusa sem --confirm ou sem --operator', () => {
    expect(parseResetCharactersArgs([])).toBeNull();
    expect(parseResetCharactersArgs(['--confirm'])).toBeNull();
    expect(parseResetCharactersArgs(['--operator', 'po'])).toBeNull();
    expect(parseResetCharactersArgs(['--confirm', '--operator', '--dry-run'])).toBeNull();
    expect(parseResetCharactersArgs(['--confirm', '--operator', 'po', 'extra'])).toBeNull();
  });

  it('aceita --confirm --operator e --dry-run opcional', () => {
    expect(parseResetCharactersArgs(['--confirm', '--operator', 'po'])).toEqual({ operator: 'po', dryRun: false });
    expect(parseResetCharactersArgs(['--confirm', '--operator', 'po', '--dry-run'])).toEqual({ operator: 'po', dryRun: true });
  });
});
