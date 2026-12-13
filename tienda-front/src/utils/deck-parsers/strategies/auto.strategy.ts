import { DeckParserStrategy, ParsedDeckEntry } from "../types";

/**
 * Estrategia compuesta para el modo "Todos los juegos (Detección automática)".
 * Delega limpiamente en las estrategias registradas por orden de especificidad
 * sin duplicar lógica ni recortar paréntesis oficiales como "(EW)".
 */
export class AutoDeckStrategy implements DeckParserStrategy {
  readonly profile = "auto" as const;
  readonly sources = "Moxfield, Arena, Limitless / PTCGL, OPTCGSim, Dreamborn, Exburst";
  readonly sample =
    "2 Qarsi Revenant (TDM) 426 *F*\n4 Lightning Bolt\n4 Dreepy TWM 128\n4xOP05-060\n4 Wing Gundam Zero (EW)";

  constructor(
    private readonly concreteStrategies: {
      magic: DeckParserStrategy;
      pokemon: DeckParserStrategy;
      onepiece: DeckParserStrategy;
      gundam: DeckParserStrategy;
      lorcana: DeckParserStrategy;
      riftbound: DeckParserStrategy;
    }
  ) {}

  isSideboardHeader(line: string): boolean {
    return Object.values(this.concreteStrategies).some((s) => s.isSideboardHeader(line));
  }

  isMainboardHeader(line: string): boolean {
    return Object.values(this.concreteStrategies).some((s) => s.isMainboardHeader(line));
  }

  isSectionHeader(line: string): boolean {
    return Object.values(this.concreteStrategies).some((s) => s.isSectionHeader(line));
  }

  parseLine(line: string, isSideboard: boolean): ParsedDeckEntry | null {
    // 1. Si trae código con guion explícito (OP05-060, GD01-001, OGN-015), delegar a OnePiece/Gundam
    const codeParsed = this.concreteStrategies.onepiece.parseLine(line, isSideboard);
    if (codeParsed?.cardCode) {
      return codeParsed;
    }

    // 2. Si trae formato Magic con "(SET) NUM" (ej. "2 Qarsi Revenant (TDM) 426 *F*"), delegar a Magic
    // (sin tocar "(EW)" cuando no viene acompañado de número de coleccionista)
    if (/\([A-Za-z0-9]{2,8}\)\s+[A-Za-z0-9★\-]+/.test(line)) {
      const magicParsed = this.concreteStrategies.magic.parseLine(line, isSideboard);
      if (magicParsed) return magicParsed;
    }

    // 3. Si trae formato Pokémon sin paréntesis "<Nombre> <SET> <NUM>" (ej. "4 Dreepy TWM 128"), delegar a Pokémon
    const pokemonParsed = this.concreteStrategies.pokemon.parseLine(line, isSideboard);
    if (pokemonParsed?.setCode && pokemonParsed?.collectorNum) {
      return pokemonParsed;
    }

    // 4. Fallback seguro: Lorcana/Gundam (mantiene paréntesis propios como "(EW)" intactos)
    return this.concreteStrategies.lorcana.parseLine(line, isSideboard);
  }
}
