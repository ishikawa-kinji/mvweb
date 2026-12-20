export interface CodeMeta {
  code: number;
  de: string;
  en: string;
  dataKind?:
    | 'element'
    | 'state'
    | 'param'
    | 'xparam'
    | 'sparam'
    | 'skillType'
    | 'skill'
    | 'weaponType'
    | 'armorType'
    | 'equipType'
    | 'slotType'
    | 'specialFlag'
    | 'collapseType'
    | 'partyAbility'
    | 'commonEvent'
    | 'none';
  valueKind?: 'percent' | 'int' | 'none';
  value1Kind?: 'percent' | 'int' | 'none';
  value2Kind?: 'int' | 'none';
}

export const TRAIT_CODES: CodeMeta[] = [
  { code: 11, de: 'Element-Rate', en: 'Element Rate', dataKind: 'element', valueKind: 'percent' },
  { code: 12, de: 'Debuff-Rate', en: 'Debuff Rate', dataKind: 'param', valueKind: 'percent' },
  { code: 13, de: 'Zustands-Rate', en: 'State Rate', dataKind: 'state', valueKind: 'percent' },
  { code: 14, de: 'Zustands-Resistenz', en: 'State Resist', dataKind: 'state', valueKind: 'none' },
  { code: 21, de: 'Parameter', en: 'Parameter', dataKind: 'param', valueKind: 'percent' },
  { code: 22, de: 'Ex-Parameter', en: 'Ex-Parameter', dataKind: 'xparam', valueKind: 'percent' },
  { code: 23, de: 'Sp-Parameter', en: 'Sp-Parameter', dataKind: 'sparam', valueKind: 'percent' },
  { code: 31, de: 'Angriffs-Element', en: 'Attack Element', dataKind: 'element', valueKind: 'none' },
  { code: 32, de: 'Angriffs-Zustand', en: 'Attack State', dataKind: 'state', valueKind: 'percent' },
  { code: 33, de: 'Angriffs-Tempo', en: 'Attack Speed', dataKind: 'none', valueKind: 'int' },
  { code: 34, de: 'Angriffs-Anzahl +', en: 'Attack Times +', dataKind: 'none', valueKind: 'int' },
  { code: 41, de: 'Skill-Typ hinzufügen', en: 'Add Skill Type', dataKind: 'skillType', valueKind: 'none' },
  { code: 42, de: 'Skill-Typ sperren', en: 'Seal Skill Type', dataKind: 'skillType', valueKind: 'none' },
  { code: 43, de: 'Skill hinzufügen', en: 'Add Skill', dataKind: 'skill', valueKind: 'none' },
  { code: 44, de: 'Skill sperren', en: 'Seal Skill', dataKind: 'skill', valueKind: 'none' },
  { code: 51, de: 'Waffe ausrüstbar', en: 'Equip Weapon', dataKind: 'weaponType', valueKind: 'none' },
  { code: 52, de: 'Rüstung ausrüstbar', en: 'Equip Armor', dataKind: 'armorType', valueKind: 'none' },
  { code: 53, de: 'Ausrüstung sperren', en: 'Lock Equip', dataKind: 'equipType', valueKind: 'none' },
  { code: 54, de: 'Ausrüstung versiegeln', en: 'Seal Equip', dataKind: 'equipType', valueKind: 'none' },
  { code: 55, de: 'Slot-Typ', en: 'Slot Type', dataKind: 'slotType', valueKind: 'none' },
  { code: 61, de: 'Zusatz-Aktion', en: 'Action Times +', dataKind: 'none', valueKind: 'percent' },
  { code: 62, de: 'Spezial-Flag', en: 'Special Flag', dataKind: 'specialFlag', valueKind: 'none' },
  { code: 63, de: 'Kollaps-Effekt', en: 'Collapse Effect', dataKind: 'collapseType', valueKind: 'none' },
  { code: 64, de: 'Gruppen-Fähigkeit', en: 'Party Ability', dataKind: 'partyAbility', valueKind: 'none' },
];

