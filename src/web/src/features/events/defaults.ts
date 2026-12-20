import { nextBlockUid } from './converter';
import type { EventBlock, MVEventPage, MVMapEvent, MVMoveRoute } from './types';

export function createDefaultMoveRoute(): MVMoveRoute {
  return {
    list: [{ code: 0, parameters: [] }],
    repeat: true,
    skippable: false,
    wait: false,
  };
}

export function createDefaultEventPage(): MVEventPage {
  return {
    conditions: {
      actorId: 1,
      actorValid: false,
      itemId: 1,
      itemValid: false,
      selfSwitchCh: 'A',
      selfSwitchValid: false,
      switch1Id: 1,
      switch1Valid: false,
      switch2Id: 1,
      switch2Valid: false,
      variableId: 1,
      variableValid: false,
      variableValue: 0,
    },
    directionFix: false,
    image: {
      characterIndex: 0,
      characterName: '',
      direction: 2,
      pattern: 0,
      tileId: 0,
    },
    list: [{ code: 0, indent: 0, parameters: [] }],
    moveFrequency: 3,
    moveRoute: createDefaultMoveRoute(),
    moveSpeed: 3,
    moveType: 0,
    priorityType: 0,
    stepAnime: false,
    through: false,
    trigger: 0,
    walkAnime: true,
  };
}

export function createDefaultMapEvent(id: number, x = 0, y = 0): MVMapEvent {
  return {
    id,
    name: `EV${String(id).padStart(3, '0')}`,
    note: '',
    pages: [createDefaultEventPage()],
    x,
    y,
  };
}

