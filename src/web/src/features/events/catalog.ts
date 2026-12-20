export type CommandCategory =
  | 'message'
  | 'flow'
  | 'progression'
  | 'party'
  | 'actor'
  | 'movement'
  | 'character'
  | 'timing'
  | 'screen'
  | 'picture'
  | 'audio'
  | 'scene'
  | 'system'
  | 'map'
  | 'battle'
  | 'advanced';

export interface CommandDefinition {
  code: number;
  category: CommandCategory;
  de: string;
  en: string;
  implemented: boolean;
}

export const CATEGORY_META: Record<
  CommandCategory,
  { de: string; en: string; accent: string; badge: string; border: string }
> = {
  message: {
    de: 'Nachricht',
    en: 'Message',
    accent: 'bg-sky-500',
    badge: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    border: 'border-l-sky-500',
  },
  flow: {
    de: 'Ablaufsteuerung',
    en: 'Flow Control',
    accent: 'bg-amber-500',
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    border: 'border-l-amber-500',
  },
  progression: {
    de: 'Spielfortschritt',
    en: 'Progression',
    accent: 'bg-violet-500',
    badge: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
    border: 'border-l-violet-500',
  },
  party: {
    de: 'Gruppe & Inventar',
    en: 'Party & Inventory',
    accent: 'bg-emerald-500',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    border: 'border-l-emerald-500',
  },
  actor: {
    de: 'Akteur',
    en: 'Actor',
    accent: 'bg-teal-500',
    badge: 'bg-teal-500/15 text-teal-300 border-teal-500/30',
    border: 'border-l-teal-500',
  },
  movement: {
    de: 'Bewegung',
    en: 'Movement',
    accent: 'bg-orange-500',
    badge: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
    border: 'border-l-orange-500',
  },
  character: {
    de: 'Charakter',
    en: 'Character',
    accent: 'bg-amber-600',
    badge: 'bg-amber-600/15 text-amber-300 border-amber-600/30',
    border: 'border-l-amber-600',
  },
  timing: {
    de: 'Timing',
    en: 'Timing',
    accent: 'bg-slate-400',
    badge: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
    border: 'border-l-slate-400',
  },
  screen: {
    de: 'Bildschirm',
    en: 'Screen',
    accent: 'bg-cyan-500',
    badge: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
    border: 'border-l-cyan-500',
  },
  picture: {
    de: 'Bilder',
    en: 'Picture',
    accent: 'bg-pink-500',
    badge: 'bg-pink-500/15 text-pink-300 border-pink-500/30',
    border: 'border-l-pink-500',
  },
  audio: {
    de: 'Audio & Video',
    en: 'Audio & Video',
    accent: 'bg-rose-500',
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    border: 'border-l-rose-500',
  },
  scene: {
    de: 'Szenensteuerung',
    en: 'Scene Control',
    accent: 'bg-red-500',
    badge: 'bg-red-500/15 text-red-300 border-red-500/30',
    border: 'border-l-red-500',
  },
  system: {
    de: 'Systemeinstellungen',
    en: 'System Settings',
    accent: 'bg-indigo-400',
    badge: 'bg-indigo-400/15 text-indigo-300 border-indigo-400/30',
    border: 'border-l-indigo-400',
  },
  map: {
    de: 'Map',
    en: 'Map',
    accent: 'bg-lime-500',
    badge: 'bg-lime-500/15 text-lime-300 border-lime-500/30',
    border: 'border-l-lime-500',
  },
  battle: {
    de: 'Kampf',
    en: 'Battle',
    accent: 'bg-red-600',
    badge: 'bg-red-600/15 text-red-300 border-red-600/30',
    border: 'border-l-red-600',
  },
  advanced: {
    de: 'Erweitert',
    en: 'Advanced',
    accent: 'bg-fuchsia-500',
    badge: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30',
    border: 'border-l-fuchsia-500',
  },
};

