import type {
  MVActor,
  MVAnimation,
  MVArmor,
  MVClass,
  MVCommonEvent,
  MVEnemy,
  MVEventCommand,
  MVItem,
  MVMapInfo,
  MVSkill,
  MVState,
  MVSystem,
  MVTileset,
  MVTroop,
  MVWeapon,
} from '../database/types';

export type { MVEventCommand };

export interface MVMoveCommand {
  code: number;
  parameters?: unknown[];
}

export interface MVMoveRoute {
  list: MVMoveCommand[];
  repeat: boolean;
  skippable: boolean;
  wait: boolean;
}

export interface MVEventPageConditions {
  actorId: number;
  actorValid: boolean;
  itemId: number;
  itemValid: boolean;
  selfSwitchCh: 'A' | 'B' | 'C' | 'D' | string;
  selfSwitchValid: boolean;
  switch1Id: number;
  switch1Valid: boolean;
  switch2Id: number;
  switch2Valid: boolean;
  variableId: number;
  variableValid: boolean;
  variableValue: number;
}

export interface MVEventPageImage {
  characterIndex: number;
  characterName: string;
  direction: number; // 2, 4, 6, 8
  pattern: number;   // 0, 1, 2
  tileId: number;
}

export interface MVEventPage {
  conditions: MVEventPageConditions;
  directionFix: boolean;
  image: MVEventPageImage;
  list: MVEventCommand[];
  moveFrequency: number;
  moveRoute: MVMoveRoute;
  moveSpeed: number;
  moveType: number;
  priorityType: number; // 0 below, 1 same, 2 above
  stepAnime: boolean;
  through: boolean;
  trigger: number; // 0 action, 1 player touch, 2 event touch, 3 autorun, 4 parallel
  walkAnime: boolean;
  [key: string]: unknown;
}

export interface MVMapEvent {
  id: number;
  name: string;
  note: string;
  pages: MVEventPage[];
  x: number;
  y: number;
  [key: string]: unknown;
}

export interface MVMapData {
  width: number;
  height: number;
  data: number[];
  events: (MVMapEvent | null)[];
  [key: string]: unknown;
}

export interface ChoiceBranch {
  index: number;
  label: string;
  blocks: EventBlock[];
}

export interface ShopGood {
  type: number;      // 0 = Item, 1 = Weapon, 2 = Armor
  id: number;        // 1-based DB id
  priceType: number; // 0 = Standard, 1 = Specify
  price: number;
}

export interface EventBlock {
  uid: string;
  code: number;
  parameters: unknown[];
  // Multi-line commands: 101/401, 105/405, 108/408, 355/655
  lines?: string[];
  // 111 Conditional Branch
  thenBlocks?: EventBlock[];
  hasElse?: boolean;
  elseBlocks?: EventBlock[];
  // 102 Show Choices
  choiceBranches?: ChoiceBranch[];
  hasCancelBranch?: boolean;
  cancelBlocks?: EventBlock[];
  // 112 Loop
  bodyBlocks?: EventBlock[];
  // 301 Battle Processing (601 Win / 602 Escape / 603 Lose / 604 End)
  hasBattleBranches?: boolean;
  winBlocks?: EventBlock[];
  escapeBlocks?: EventBlock[];
  loseBlocks?: EventBlock[];
  // 302 Shop Processing (605 additional goods)
  shopGoods?: ShopGood[];
}

export interface EventReferenceData {
  projectId: string;
  system: MVSystem | null;
  mapInfos: (MVMapInfo | null)[];
  actors: (MVActor | null)[];
  items: (MVItem | null)[];
  weapons: (MVWeapon | null)[];
  armors: (MVArmor | null)[];
  skills: (MVSkill | null)[];
  states: (MVState | null)[];
  commonEvents: (MVCommonEvent | null)[];
  classes?: (MVClass | null)[];
  enemies?: (MVEnemy | null)[];
  troops?: (MVTroop | null)[];
  animations?: (MVAnimation | null)[];
  tilesets?: (MVTileset | null)[];
  mapEvents?: { id: number; name: string }[];
}
