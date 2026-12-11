import {
  computeProportionalSiblingPrice,
  isEnglishLanguageName,
  isNearMintConditionName,
  resolveDevaluationMultiplierFromMaps,
  shouldApplyGrossUpForSource,
} from './devaluation-pricing.util';

describe('SPEC-009: Devaluation Pricing Utilities (gameId isolation, inverse math & zero double Gross-Up)', () => {
  it('aisla estrictamente multiplicadores por gameId (INV-2: Magic vs Gundam)', () => {
    const condMap = new Map<string, number>([
      ['cond-good_game-mtg', 0.75],
      ['cond-good_game-gundam', 0.6],
    ]);
    const langMap = new Map<string, number>([
      ['lang-es_game-mtg', 0.9],
      ['lang-es_game-gundam', 0.85],
    ]);

    const mtg = resolveDevaluationMultiplierFromMaps({
      gameId: 'game-mtg',
      conditionId: 'cond-good',
      languageId: 'lang-es',
      isNM: false,
      isEnglish: false,
      condDevalByGame: condMap,
      langDevalByGame: langMap,
    });
    expect(mtg.condMult).toBe(0.75);
    expect(mtg.langMult).toBe(0.9);
    expect(mtg.totalMult).toBeCloseTo(0.675, 4);

    const gundam = resolveDevaluationMultiplierFromMaps({
      gameId: 'game-gundam',
      conditionId: 'cond-good',
      languageId: 'lang-es',
      isNM: false,
      isEnglish: false,
      condDevalByGame: condMap,
      langDevalByGame: langMap,
    });
    expect(gundam.condMult).toBe(0.6);
    expect(gundam.langMult).toBe(0.85);
    expect(gundam.totalMult).toBeCloseTo(0.51, 4);

    // Juego sin reglas configuradas no hereda reglas de Magic ni Gundam
    const pokemon = resolveDevaluationMultiplierFromMaps({
      gameId: 'game-pokemon',
      conditionId: 'cond-good',
      languageId: 'lang-es',
      isNM: false,
      isEnglish: false,
      condDevalByGame: condMap,
      langDevalByGame: langMap,
    });
    expect(pokemon.totalMult).toBe(1.0);
  });

  it('calcula precios proporcionales bidireccionales sin doble Gross-Up (INV-3 e INV-4)', () => {
    // Caso 1: English NM guardado a $11.86 (con Gross-Up) -> Spanish NM (0.90) debe quedar en $10.67
    expect(computeProportionalSiblingPrice(11.86, 1.0, 0.9)).toBe(10.67);

    // Caso 2 (inversa): Spanish Good guardado a $6.30 (0.63) -> English NM (1.0) deduce $10.00
    expect(computeProportionalSiblingPrice(6.3, 0.63, 1.0)).toBe(10);

    // Caso 3 (inversa hacia tercera variante): Spanish Good $6.30 (0.63) -> Japanese Played (0.425) = $4.25
    expect(computeProportionalSiblingPrice(6.3, 0.63, 0.425)).toBe(4.25);

    // Protección contra división por cero si mult <= 0
    expect(computeProportionalSiblingPrice(10, 0, 0.8)).toBe(8);
  });

  it('permite Gross-Up solo para bases crudas y lo bloquea para EXISTING_STORE_ITEM (INV-4)', () => {
    expect(shouldApplyGrossUpForSource('CSV')).toBe(true);
    expect(shouldApplyGrossUpForSource('MARKET_PRICE')).toBe(true);
    expect(shouldApplyGrossUpForSource('IN_BATCH_RAW')).toBe(true);
    expect(shouldApplyGrossUpForSource('EXISTING_STORE_ITEM')).toBe(false);
    expect(shouldApplyGrossUpForSource('NONE')).toBe(false);
  });

  it('reconoce nombres canónicos de Near Mint e English', () => {
    expect(isNearMintConditionName('near_mint')).toBe(true);
    expect(isNearMintConditionName('Near Mint')).toBe(true);
    expect(isNearMintConditionName('NM')).toBe(true);
    expect(isNearMintConditionName('Good')).toBe(false);

    expect(isEnglishLanguageName('English', 'en')).toBe(true);
    expect(isEnglishLanguageName('Inglés', undefined)).toBe(true);
    expect(isEnglishLanguageName('Spanish', 'es')).toBe(false);
  });
});
