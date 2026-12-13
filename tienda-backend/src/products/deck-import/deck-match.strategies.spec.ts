import { resolveDeckMatchStrategyByGame } from './deck-match.registry';
import { CandidateInventoryRow } from '../utils/deck-import.util';

describe('SPEC-012: DeckMatchStrategy Pattern & Registry (aislamiento por juego)', () => {
  const baseCandidate: CandidateInventoryRow = {
    inventoryItemId: 'inv-1',
    productId: 'p-1',
    title: 'Sample Card',
    storeId: 's-1',
    storeName: 'Tienda 1',
    conditionName: 'Near Mint',
    languageName: 'English',
    finishName: 'Normal',
    rawPrice: 2,
    priceCLP: 2000,
    availableStock: 4,
    expansionName: 'Tarkir: Dragonstorm',
    expansionCode: 'tdm',
    collectorNum: '426',
  };

  it('resuelve la estrategia correcta para los 6 juegos TCG (incluyendo slug pok-mon-tcg) y modo automático', () => {
    expect(resolveDeckMatchStrategyByGame('magic').profile).toBe('magic');
    expect(resolveDeckMatchStrategyByGame('pok-mon-tcg').profile).toBe('pokemon');
    expect(resolveDeckMatchStrategyByGame('Pokémon TCG').profile).toBe('pokemon');
    expect(resolveDeckMatchStrategyByGame('one-piece').profile).toBe('onepiece');
    expect(resolveDeckMatchStrategyByGame('gundam').profile).toBe('gundam');
    expect(resolveDeckMatchStrategyByGame('lorcana').profile).toBe('lorcana');
    expect(resolveDeckMatchStrategyByGame('riftbound').profile).toBe('riftbound');
    expect(resolveDeckMatchStrategyByGame(undefined).profile).toBe('auto');
  });

  it('MagicMatchStrategy soporta cartas doble cara (//) y pondera set + número + foil', () => {
    const strategy = resolveDeckMatchStrategyByGame('magic');
    const clauses = strategy.buildProductOrConditions({
      name: 'Delver of Secrets',
      quantity: 4,
    });
    expect(clauses).toEqual(
      expect.arrayContaining([
        { name: { equals: 'Delver of Secrets', mode: 'insensitive' } },
        { name: { startsWith: 'delver of secrets //', mode: 'insensitive' } },
      ]),
    );

    const exactScore = strategy.scoreExactness(
      { name: 'Qarsi Revenant', quantity: 2, setCode: 'TDM', collectorNum: '426', isFoil: true },
      { ...baseCandidate, expansionCode: 'tdm', collectorNum: '426', finishName: 'Foil' },
    );
    const otherScore = strategy.scoreExactness(
      { name: 'Qarsi Revenant', quantity: 2, setCode: 'TDM', collectorNum: '426', isFoil: true },
      { ...baseCandidate, expansionCode: 'm21', collectorNum: '10', finishName: 'Normal' },
    );
    expect(exactScore).toBeGreaterThan(otherScore);
  });

  it('PokemonMatchStrategy normaliza ceros a la izquierda (025 vs 25) y pondera set+número', () => {
    const strategy = resolveDeckMatchStrategyByGame('pokemon');
    const score = strategy.scoreExactness(
      { name: 'Pikachu', quantity: 4, setCode: 'SV2A', collectorNum: '025' },
      { ...baseCandidate, expansionCode: 'sv2a', collectorNum: '25' },
    );
    expect(score).toBe(9);
  });

  it('CodeBasedMatchStrategy (One Piece / Gundam) prioriza byCode y hace fallback a nombre exacto', () => {
    const opStrategy = resolveDeckMatchStrategyByGame('one-piece');
    const clauses = opStrategy.buildProductOrConditions({
      cardCode: 'OP05-060',
      quantity: 4,
    });
    expect(clauses).toEqual([
      { externalId: { equals: 'OP05-060', mode: 'insensitive' } },
      { cardDetail: { collectorNum: { equals: 'OP05-060', mode: 'insensitive' } } },
    ]);

    const indexes = {
      byCode: new Map([['op05-060', [{ id: 'prod-op' }]]]),
      byName: new Map([['wing gundam zero (ew)', [{ id: 'prod-gundam' }]]]),
    };

    expect(opStrategy.resolveMatchingProducts({ cardCode: 'OP05-060', quantity: 1 }, indexes)).toEqual([
      { id: 'prod-op' },
    ]);

    const gundamStrategy = resolveDeckMatchStrategyByGame('gundam');
    expect(
      gundamStrategy.resolveMatchingProducts({ name: 'Wing Gundam Zero (EW)', quantity: 4 }, indexes),
    ).toEqual([{ id: 'prod-gundam' }]);
  });
});