export function createDefaultBlock(code: number): EventBlock {
  const uid = nextBlockUid();
  switch (code) {
    case 101:
      return { uid, code, parameters: ['', 0, 0, 2], lines: [''] };
    case 102:
      return {
        uid,
        code,
        parameters: [['Yes', 'No'], 1, 0, 2, 0],
        choiceBranches: [
          { index: 0, label: 'Yes', blocks: [] },
          { index: 1, label: 'No', blocks: [] },
        ],
        hasCancelBranch: false,
        cancelBlocks: [],
      };
    case 103:
      return { uid, code, parameters: [1, 1] };
    case 104:
      return { uid, code, parameters: [1, 2] };
    case 105:
      return { uid, code, parameters: [2, false], lines: [''] };
    case 108:
      return { uid, code, parameters: [''], lines: [''] };
    case 111:
      return { uid, code, parameters: [0, 1, 0], thenBlocks: [], hasElse: false, elseBlocks: [] };
    case 112:
      return { uid, code, parameters: [], bodyBlocks: [] };
    case 113:
    case 115:
    case 206:
    case 214:
    case 217:
    case 221:
    case 222:
    case 243:
    case 244:
    case 251:
    case 340:
    case 351:
    case 352:
    case 353:
    case 354:
      return { uid, code, parameters: [] };
    case 117:
      return { uid, code, parameters: [1] };
    case 118:
    case 119:
    case 261:
    case 356:
      return { uid, code, parameters: [''] };
    case 121:
      return { uid, code, parameters: [1, 1, 0] };
    case 122:
      return { uid, code, parameters: [1, 1, 0, 0, 0] };
    case 123:
      return { uid, code, parameters: ['A', 0] };
    case 124:
      return { uid, code, parameters: [0, 60] };
    case 125:
      return { uid, code, parameters: [0, 0, 50] };
    case 126:
    case 127:
    case 128:
      return { uid, code, parameters: [1, 0, 0, 1, false] };
    case 129:
      return { uid, code, parameters: [1, 0, false] };
    case 132:
    case 133:
    case 139:
      return { uid, code, parameters: [{ name: '', volume: 90, pitch: 100, pan: 0 }] };
    case 134:
    case 135:
    case 136:
    case 137:
    case 216:
    case 281:
      return { uid, code, parameters: [0] };
    case 138:
      return { uid, code, parameters: [[0, 0, 0, 0]] };
    case 140:
      return { uid, code, parameters: [0, { name: '', volume: 90, pitch: 100, pan: 0 }] };
    case 201:
      return { uid, code, parameters: [0, 1, 0, 0, 0, 0] };
    case 202:
      return { uid, code, parameters: [0, 0, 1, 0, 0] };
    case 203:
      return { uid, code, parameters: [0, 0, 0, 0, 0] };
    case 204:
      return { uid, code, parameters: [2, 1, 4] };
    case 205:
      return { uid, code, parameters: [0, { list: [{ code: 0 }], repeat: false, skippable: false, wait: true }] };
    case 211:
      return { uid, code, parameters: [0] };
    case 212:
      return { uid, code, parameters: [0, 1, false] };
    case 213:
      return { uid, code, parameters: [0, 1, false] };
    case 223:
      return { uid, code, parameters: [[0, 0, 0, 0], 60, true] };
    case 224:
      return { uid, code, parameters: [[255, 255, 255, 170], 60, true] };
    case 225:
      return { uid, code, parameters: [5, 5, 60, true] };
    case 230:
      return { uid, code, parameters: [60] };
    case 231:
      return { uid, code, parameters: [1, '', 0, 0, 0, 0, 100, 100, 255, 0] };
    case 232:
      return { uid, code, parameters: [1, 0, 0, 0, 0, 0, 100, 100, 255, 0, 60, true] };
    case 233:
      return { uid, code, parameters: [1, 0] };
    case 234:
      return { uid, code, parameters: [1, [0, 0, 0, 0], 60, true] };
    case 235:
      return { uid, code, parameters: [1] };
    case 236:
      return { uid, code, parameters: ['none', 5, 60, true] };
    case 241:
    case 245:
    case 249:
    case 250:
      return { uid, code, parameters: [{ name: '', volume: 90, pitch: 100, pan: 0 }] };
    case 242:
    case 246:
      return { uid, code, parameters: [10] };
    case 282:
      return { uid, code, parameters: [1] };
    case 283:
      return { uid, code, parameters: ['', ''] };
    case 284:
      return { uid, code, parameters: ['', false, false, 0, 0] };
    case 285:
      return { uid, code, parameters: [1, 0, 0, 0, 0] };
    case 301:
      return {
        uid,
        code,
        parameters: [0, 1, false, false],
        hasBattleBranches: false,
        winBlocks: [],
        escapeBlocks: [],
        loseBlocks: [],
      };
    case 302:
      return {
        uid,
        code,
        parameters: [0, 1, 0, 0, false],
        shopGoods: [{ type: 0, id: 1, priceType: 0, price: 0 }],
      };
    case 303:
      return { uid, code, parameters: [1, 8] };
    case 311:
      return { uid, code, parameters: [0, 0, 0, 0, 100, false] };
    case 312:
      return { uid, code, parameters: [0, 0, 0, 0, 50] };
    case 313:
      return { uid, code, parameters: [0, 0, 0, 1] };
    case 314:
      return { uid, code, parameters: [0, 0] };
    case 315:
      return { uid, code, parameters: [0, 0, 0, 0, 100, false] };
    case 316:
      return { uid, code, parameters: [0, 0, 0, 0, 1, false] };
    case 317:
      return { uid, code, parameters: [0, 0, 0, 0, 0, 1] };
    case 318:
      return { uid, code, parameters: [0, 0, 0, 1] };
    case 319:
      return { uid, code, parameters: [1, 1, 0] };
    case 320:
    case 324:
    case 325:
      return { uid, code, parameters: [1, ''] };
    case 321:
      return { uid, code, parameters: [1, 1, false] };
    case 322:
      return { uid, code, parameters: [1, '', 0, '', 0, ''] };
    case 323:
      return { uid, code, parameters: [0, '', 0] };
    case 326:
      return { uid, code, parameters: [0, 0, 0, 0, 25] };
    case 331:
      return { uid, code, parameters: [-1, 0, 0, 100, false] };
    case 332:
      return { uid, code, parameters: [-1, 0, 0, 50] };
    case 333:
      return { uid, code, parameters: [-1, 0, 1] };
    case 334:
      return { uid, code, parameters: [-1] };
    case 335:
      return { uid, code, parameters: [0] };
    case 336:
      return { uid, code, parameters: [0, 1] };
    case 337:
      return { uid, code, parameters: [0, 1, false] };
    case 339:
      return { uid, code, parameters: [0, 0, 1, -1] };
    case 342:
      return { uid, code, parameters: [-1, 0, 0, 25] };
    case 355:
      return { uid, code, parameters: [''], lines: [''] };
    default:
      return { uid, code, parameters: [] };
  }
}
