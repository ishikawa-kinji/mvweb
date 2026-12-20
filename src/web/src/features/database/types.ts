export interface MVAudioFile {
  name: string;
  pan: number;
  pitch: number;
  volume: number;
}

export interface MVTrait {
  code: number;
  dataId: number;
  value: number;
}

export interface MVEffect {
  code: number;
  dataId: number;
  value1: number;
  value2: number;
}

export interface MVDamage {
  critical: boolean;
  elementId: number;
  formula: string;
  type: number;
  variance: number;
}

export interface MVLearning {
  level: number;
  note: string;
  skillId: number;
}

export interface MVEnemyAction {
  conditionParam1: number;
  conditionParam2: number;
  conditionType: number;
  rating: number;
  skillId: number;
}

export interface MVDropItem {
  dataId: number;
  denominator: number;
  kind: number;
}

export interface MVTroopMember {
  enemyId: number;
  x: number;
  y: number;
  hidden: boolean;
}

export interface MVEventCommand {
  code: number;
  indent: number;
  parameters: unknown[];
}

export interface MVTroopPageConditions {
  actorHp: number;
  actorId: number;
  actorValid: boolean;
  enemyHp: number;
  enemyIndex: number;
  enemyValid: boolean;
  switchId: number;
  switchValid: boolean;
  turnA: number;
  turnB: number;
  turnEnding: boolean;
  turnValid: boolean;
}

export interface MVTroopPage {
  conditions: MVTroopPageConditions;
  list: MVEventCommand[];
  span: number;
}

export interface MVAnimationTiming {
  flashColor: [number, number, number, number];
  flashDuration: number;
  flashScope: number;
  frame: number;
  se: MVAudioFile | null;
}

export interface MVVehicle {
  bgm: MVAudioFile;
  characterIndex: number;
  characterName: string;
  startMapId: number;
  startX: number;
  startY: number;
}

export interface MVAttackMotion {
  type: number;
  weaponImageId: number;
}

export interface MVBaseRecord {
  id: number;
  name: string;
  [key: string]: unknown;
}

export interface MVActor extends MVBaseRecord {
  battlerName: string;
  characterIndex: number;
  characterName: string;
  classId: number;
  equips: number[];
  faceIndex: number;
  faceName: string;
  traits: MVTrait[];
  initialLevel: number;
  maxLevel: number;
  nickname: string;
  note: string;
  profile: string;
}

export interface MVClass extends MVBaseRecord {
  expParams: [number, number, number, number];
  traits: MVTrait[];
  learnings: MVLearning[];
  note: string;
  params: number[][];
}

export interface MVSkill extends MVBaseRecord {
  animationId: number;
  damage: MVDamage;
  description: string;
  effects: MVEffect[];
  hitType: number;
  iconIndex: number;
  message1: string;
  message2: string;
  mpCost: number;
  note: string;
  occasion: number;
  repeats: number;
  requiredWtypeId1: number;
  requiredWtypeId2: number;
  scope: number;
  speed: number;
  stypeId: number;
  successRate: number;
  tpCost: number;
  tpGain: number;
}

export interface MVItem extends MVBaseRecord {
  animationId: number;
  consumable: boolean;
  damage: MVDamage;
  description: string;
  effects: MVEffect[];
  hitType: number;
  iconIndex: number;
  itypeId: number;
  note: string;
  occasion: number;
  price: number;
  repeats: number;
  scope: number;
  speed: number;
  successRate: number;
  tpGain: number;
}

export interface MVWeapon extends MVBaseRecord {
  animationId: number;
  description: string;
  etypeId: number;
  traits: MVTrait[];
  iconIndex: number;
  note: string;
  params: number[];
  price: number;
  wtypeId: number;
}

export interface MVArmor extends MVBaseRecord {
  atypeId: number;
  description: string;
  etypeId: number;
  traits: MVTrait[];
  iconIndex: number;
  note: string;
  params: number[];
  price: number;
}

export interface MVEnemy extends MVBaseRecord {
  actions: MVEnemyAction[];
  battlerHue: number;
  battlerName: string;
  dropItems: MVDropItem[];
  exp: number;
  traits: MVTrait[];
  gold: number;
  note: string;
  params: number[];
}

export interface MVTroop extends MVBaseRecord {
  members: MVTroopMember[];
  pages: MVTroopPage[];
}

