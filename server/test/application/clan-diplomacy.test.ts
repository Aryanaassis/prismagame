/**
 * Diplomacia entre clãs e relação no mapa (spec 022 I5, FR-006): Aliança e Pacto com aceite, Hostil unilateral,
 * recusas e cores/tags no viewport.
 */
import { acceptRelation, endRelation, proposeRelation } from '../../src/application/clan-diplomacy';
import { answerApplication, applyToClan, foundClan, setRecruitment } from '../../src/application/clans';
import { viewport } from '../../src/application/queries';
import { buildWorld, characterSeed } from '../support/world';

const as = (id: string) => ({ playerId: `player-of-${id}`, characterId: id });

describe('diplomacia entre clãs e o clã no mapa (spec 022 I5)', () => {
  it('cenário da spec: Aliança proposta e aceita aparece na diplomacia e como ALLY no mapa', async () => {
    const w = buildWorld({
      characters: [
        characterSeed('c1', { coins: 200, position: { q: 0, r: 0 } }),
        characterSeed('c2', { coins: 200, position: { q: 1, r: 0 } }),
        characterSeed('c3', { coins: 200, position: { q: 0, r: 1 } }),
        characterSeed('c4', { coins: 200, position: { q: -1, r: 0 } }),
      ],
      tiles: [{ coord: { q: 0, r: 0 }, level: 0, terrain: 'PLAINS', object: null, resources: {} }],
    });
    const orla = (await foundClan(w.deps, { ...as('c1'), name: 'Orla', tag: 'ORLA' })) as { ok: true; clanId: string };
    const arq = (await foundClan(w.deps, { ...as('c2'), name: 'Arqueiros', tag: 'ARQ' })) as { ok: true; clanId: string };
    // c3 entra no ORLA para testar OWN
    expect((await setRecruitment(w.deps, { ...as('c1'), open: true })).ok).toBe(true);
    expect((await applyToClan(w.deps, { ...as('c3'), clanId: orla.clanId, message: 'Oi' })).ok).toBe(true);
    expect((await answerApplication(w.deps, { ...as('c1'), targetCharacterId: 'c3', accept: true })).ok).toBe(true);

    // recusas básicas
    expect(await proposeRelation(w.deps, { ...as('c4'), targetClanId: arq.clanId, kind: 'ALLY' })).toEqual({ ok: false, reason: 'NOT_IN_CLAN' });
    expect(await proposeRelation(w.deps, { ...as('c3'), targetClanId: arq.clanId, kind: 'ALLY' })).toEqual({ ok: false, reason: 'NOT_ALLOWED' });
    expect(await proposeRelation(w.deps, { ...as('c1'), targetClanId: orla.clanId, kind: 'ALLY' })).toEqual({ ok: false, reason: 'SAME_CLAN' });
    expect(await proposeRelation(w.deps, { ...as('c1'), targetClanId: 'nao-existe', kind: 'ALLY' })).toEqual({ ok: false, reason: 'CLAN_NOT_FOUND' });

    // ORLA propõe Aliança → PENDING (no mapa ainda é NEUTRAL)
    expect(await proposeRelation(w.deps, { ...as('c1'), targetClanId: arq.clanId, kind: 'ALLY' })).toEqual({ ok: true, clanId: orla.clanId });
    expect(await proposeRelation(w.deps, { ...as('c1'), targetClanId: arq.clanId, kind: 'NAP' })).toEqual({ ok: false, reason: 'RELATION_EXISTS' });
    expect(await acceptRelation(w.deps, { ...as('c1'), targetClanId: arq.clanId })).toEqual({ ok: false, reason: 'NO_RELATION' });
    const pendingView = await viewport(w.uow.queries(), { playerId: 'player-of-c1', characterId: 'c1', radius: 5 });
    expect(pendingView.ok && pendingView.characters.find((c) => c.characterId === 'c2')).toMatchObject({ clanTag: 'ARQ', relation: 'NEUTRAL' });
    expect(pendingView.ok && pendingView.characters.find((c) => c.characterId === 'c3')).toMatchObject({ clanTag: 'ORLA', relation: 'OWN' });

    // ARQ aceita → ACTIVE (no mapa vira ALLY nos dois sentidos)
    expect(await acceptRelation(w.deps, { ...as('c2'), targetClanId: orla.clanId })).toEqual({ ok: true, clanId: arq.clanId });
    const allyView = await viewport(w.uow.queries(), { playerId: 'player-of-c1', characterId: 'c1', radius: 5 });
    expect(allyView.ok && allyView.characters.find((c) => c.characterId === 'c2')).toMatchObject({ clanTag: 'ARQ', relation: 'ALLY' });
    expect(allyView.ok && allyView.characters.find((c) => c.characterId === 'c4')).toMatchObject({ clanTag: null, relation: 'NEUTRAL' });

    // qualquer lado desfaz a Aliança
    expect(await endRelation(w.deps, { ...as('c2'), targetClanId: orla.clanId })).toEqual({ ok: true, clanId: arq.clanId });
    expect(await endRelation(w.deps, { ...as('c2'), targetClanId: orla.clanId })).toEqual({ ok: false, reason: 'NO_RELATION' });

    // Hostil é unilateral: ativa na hora; só quem declarou pode encerrar
    expect(await proposeRelation(w.deps, { ...as('c1'), targetClanId: arq.clanId, kind: 'HOSTILE' })).toEqual({ ok: true, clanId: orla.clanId });
    const hostileView = await viewport(w.uow.queries(), { playerId: 'player-of-c2', characterId: 'c2', radius: 5 });
    expect(hostileView.ok && hostileView.characters.find((c) => c.characterId === 'c1')).toMatchObject({ clanTag: 'ORLA', relation: 'HOSTILE' });
    expect(await endRelation(w.deps, { ...as('c2'), targetClanId: orla.clanId })).toEqual({ ok: false, reason: 'NOT_ALLOWED' });
    expect(await endRelation(w.deps, { ...as('c1'), targetClanId: arq.clanId })).toEqual({ ok: true, clanId: orla.clanId });
  });
});