export const EFFECT_CODES: CodeMeta[] = [
  { code: 11, de: 'HP wiederherstellen', en: 'Recover HP', dataKind: 'none', value1Kind: 'percent', value2Kind: 'int' },
  { code: 12, de: 'MP wiederherstellen', en: 'Recover MP', dataKind: 'none', value1Kind: 'percent', value2Kind: 'int' },
  { code: 13, de: 'TP gewinnen', en: 'Gain TP', dataKind: 'none', value1Kind: 'int', value2Kind: 'none' },
  { code: 21, de: 'Zustand hinzufügen', en: 'Add State', dataKind: 'state', value1Kind: 'percent', value2Kind: 'none' },
  { code: 22, de: 'Zustand entfernen', en: 'Remove State', dataKind: 'state', value1Kind: 'percent', value2Kind: 'none' },
  { code: 31, de: 'Buff hinzufügen', en: 'Add Buff', dataKind: 'param', value1Kind: 'int', value2Kind: 'none' },
  { code: 32, de: 'Debuff hinzufügen', en: 'Add Debuff', dataKind: 'param', value1Kind: 'int', value2Kind: 'none' },
  { code: 33, de: 'Buff entfernen', en: 'Remove Buff', dataKind: 'param', value1Kind: 'none', value2Kind: 'none' },
  { code: 34, de: 'Debuff entfernen', en: 'Remove Debuff', dataKind: 'param', value1Kind: 'none', value2Kind: 'none' },
  { code: 41, de: 'Spezial: Flucht', en: 'Special: Escape', dataKind: 'none', value1Kind: 'none', value2Kind: 'none' },
  { code: 42, de: 'Parameter steigern', en: 'Grow', dataKind: 'param', value1Kind: 'int', value2Kind: 'none' },
  { code: 43, de: 'Skill lernen', en: 'Learn Skill', dataKind: 'skill', value1Kind: 'none', value2Kind: 'none' },
  { code: 44, de: 'Common Event', en: 'Common Event', dataKind: 'commonEvent', value1Kind: 'none', value2Kind: 'none' },
];

export const PARAM_LABELS = {
  de: ['Max HP', 'Max MP', 'Angriff', 'Verteidigung', 'M.Angriff', 'M.Verteidigung', 'Geschick', 'Glück'],
  en: ['Max HP', 'Max MP', 'Attack', 'Defense', 'M.Attack', 'M.Defense', 'Agility', 'Luck'],
};

export const XPARAM_LABELS = {
  de: ['Treffer', 'Ausweichen', 'Kritisch', 'Krit. Ausw.', 'Magie-Ausw.', 'Magie-Refl.', 'Konter', 'HP-Regen', 'MP-Regen', 'TP-Regen'],
  en: ['Hit Rate', 'Evasion', 'Critical Rate', 'Crit Evasion', 'Magic Evasion', 'Magic Reflect', 'Counter', 'HP Regen', 'MP Regen', 'TP Regen'],
};

export const SPARAM_LABELS = {
  de: ['Ziel-Rate', 'Schutz-Effekt', 'Heil-Effekt', 'Pharmakologie', 'MP-Kosten', 'TP-Ladung', 'Phys. Schaden', 'Mag. Schaden', 'Boden-Schaden', 'EXP-Rate'],
  en: ['Target Rate', 'Guard Effect', 'Recovery Effect', 'Pharmacology', 'MP Cost Rate', 'TP Charge Rate', 'Physical Dmg', 'Magical Dmg', 'Floor Dmg', 'EXP Rate'],
};

