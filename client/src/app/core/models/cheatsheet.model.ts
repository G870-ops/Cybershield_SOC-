import { AttackType, SocNodeId, SocNodeMeta } from './game.model';

export type { SocNodeMeta };

export interface CheatsheetEntry {
  attackType: AttackType;
  tagline: string;
  severityRange: string;
  primaryTargets: SocNodeId[];
  howItWorks: string;
  keyIndicators: string[];
  primaryMitigations: string[];
  quickRule: string;
}

export interface CheatsheetBundle {
  cheatsheets: CheatsheetEntry[];
  socNodes: SocNodeMeta[];
  ranks: string[];
}