export const COMMAND_CATALOG: CommandDefinition[] = [
  // Message
  { code: 101, category: 'message', de: 'Text anzeigen', en: 'Show Text', implemented: true },
  { code: 102, category: 'message', de: 'Auswahl anzeigen', en: 'Show Choices', implemented: true },
  { code: 103, category: 'message', de: 'Zahl eingeben', en: 'Input Number', implemented: true },
  { code: 104, category: 'message', de: 'Item auswählen', en: 'Select Item', implemented: true },
  { code: 105, category: 'message', de: 'Lauftext anzeigen', en: 'Show Scrolling Text', implemented: true },
  { code: 108, category: 'message', de: 'Kommentar', en: 'Comment', implemented: true },

  // Flow Control
  { code: 111, category: 'flow', de: 'Bedingung (Wenn …)', en: 'Conditional Branch', implemented: true },
  { code: 112, category: 'flow', de: 'Schleife (Loop)', en: 'Loop', implemented: true },
  { code: 113, category: 'flow', de: 'Schleife abbrechen', en: 'Break Loop', implemented: true },
  { code: 115, category: 'flow', de: 'Event beenden', en: 'Exit Event Processing', implemented: true },
  { code: 117, category: 'flow', de: 'Common Event aufrufen', en: 'Common Event', implemented: true },
  { code: 118, category: 'flow', de: 'Sprungmarke (Label)', en: 'Label', implemented: true },
  { code: 119, category: 'flow', de: 'Zu Marke springen', en: 'Jump to Label', implemented: true },

  // Progression
  { code: 121, category: 'progression', de: 'Schalter steuern', en: 'Control Switches', implemented: true },
  { code: 122, category: 'progression', de: 'Variablen steuern', en: 'Control Variables', implemented: true },
  { code: 123, category: 'progression', de: 'Self-Switch steuern', en: 'Control Self Switch', implemented: true },
  { code: 124, category: 'progression', de: 'Timer steuern', en: 'Control Timer', implemented: true },

  // Party & Inventory
  { code: 125, category: 'party', de: 'Gold ändern', en: 'Change Gold', implemented: true },
  { code: 126, category: 'party', de: 'Items ändern', en: 'Change Items', implemented: true },
  { code: 127, category: 'party', de: 'Waffen ändern', en: 'Change Weapons', implemented: true },
  { code: 128, category: 'party', de: 'Rüstungen ändern', en: 'Change Armors', implemented: true },
  { code: 129, category: 'party', de: 'Gruppenmitglied ändern', en: 'Change Party Member', implemented: true },

  // System Settings (unimplemented placeholders)
  { code: 132, category: 'system', de: 'Kampf-BGM ändern', en: 'Change Battle BGM', implemented: true },
  { code: 133, category: 'system', de: 'Sieg-ME ändern', en: 'Change Victory ME', implemented: true },
  { code: 134, category: 'system', de: 'Speicherzugriff ändern', en: 'Change Save Access', implemented: true },
  { code: 135, category: 'system', de: 'Menüzugriff ändern', en: 'Change Menu Access', implemented: true },
  { code: 136, category: 'system', de: 'Zufallskämpfe deaktivieren', en: 'Change Encounter Disable', implemented: true },
  { code: 137, category: 'system', de: 'Formation ändern', en: 'Change Formation Access', implemented: true },
  { code: 138, category: 'system', de: 'Fensterfarbe ändern', en: 'Change Window Color', implemented: true },
  { code: 139, category: 'system', de: 'Niederlage-ME ändern', en: 'Change Defeat ME', implemented: true },
  { code: 140, category: 'system', de: 'Fahrzeug-BGM ändern', en: 'Change Vehicle BGM', implemented: true },

  // Movement
  { code: 201, category: 'movement', de: 'Spieler teleportieren', en: 'Transfer Player', implemented: true },
  { code: 202, category: 'movement', de: 'Fahrzeug-Position setzen', en: 'Set Vehicle Location', implemented: true },
  { code: 203, category: 'movement', de: 'Event-Position setzen', en: 'Set Event Location', implemented: true },
  { code: 204, category: 'movement', de: 'Map scrollen', en: 'Scroll Map', implemented: true },
  { code: 205, category: 'movement', de: 'Bewegungsroute setzen', en: 'Set Movement Route', implemented: true },
  { code: 206, category: 'movement', de: 'Fahrzeug ein-/aussteigen', en: 'Get on/off Vehicle', implemented: true },

  // Character
  { code: 211, category: 'character', de: 'Transparenz ändern', en: 'Change Transparency', implemented: true },
  { code: 212, category: 'character', de: 'Animation anzeigen', en: 'Show Animation', implemented: true },
  { code: 213, category: 'character', de: 'Sprechblasen-Icon', en: 'Show Balloon Icon', implemented: true },
  { code: 214, category: 'character', de: 'Event vorübergehend löschen', en: 'Erase Event', implemented: true },
  { code: 216, category: 'character', de: 'Verfolger ändern', en: 'Change Player Followers', implemented: true },
  { code: 217, category: 'character', de: 'Verfolger sammeln', en: 'Gather Followers', implemented: true },

  // Screen & Timing
  { code: 221, category: 'screen', de: 'Bildschirm ausblenden', en: 'Fadeout Screen', implemented: true },
  { code: 222, category: 'screen', de: 'Bildschirm einblenden', en: 'Fadein Screen', implemented: true },
  { code: 223, category: 'screen', de: 'Bildschirm färben', en: 'Tint Screen', implemented: true },
  { code: 224, category: 'screen', de: 'Bildschirm blitzen', en: 'Flash Screen', implemented: true },
  { code: 225, category: 'screen', de: 'Bildschirm wackeln', en: 'Shake Screen', implemented: true },
  { code: 230, category: 'timing', de: 'Warten', en: 'Wait', implemented: true },

  // Pictures
  { code: 231, category: 'picture', de: 'Bild anzeigen', en: 'Show Picture', implemented: true },
  { code: 232, category: 'picture', de: 'Bild bewegen', en: 'Move Picture', implemented: true },
  { code: 233, category: 'picture', de: 'Bild drehen', en: 'Rotate Picture', implemented: true },
  { code: 234, category: 'picture', de: 'Bild färben', en: 'Tint Picture', implemented: true },
  { code: 235, category: 'picture', de: 'Bild löschen', en: 'Erase Picture', implemented: true },
  { code: 236, category: 'screen', de: 'Wetter-Effekt setzen', en: 'Set Weather Effect', implemented: true },

  // Audio & Video
  { code: 241, category: 'audio', de: 'BGM abspielen', en: 'Play BGM', implemented: true },
  { code: 242, category: 'audio', de: 'BGM ausblenden', en: 'Fadeout BGM', implemented: true },
  { code: 243, category: 'audio', de: 'BGM speichern', en: 'Save BGM', implemented: true },
  { code: 244, category: 'audio', de: 'BGM fortsetzen', en: 'Resume BGM', implemented: true },
  { code: 245, category: 'audio', de: 'BGS abspielen', en: 'Play BGS', implemented: true },
  { code: 246, category: 'audio', de: 'BGS ausblenden', en: 'Fadeout BGS', implemented: true },
  { code: 249, category: 'audio', de: 'ME abspielen', en: 'Play ME', implemented: true },
  { code: 250, category: 'audio', de: 'SE abspielen', en: 'Play SE', implemented: true },
  { code: 251, category: 'audio', de: 'SE stoppen', en: 'Stop SE', implemented: true },
  { code: 261, category: 'audio', de: 'Video abspielen', en: 'Play Movie', implemented: true },

  // Map
  { code: 281, category: 'map', de: 'Map-Name anzeigen ändern', en: 'Change Map Display Name', implemented: true },
  { code: 282, category: 'map', de: 'Tileset ändern', en: 'Change Tileset', implemented: true },
  { code: 283, category: 'map', de: 'Battleback ändern', en: 'Change Battle Back', implemented: true },
  { code: 284, category: 'map', de: 'Parallax ändern', en: 'Change Parallax', implemented: true },
  { code: 285, category: 'map', de: 'Positions-Info abrufen', en: 'Get Location Info', implemented: true },

  // Scene & Battle
  { code: 301, category: 'scene', de: 'Kampf starten', en: 'Battle Processing', implemented: true },
  { code: 302, category: 'scene', de: 'Shop öffnen', en: 'Shop Processing', implemented: true },
  { code: 303, category: 'scene', de: 'Namen eingeben', en: 'Name Input Processing', implemented: true },
  { code: 311, category: 'actor', de: 'HP ändern', en: 'Change HP', implemented: true },
  { code: 312, category: 'actor', de: 'MP ändern', en: 'Change MP', implemented: true },
  { code: 313, category: 'actor', de: 'Zustand ändern', en: 'Change State', implemented: true },
  { code: 314, category: 'actor', de: 'Vollständig heilen', en: 'Recover All', implemented: true },
  { code: 315, category: 'actor', de: 'EXP ändern', en: 'Change EXP', implemented: true },
  { code: 316, category: 'actor', de: 'Level ändern', en: 'Change Level', implemented: true },
  { code: 317, category: 'actor', de: 'Parameter ändern', en: 'Change Parameter', implemented: true },
  { code: 318, category: 'actor', de: 'Skill ändern', en: 'Change Skill', implemented: true },
  { code: 319, category: 'actor', de: 'Ausrüstung ändern', en: 'Change Equipment', implemented: true },
  { code: 320, category: 'actor', de: 'Name ändern', en: 'Change Name', implemented: true },
  { code: 321, category: 'actor', de: 'Klasse ändern', en: 'Change Class', implemented: true },
  { code: 322, category: 'actor', de: 'Akteur-Grafik ändern', en: 'Change Actor Images', implemented: true },
  { code: 323, category: 'actor', de: 'Fahrzeug-Grafik ändern', en: 'Change Vehicle Image', implemented: true },
  { code: 324, category: 'actor', de: 'Spitzname ändern', en: 'Change Nickname', implemented: true },
  { code: 325, category: 'actor', de: 'Profil ändern', en: 'Change Profile', implemented: true },
  { code: 326, category: 'actor', de: 'TP ändern', en: 'Change TP', implemented: true },
  { code: 331, category: 'battle', de: 'Gegner-HP ändern', en: 'Change Enemy HP', implemented: true },
  { code: 332, category: 'battle', de: 'Gegner-MP ändern', en: 'Change Enemy MP', implemented: true },
  { code: 333, category: 'battle', de: 'Gegner-Zustand ändern', en: 'Change Enemy State', implemented: true },
  { code: 334, category: 'battle', de: 'Gegner voll heilen', en: 'Enemy Recover All', implemented: true },
  { code: 335, category: 'battle', de: 'Gegner erscheinen', en: 'Enemy Appear', implemented: true },
  { code: 336, category: 'battle', de: 'Gegner verwandeln', en: 'Enemy Transform', implemented: true },
  { code: 337, category: 'battle', de: 'Kampf-Animation zeigen', en: 'Show Battle Animation', implemented: true },
  { code: 339, category: 'battle', de: 'Aktion erzwingen', en: 'Force Action', implemented: true },
  { code: 340, category: 'battle', de: 'Kampf abbrechen', en: 'Abort Battle', implemented: true },
  { code: 342, category: 'battle', de: 'Gegner-TP ändern', en: 'Change Enemy TP', implemented: true },
  { code: 351, category: 'scene', de: 'Menü öffnen', en: 'Open Menu Screen', implemented: true },
  { code: 352, category: 'scene', de: 'Speicherbildschirm öffnen', en: 'Open Save Screen', implemented: true },
  { code: 353, category: 'scene', de: 'Game Over', en: 'Game Over', implemented: true },
  { code: 354, category: 'scene', de: 'Zum Titelbildschirm', en: 'Return to Title Screen', implemented: true },

  // Advanced
  { code: 355, category: 'advanced', de: 'Script', en: 'Script', implemented: true },
  { code: 356, category: 'advanced', de: 'Plugin-Befehl', en: 'Plugin Command', implemented: true },
];

export const COMMAND_BY_CODE = new Map<number, CommandDefinition>(
  COMMAND_CATALOG.map((c) => [c.code, c]),
);

export function getCommandDef(code: number): CommandDefinition {
  return (
    COMMAND_BY_CODE.get(code) ?? {
      code,
      category: 'advanced',
      de: `Befehl ${code}`,
      en: `Command ${code}`,
      implemented: true,
    }
  );
}