export const SLOT_TYPES = { de: ['Normal', 'Zweihandkampf (Dual Wield)'], en: ['Normal', 'Dual Wield'] };
export const SPECIAL_FLAGS = {
  de: ['Auto-Kampf', 'Schutz', 'Beschützen', 'TP erhalten'],
  en: ['Auto Battle', 'Guard', 'Substitute', 'Preserve TP'],
};
export const COLLAPSE_TYPES = {
  de: ['Normal', 'Boss', 'Sofort', 'Nicht verschwinden'],
  en: ['Normal', 'Boss', 'Instant', 'No Disappear'],
};
export const PARTY_ABILITIES = {
  de: ['Halbe Begegnungen', 'Keine Begegnungen', 'Kein Hinterhalt', 'Erhöhte Prävention', 'Doppeltes Gold', 'Doppelte Drops'],
  en: ['Encounter Half', 'Encounter None', 'Cancel Surprise', 'Raise Preemptive', 'Gold Double', 'Drop Item Double'],
};

export const SCOPES = {
  de: ['Keine', '1 Gegner', 'Alle Gegner', '1 Zufalls-Gegner', '2 Zufalls-Gegner', '3 Zufalls-Gegner', '4 Zufalls-Gegner', '1 Verbündeter', 'Alle Verbündeten', '1 Gefallener', 'Alle Gefallenen', 'Anwender'],
  en: ['None', '1 Enemy', 'All Enemies', '1 Random Enemy', '2 Random Enemies', '3 Random Enemies', '4 Random Enemies', '1 Ally', 'All Allies', '1 Ally (Dead)', 'All Allies (Dead)', 'The User'],
};

export const OCCASIONS = {
  de: ['Immer', 'Nur Kampf', 'Nur Menü', 'Nie'],
  en: ['Always', 'Battle Screen', 'Menu Screen', 'Never'],
};

export const HIT_TYPES = {
  de: ['Sicherer Treffer', 'Physisch', 'Magisch'],
  en: ['Certain Hit', 'Physical Attack', 'Magical Attack'],
};

export const DAMAGE_TYPES = {
  de: ['Keiner', 'HP-Schaden', 'MP-Schaden', 'HP-Heilung', 'MP-Heilung', 'HP-Entzug', 'MP-Entzug'],
  en: ['None', 'HP Damage', 'MP Damage', 'HP Recover', 'MP Recover', 'HP Drain', 'MP Drain'],
};

export const ITEM_TYPES = {
  de: ['', 'Regulär', 'Schlüsselgegenstand', 'Verstecktes Item A', 'Verstecktes Item B'],
  en: ['', 'Regular Item', 'Key Item', 'Hidden Item A', 'Hidden Item B'],
};

export const RESTRICTIONS = {
  de: ['Keine', 'Gegner angreifen', 'Alle angreifen', 'Verbündete angreifen', 'Handlungsunfähig'],
  en: ['None', 'Attack an enemy', 'Attack anyone', 'Attack an ally', 'Cannot move'],
};

export const AUTO_REMOVAL_TIMINGS = {
  de: ['Keine', 'Aktionsende', 'Rundenende'],
  en: ['None', 'Action End', 'Turn End'],
};

export const STATE_MOTIONS = {
  de: ['Normal', 'Abnormal', 'Schlaf', 'Tot'],
  en: ['Normal', 'Abnormal', 'Sleep', 'Dead'],
};

export const STATE_OVERLAYS = {
  de: ['Keines', 'Gift', 'Blindheit', 'Stille', 'Wut', 'Verwirrung', 'Faszination', 'Schlaf', 'Paralyse', 'Betäubt', 'Benutzerdef.'],
  en: ['None', 'Poison', 'Blind', 'Silence', 'Rage', 'Confusion', 'Fascination', 'Sleep', 'Paralysis', 'Stun', 'Custom'],
};

export const ANIM_POSITIONS = {
  de: ['Kopf', 'Mitte', 'Füße', 'Bildschirm'],
  en: ['Head', 'Center', 'Feet', 'Screen'],
};

