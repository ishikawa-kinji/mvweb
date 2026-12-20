import type {
  MVActor,
  MVAnimation,
  MVArmor,
  MVClass,
  MVCommonEvent,
  MVEnemy,
  MVItem,
  MVSkill,
  MVState,
  MVTileset,
  MVTroop,
  MVWeapon,
} from './types';

function makeClassParams(): number[][] {
  return Array.from({ length: 8 }, (_, p) =>
    Array.from({ length: 100 }, (_, lv) => {
      if (lv === 0) return p === 0 || p === 2 ? 1 : 0;
      if (p === 0) return 400 + lv * 50;
      if (p === 1) return 80 + lv * 10;
      if (p === 6 || p === 7) return Math.round(30 + lv * 2.5);
      return Math.round(15 + lv * 1.25);
    }),
  );
}

export function createDefaultActor(id: number): MVActor {
  return {
    id,
    battlerName: '',
    characterIndex: 0,
    characterName: '',
    classId: 1,
    equips: [0, 0, 0, 0, 0],
    faceIndex: 0,
    faceName: '',
    traits: [],
    initialLevel: 1,
    maxLevel: 99,
    name: '',
    nickname: '',
    note: '',
    profile: '',
  };
}

export function createDefaultClass(id: number): MVClass {
  return {
    id,
    expParams: [30, 20, 30, 30],
    traits: [],
    learnings: [],
    name: '',
    note: '',
    params: makeClassParams(),
  };
}

export function createDefaultSkill(id: number): MVSkill {
  return {
    id,
    animationId: 0,
    damage: { critical: false, elementId: 0, formula: '0', type: 0, variance: 20 },
    description: '',
    effects: [],
    hitType: 0,
    iconIndex: 0,
    message1: '',
    message2: '',
    mpCost: 0,
    name: '',
    note: '',
    occasion: 0,
    repeats: 1,
    requiredWtypeId1: 0,
    requiredWtypeId2: 0,
    scope: 1,
    speed: 0,
    stypeId: 1,
    successRate: 100,
    tpCost: 0,
    tpGain: 0,
  };
}

export function createDefaultItem(id: number): MVItem {
  return {
    id,
    animationId: 0,
    consumable: true,
    damage: { critical: false, elementId: 0, formula: '0', type: 0, variance: 20 },
    description: '',
    effects: [],
    hitType: 0,
    iconIndex: 0,
    itypeId: 1,
    name: '',
    note: '',
    occasion: 0,
    price: 0,
    repeats: 1,
    scope: 7,
    speed: 0,
    successRate: 100,
    tpGain: 0,
  };
}

export function createDefaultWeapon(id: number): MVWeapon {
  return {
    id,
    animationId: 0,
    description: '',
    etypeId: 1,
    traits: [
      { code: 31, dataId: 1, value: 0 },
      { code: 22, dataId: 0, value: 0 },
    ],
    iconIndex: 0,
    name: '',
    note: '',
    params: [0, 0, 0, 0, 0, 0, 0, 0],
    price: 0,
    wtypeId: 0,
  };
}

export function createDefaultArmor(id: number): MVArmor {
  return {
    id,
    atypeId: 0,
    description: '',
    etypeId: 2,
    traits: [{ code: 22, dataId: 1, value: 0 }],
    iconIndex: 0,
    name: '',
    note: '',
    params: [0, 0, 0, 0, 0, 0, 0, 0],
    price: 0,
  };
}

export function createDefaultEnemy(id: number): MVEnemy {
  return {
    id,
    actions: [{ conditionParam1: 0, conditionParam2: 0, conditionType: 0, rating: 5, skillId: 1 }],
    battlerHue: 0,
    battlerName: '',
    dropItems: [
      { dataId: 1, denominator: 1, kind: 0 },
      { dataId: 1, denominator: 1, kind: 0 },
      { dataId: 1, denominator: 1, kind: 0 },
    ],
    exp: 0,
    traits: [
      { code: 22, dataId: 0, value: 0.95 },
      { code: 22, dataId: 1, value: 0.05 },
      { code: 31, dataId: 1, value: 0 },
    ],
    gold: 0,
    name: '',
    note: '',
    params: [100, 0, 10, 10, 10, 10, 10, 10],
  };
}

export function createDefaultTroop(id: number): MVTroop {
  return {
    id,
    members: [],
    name: '',
    pages: [
      {
        conditions: {
          actorHp: 50,
          actorId: 1,
          actorValid: false,
          enemyHp: 50,
          enemyIndex: 0,
          enemyValid: false,
          switchId: 1,
          switchValid: false,
          turnA: 0,
          turnB: 0,
          turnEnding: false,
          turnValid: false,
        },
        list: [{ code: 0, indent: 0, parameters: [] }],
        span: 0,
      },
    ],
  };
}

export function createDefaultState(id: number): MVState {
  return {
    id,
    autoRemovalTiming: 0,
    chanceByDamage: 100,
    description: '',
    iconIndex: 0,
    maxTurns: 1,
    message1: '',
    message2: '',
    message3: '',
    message4: '',
    minTurns: 1,
    motion: 0,
    name: '',
    note: '',
    overlay: 0,
    priority: 50,
    removeAtBattleEnd: false,
    removeByDamage: false,
    removeByRestriction: false,
    removeByWalking: false,
    restriction: 0,
    stepsToRemove: 100,
    traits: [],
  };
}

export function createDefaultAnimation(id: number): MVAnimation {
  return {
    id,
    animation1Hue: 0,
    animation1Name: '',
    animation2Hue: 0,
    animation2Name: '',
    frames: [[]],
    name: '',
    position: 1,
    timings: [],
  };
}

export function createDefaultTileset(id: number): MVTileset {
  return {
    id,
    flags: Array.from({ length: 8192 }, () => 16),
    mode: 1,
    name: '',
    note: '',
    tilesetNames: ['', '', '', '', '', '', '', '', ''],
  };
}

export function createDefaultCommonEvent(id: number): MVCommonEvent {
  return {
    id,
    list: [{ code: 0, indent: 0, parameters: [] }],
    name: '',
    switchId: 1,
    trigger: 0,
  };
}
