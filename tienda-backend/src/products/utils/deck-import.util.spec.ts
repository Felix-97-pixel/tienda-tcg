import {
  CandidateInventoryRow,
  allocateCheapestCopies,
  extractFrontFaceName,
  normalizeCardCodeForMatch,
  normalizeCardNameForMatch,
  resolveRateForGame,
  roundToClpTen,
} from './deck-import.util';

describe('SPEC-010: Deck Import Matcher (CLP real, stock disponible, reparto multi-tienda y edición opcional)', () => {
  const makeCandidate = (overrides: Partial<CandidateInventoryRow>): CandidateInventoryRow => ({
    inventoryItemId: 'inv-1',
    productId: 'prod-1',
    slug: 'qarsi-revenant-tdm-426',
    title: 'Qarsi Revenant',
    imageUrl: 'https://img/qarsi.jpg',
    categoryId: 'cat-mtg',
    categoryName: 'Magic: The Gathering',
    gameId: 'game-mtg',
    expansionName: 'Tarkir: Dragonstorm',
    expansionCode: 'tdm',
    collectorNum: '426',
    storeId: 'store-a',
    storeName: 'Tienda A',
    conditionName: 'Near Mint',
    languageName: 'English',
    finishName: 'Normal',
    rawPrice: 2.0,
    priceCLP: 2000,
    availableStock: 4,
    ...overrides,
  });

  it('elige la copia más barata en CLP real considerando tasa de cambio por tienda (INV-2)', () => {
    const globalRates = new Map([['game-mtg', 1000]]);
    // Tienda A: $2.00 USD * 1050 = $2.100 CLP
    const rateA = resolveRateForGame('game-mtg', [{ gameId: 'game-mtg', rate: 1050 }], globalRates);
    const priceA = roundToClpTen(2.0 * rateA);
    // Tienda B: $2.10 USD * 900 = $1.890 CLP (más barata en CLP aunque más cara en USD!)
    const rateB = resolveRateForGame('game-mtg', [{ gameId: 'game-mtg', rate: 900 }], globalRates);
    const priceB = roundToClpTen(2.1 * rateB);

    expect(priceA).toBe(2100);
    expect(priceB).toBe(1890);

    const remMap = new Map<string, number>();
    const res = allocateCheapestCopies({
      requested: { name: 'Qarsi Revenant', quantity: 1, setCode: 'TDM', collectorNum: '426', isFoil: true },
      candidates: [
        makeCandidate({ inventoryItemId: 'inv-a', storeId: 'store-a', storeName: 'Tienda A', priceCLP: priceA, finishName: 'Foil' }),
        makeCandidate({ inventoryItemId: 'inv-b', storeId: 'store-b', storeName: 'Tienda B', priceCLP: priceB, finishName: 'Normal' }),
      ],
      preferExactPrinting: false,
      remainingStockByItemId: remMap,
    });

    expect(res.foundQty).toBe(1);
    expect(res.missingQty).toBe(0);
    expect(res.allocations[0].candidate.inventoryItemId).toBe('inv-b');
    expect(res.allocations[0].candidate.priceCLP).toBe(1890);
  });

  it('reparte cantidades entre tiendas de menor a mayor precio y reporta faltantes (INV-1 e INV-3)', () => {
    const remMap = new Map<string, number>();
    const res = allocateCheapestCopies({
      requested: { name: 'Lightning Bolt', quantity: 4 },
      candidates: [
        makeCandidate({ inventoryItemId: 'inv-a', storeName: 'Tienda A', priceCLP: 1000, availableStock: 2 }),
        makeCandidate({ inventoryItemId: 'inv-b', storeName: 'Tienda B', priceCLP: 1200, availableStock: 1 }),
        makeCandidate({ inventoryItemId: 'inv-zero', storeName: 'Tienda C', priceCLP: 500, availableStock: 0 }),
      ],
      remainingStockByItemId: remMap,
    });

    expect(res.foundQty).toBe(3);
    expect(res.missingQty).toBe(1);
    expect(res.allocations).toHaveLength(2);
    expect(res.allocations[0]).toMatchObject({ allocatedQty: 2 });
    expect(res.allocations[0].candidate.inventoryItemId).toBe('inv-a');
    expect(res.allocations[1]).toMatchObject({ allocatedQty: 1 });
    expect(res.allocations[1].candidate.inventoryItemId).toBe('inv-b');
  });

  it('prioriza edición/foil exactos cuando preferExactPrinting es true', () => {
    const remMap = new Map<string, number>();
    const res = allocateCheapestCopies({
      requested: { name: 'Qarsi Revenant', quantity: 1, setCode: 'TDM', collectorNum: '426', isFoil: true },
      candidates: [
        makeCandidate({ inventoryItemId: 'inv-cheap', priceCLP: 1500, expansionCode: 'm21', collectorNum: '10', finishName: 'Normal' }),
        makeCandidate({ inventoryItemId: 'inv-exact', priceCLP: 2990, expansionCode: 'tdm', collectorNum: '426', finishName: 'Foil' }),
      ],
      preferExactPrinting: true,
      remainingStockByItemId: remMap,
    });

    expect(res.allocations[0].candidate.inventoryItemId).toBe('inv-exact');
  });

  it('normaliza cartas doble cara, códigos de carta y espacios', () => {
    expect(normalizeCardNameForMatch('  Qarsi   Revenant ')).toBe('qarsi revenant');
    expect(extractFrontFaceName('Delver of Secrets // Insectile Aberration')).toBe('delver of secrets');
    expect(normalizeCardCodeForMatch(' OP05-060 ')).toBe('op05-060');
  });

  it('asigna copias más baratas para cartas solicitadas solo por cardCode (One Piece / Gundam, SPEC-011)', () => {
    const remMap = new Map<string, number>();
    const res = allocateCheapestCopies({
      requested: { cardCode: 'OP05-060', setCode: 'OP05', collectorNum: 'OP05-060', quantity: 2 },
      candidates: [
        makeCandidate({
          inventoryItemId: 'inv-op-1',
          title: 'Monkey.D.Luffy',
          expansionCode: 'op05',
          collectorNum: 'OP05-060',
          priceCLP: 3500,
          availableStock: 4,
        }),
        makeCandidate({
          inventoryItemId: 'inv-op-2',
          title: 'Monkey.D.Luffy',
          expansionCode: 'op05',
          collectorNum: 'OP05-060',
          priceCLP: 2990,
          availableStock: 2,
        }),
      ],
      preferExactPrinting: false,
      remainingStockByItemId: remMap,
    });

    expect(res.foundQty).toBe(2);
    expect(res.missingQty).toBe(0);
    expect(res.allocations[0].candidate.inventoryItemId).toBe('inv-op-2');
    expect(res.allocations[0].candidate.priceCLP).toBe(2990);
  });
});