export const FLASH_SCOPES = {
  de: ['Keiner', 'Ziel', 'Bildschirm', 'Ziel ausblenden'],
  en: ['None', 'Target', 'Screen', 'Hide Target'],
};

export const TILESET_MODES = {
  de: ['Weltkarte', 'Gebiet / Dungeon'],
  en: ['World', 'Area'],
};

export const COMMON_EVENT_TRIGGERS = {
  de: ['Keiner', 'Autorun', 'Parallel'],
  en: ['None', 'Autorun', 'Parallel'],
};

export const ENEMY_CONDITION_TYPES = {
  de: ['Immer', 'Runde', 'HP', 'MP', 'Zustand', 'Gruppen-Level', 'Schalter'],
  en: ['Always', 'Turn', 'HP', 'MP', 'State', 'Party Level', 'Switch'],
};

export const DROP_KINDS = {
  de: ['Keiner', 'Gegenstand', 'Waffe', 'Rüstung'],
  en: ['None', 'Item', 'Weapon', 'Armor'],
};

export const TROOP_SPANS = {
  de: ['Kampf', 'Runde', 'Moment'],
  en: ['Battle', 'Turn', 'Moment'],
};

export const TILESET_SLOT_LABELS = ['A1', 'A2', 'A3', 'A4', 'A5', 'B', 'C', 'D', 'E'];

export const SYSTEM_SOUND_LABELS = {
  de: [
    'Cursor', 'OK / Bestätigen', 'Abbrechen', 'Buzzer / Fehler', 'Ausrüsten', 'Speichern',
    'Laden', 'Kampfstart', 'Flucht', 'Gegner-Angriff', 'Gegner-Schaden', 'Gegner-Kollaps',
    'Boss-Kollaps 1', 'Boss-Kollaps 2', 'Akteur-Schaden', 'Kollaps', 'Heilung', 'Fehlschlag',
    'Ausweichen', 'Magie-Ausw.', 'Magie-Refl.', 'Shop', 'Item benutzen', 'Skill benutzen',
  ],
  en: [
    'Cursor', 'OK', 'Cancel', 'Buzzer', 'Equip', 'Save',
    'Load', 'Battle Start', 'Escape', 'Enemy Attack', 'Enemy Damage', 'Enemy Collapse',
    'Boss Collapse 1', 'Boss Collapse 2', 'Actor Damage', 'Collapse', 'Recovery', 'Miss',
    'Evasion', 'Magic Evasion', 'Magic Reflection', 'Shop', 'Use Item', 'Use Skill',
  ],
};

export const COMMAND_NAMES_LABELS = [
  'Fight', 'Escape', 'Attack', 'Guard', 'Item', 'Skill', 'Equip', 'Status', 'Formation',
  'Save', 'Game End', 'Options', 'Weapon', 'Armor', 'Key Item', 'Equip 2', 'Optimize',
  'Clear', 'New Game', 'Continue', '(Unused 20)', 'To Title', 'Cancel', '(Unused 23)',
  'Buy', 'Sell',
];

export const EVENT_CODE_NAMES: Record<number, string> = {
  0: 'End',
  101: 'Show Text',
  102: 'Show Choices',
  108: 'Comment',
  111: 'Conditional Branch',
  112: 'Loop',
  113: 'Break Loop',
  115: 'Exit Event',
  117: 'Common Event',
  121: 'Control Switches',
  122: 'Control Variables',
  123: 'Control Self Switch',
  125: 'Change Gold',
  126: 'Change Items',
  201: 'Transfer Player',
  205: 'Set Movement Route',
  230: 'Wait',
  241: 'Play BGM',
  245: 'Play BGS',
  249: 'Play ME',
  250: 'Play SE',
  355: 'Script',
  356: 'Plugin Command',
  401: 'Text Line',
  402: 'When [Choice]',
  404: 'End Choices',
  411: 'Else',
  412: 'End Branch',
  413: 'Repeat Above',
  505: 'Move Route Cmd',
  655: 'Script Line',
};