export interface MVState extends MVBaseRecord {
  autoRemovalTiming: number;
  chanceByDamage: number;
  description?: string;
  iconIndex: number;
  maxTurns: number;
  message1: string;
  message2: string;
  message3: string;
  message4: string;
  minTurns: number;
  motion: number;
  note: string;
  overlay: number;
  priority: number;
  releaseByDamage?: boolean;
  removeAtBattleEnd: boolean;
  removeByDamage: boolean;
  removeByRestriction: boolean;
  removeByWalking: boolean;
  restriction: number;
  stepsToRemove: number;
  traits: MVTrait[];
}

export interface MVAnimation extends MVBaseRecord {
  animation1Hue: number;
  animation1Name: string;
  animation2Hue: number;
  animation2Name: string;
  frames: number[][][];
  position: number;
  timings: MVAnimationTiming[];
}

export interface MVTileset extends MVBaseRecord {
  flags: number[];
  mode: number;
  note: string;
  tilesetNames: string[];
}

export interface MVCommonEvent extends MVBaseRecord {
  list: MVEventCommand[];
  switchId: number;
  trigger: number;
}

export interface MVSystem {
  airship: MVVehicle;
  armorTypes: string[];
  attackMotions: MVAttackMotion[];
  battleBgm: MVAudioFile;
  battleback1Name: string;
  battleback2Name: string;
  battlerHue: number;
  battlerName: string;
  boat: MVVehicle;
  currencyUnit: string;
  defeatMe: MVAudioFile;
  editMapId: number;
  elements: string[];
  equipTypes: string[];
  gameTitle: string;
  gameoverMe: MVAudioFile;
  locale: string;
  magicSkills: number[];
  menuCommands: boolean[];
  optDisplayTp: boolean;
  optDrawTitle: boolean;
  optExtraExp: boolean;
  optFloorDeath: boolean;
  optFollowers: boolean;
  optSideView: boolean;
  optSlipDeath: boolean;
  optTransparent: boolean;
  partyMembers: number[];
  ship: MVVehicle;
  skillTypes: string[];
  sounds: MVAudioFile[];
  startMapId: number;
  startX: number;
  startY: number;
  switches: string[];
  terms: {
    basic: string[];
    commands: (string | null)[];
    params: string[];
    messages: Record<string, string>;
  };
  testBattlers: Array<{ actorId: number; equips: number[]; level: number }>;
  testTroopId: number;
  title1Name: string;
  title2Name: string;
  titleBgm: MVAudioFile;
  variables: string[];
  versionId: number;
  victoryMe: MVAudioFile;
  weaponTypes: string[];
  windowTone: [number, number, number, number];
  [key: string]: unknown;
}

export interface MVMapInfo {
  id: number;
  expanded: boolean;
  name: string;
  order: number;
  parentId: number;
  scrollX: number;
  scrollY: number;
}

export type DatabaseFileKey =
  | 'System.json'
  | 'Actors.json'
  | 'Classes.json'
  | 'Skills.json'
  | 'Items.json'
  | 'Weapons.json'
  | 'Armors.json'
  | 'Enemies.json'
  | 'Troops.json'
  | 'States.json'
  | 'Animations.json'
  | 'Tilesets.json'
  | 'CommonEvents.json';

export interface DatabaseStateMap {
  'System.json': MVSystem;
  'Actors.json': (MVActor | null)[];
  'Classes.json': (MVClass | null)[];
  'Skills.json': (MVSkill | null)[];
  'Items.json': (MVItem | null)[];
  'Weapons.json': (MVWeapon | null)[];
  'Armors.json': (MVArmor | null)[];
  'Enemies.json': (MVEnemy | null)[];
  'Troops.json': (MVTroop | null)[];
  'States.json': (MVState | null)[];
  'Animations.json': (MVAnimation | null)[];
  'Tilesets.json': (MVTileset | null)[];
  'CommonEvents.json': (MVCommonEvent | null)[];
}

export const ALL_DATABASE_FILES: DatabaseFileKey[] = [
  'Actors.json',
  'Classes.json',
  'Skills.json',
  'Items.json',
  'Weapons.json',
  'Armors.json',
  'Enemies.json',
  'Troops.json',
  'States.json',
  'Animations.json',
  'Tilesets.json',
  'CommonEvents.json',
  'System.json',
];
