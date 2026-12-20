import type { EventBlock, EventReferenceData, MVMoveRoute } from './types';
import type { MVAudioFile } from '../database/types';

const DIRS: Record<number, { de: string; en: string }> = {
  0: { de: 'Beibehalten', en: 'Retain' },
  2: { de: 'Unten', en: 'Down' },
  4: { de: 'Links', en: 'Left' },
  6: { de: 'Rechts', en: 'Right' },
  8: { de: 'Oben', en: 'Up' },
};

const VAR_OPS = ['=', '+=', '-=', '*=', '/=', '%='];
const CMP_OPS = ['==', '>=', '<=', '>', '<', '!='];

export function switchLabel(refs: EventReferenceData, id: number): string {
  const name = refs.system?.switches?.[id];
  return `#${String(id).padStart(4, '0')}${name ? ` ${name}` : ''}`;
}

export function varLabel(refs: EventReferenceData, id: number): string {
  const name = refs.system?.variables?.[id];
  return `#${String(id).padStart(4, '0')}${name ? ` ${name}` : ''}`;
}

export function mapLabel(refs: EventReferenceData, id: number): string {
  const m = refs.mapInfos?.[id];
  return `#${String(id).padStart(3, '0')}${m?.name ? ` ${m.name}` : ''}`;
}

export function charTargetLabel(refs: EventReferenceData, id: number, locale: 'de' | 'en'): string {
  if (id === -1) return locale === 'de' ? 'Spieler' : 'Player';
  if (id === 0) return locale === 'de' ? 'Dieses Event' : 'This Event';
  const ev = refs.mapEvents?.find((e) => e.id === id);
  return ev ? `#${ev.id} ${ev.name}` : `Event #${id}`;
}

export function formatBlockSummary(
  block: EventBlock,
  refs: EventReferenceData,
  locale: 'de' | 'en',
): string {
  const p = block.parameters ?? [];
  switch (block.code) {
    case 101: {
      const preview = (block.lines ?? []).join(' ').trim();
      return preview ? `"${preview.slice(0, 72)}${preview.length > 72 ? '…' : ''}"` : (locale === 'de' ? '(leer)' : '(empty)');
    }
    case 102: {
      const choices = Array.isArray(p[0]) ? p[0].map(String) : [];
      return choices.map((c) => `[${c}]`).join(' ');
    }
    case 103:
      return `${varLabel(refs, Number(p[0] ?? 1))} (${p[1] ?? 1} digits)`;
    case 104:
      return `${varLabel(refs, Number(p[0] ?? 1))} (type ${p[1] ?? 2})`;
    case 105: {
      const preview = (block.lines ?? []).join(' ').trim();
      return preview ? `speed ${p[0] ?? 2}: "${preview.slice(0, 60)}${preview.length > 60 ? '…' : ''}"` : `speed ${p[0] ?? 2}`;
    }
    case 108: {
      const preview = (block.lines ?? []).join(' / ').trim();
      return preview || '(comment)';
    }
    case 111: {
      const type = Number(p[0] ?? 0);
      if (type === 0) return `Switch ${switchLabel(refs, Number(p[1]))} == ${p[2] === 0 ? 'ON' : 'OFF'}`;
      if (type === 1) {
        const rhs = p[2] === 0 ? String(p[3]) : varLabel(refs, Number(p[3]));
        const op = CMP_OPS[Number(p[4] ?? 0)] ?? '==';
        return `Var ${varLabel(refs, Number(p[1]))} ${op} ${rhs}`;
      }
      if (type === 2) return `Self Switch ${String(p[1])} == ${p[2] === 0 ? 'ON' : 'OFF'}`;
      if (type === 4) {
        const actor = refs.actors?.[Number(p[1])];
        return `Actor ${actor?.name ?? `#${p[1]}`}`;
      }
      if (type === 7) return `Gold ${p[2] === 0 ? '>=' : p[2] === 1 ? '<=' : '<'} ${p[1]}`;
      if (type === 8) {
        const it = refs.items?.[Number(p[1])];
        return `Has Item ${it?.name ?? `#${p[1]}`}`;
      }
      if (type === 9) {
        const w = refs.weapons?.[Number(p[1])];
        return `Has Weapon ${w?.name ?? `#${p[1]}`}`;
      }
      if (type === 10) {
        const a = refs.armors?.[Number(p[1])];
        return `Has Armor ${a?.name ?? `#${p[1]}`}`;
      }
      if (type === 11) return `Button "${String(p[1])}"`;
      if (type === 12) return `Script: ${String(p[1])}`;
      return `Condition type ${type}`;
    }
    case 117: {
      const ce = refs.commonEvents?.[Number(p[0])];
      return ce ? `#${ce.id} ${ce.name || '—'}` : `#${p[0]}`;
    }
    case 118:
    case 119:
      return String(p[0] ?? '');
    case 121: {
      const a = Number(p[0] ?? 1);
      const b = Number(p[1] ?? a);
      const state = p[2] === 0 ? 'ON' : 'OFF';
      return a === b ? `${switchLabel(refs, a)} = ${state}` : `${switchLabel(refs, a)} … #${b} = ${state}`;
    }
    case 122: {
      const a = Number(p[0] ?? 1);
      const b = Number(p[1] ?? a);
      const op = VAR_OPS[Number(p[2] ?? 0)] ?? '=';
      const operandType = Number(p[3] ?? 0);
      let rhs = String(p[4] ?? 0);
      if (operandType === 1) rhs = varLabel(refs, Number(p[4]));
      else if (operandType === 2) rhs = `rand(${p[4]}..${p[5]})`;
      else if (operandType === 4) rhs = String(p[4]);
      const target = a === b ? varLabel(refs, a) : `${varLabel(refs, a)} … #${b}`;
      return `${target} ${op} ${rhs}`;
    }
    case 123:
      return `${String(p[0] ?? 'A')} = ${p[1] === 0 ? 'ON' : 'OFF'}`;
    case 124:
      return p[0] === 0 ? `Start (${p[1] ?? 0}s)` : 'Stop';
    case 125:
      return `${p[0] === 0 ? '+' : '-'}${p[1] === 0 ? p[2] : varLabel(refs, Number(p[2]))} G`;
    case 126: {
      const item = refs.items?.[Number(p[0])];
      return `${p[1] === 0 ? '+' : '-'}${p[3]} × ${item?.name ?? `Item #${p[0]}`}`;
    }
    case 127: {
      const w = refs.weapons?.[Number(p[0])];
      return `${p[1] === 0 ? '+' : '-'}${p[3]} × ${w?.name ?? `Weapon #${p[0]}`}`;
    }
    case 128: {
      const a = refs.armors?.[Number(p[0])];
      return `${p[1] === 0 ? '+' : '-'}${p[3]} × ${a?.name ?? `Armor #${p[0]}`}`;
    }
    case 129: {
      const actor = refs.actors?.[Number(p[0])];
      return `${p[1] === 0 ? '+' : '-'} ${actor?.name ?? `Actor #${p[0]}`}`;
    }
    case 132:
    case 133:
    case 139: {
      const audio = p[0] as MVAudioFile | undefined;
      return audio?.name ? `${audio.name} (${audio.volume}%, ${audio.pitch}%)` : '(none)';
    }
    case 134:
    case 135:
    case 136:
    case 137:
      return p[0] === 0 ? 'Disable' : 'Enable';
    case 138:
      return `RGB [${Array.isArray(p[0]) ? p[0].slice(0, 3).join(',') : '0,0,0'}]`;
    case 140: {
      const veh = ['Boat', 'Ship', 'Airship'][Number(p[0] ?? 0)] ?? `#${p[0]}`;
      const audio = p[1] as MVAudioFile | undefined;
      return `${veh}: ${audio?.name || '(none)'}`;
    }
    case 201: {
      if (Number(p[0]) === 1) return `Vars (${p[1]}, ${p[2]}, ${p[3]})`;
      const dir = DIRS[Number(p[4] ?? 0)]?.[locale] ?? '';
      return `→ ${mapLabel(refs, Number(p[1]))} (${p[2]}, ${p[3]})${dir ? ` · ${dir}` : ''}`;
    }
    case 202: {
      const veh = ['Boat', 'Ship', 'Airship'][Number(p[0] ?? 0)] ?? `#${p[0]}`;
      return p[1] === 1 ? `${veh} → Vars (${p[2]}, ${p[3]}, ${p[4]})` : `${veh} → ${mapLabel(refs, Number(p[2]))} (${p[3]}, ${p[4]})`;
    }
    case 203: {
      const target = charTargetLabel(refs, Number(p[0] ?? 0), locale);
      if (p[1] === 1) return `${target} → Vars (${p[2]}, ${p[3]})`;
      if (p[1] === 2) return `${target} ⇄ ${charTargetLabel(refs, Number(p[2] ?? 0), locale)}`;
      return `${target} → (${p[2]}, ${p[3]})`;
    }
    case 204:
      return `${DIRS[Number(p[0] ?? 2)]?.[locale] ?? ''} · dist ${p[1]} · speed ${p[2]}`;
    case 205: {
      const route = p[1] as MVMoveRoute | undefined;
      const steps = route?.list ? Math.max(0, route.list.filter((c) => c.code !== 0).length) : 0;
      return `${charTargetLabel(refs, Number(p[0] ?? 0), locale)} (${steps} steps)`;
    }
    case 211:
      return p[0] === 0 ? 'ON (Transparent)' : 'OFF (Normal)';
    case 212:
      return `${charTargetLabel(refs, Number(p[0] ?? 0), locale)} · Anim #${p[1]}${p[2] ? ' (wait)' : ''}`;
    case 213:
      return `${charTargetLabel(refs, Number(p[0] ?? 0), locale)} · Balloon #${p[1]}${p[2] ? ' (wait)' : ''}`;
    case 216:
      return p[0] === 0 ? 'Show' : 'Hide';
    case 223: {
      const tone = Array.isArray(p[0]) ? p[0].join(',') : '0,0,0,0';
      return `Tone [${tone}] · ${p[1]}f`;
    }
    case 224: {
      const col = Array.isArray(p[0]) ? p[0].join(',') : '255,255,255,170';
      return `Flash [${col}] · ${p[1]}f`;
    }
    case 225:
      return `Power ${p[0]} · Speed ${p[1]} · ${p[2]}f`;
    case 230: {
      const frames = Number(p[0] ?? 0);
      return `${frames} frames (${(frames / 60).toFixed(2)}s)`;
    }
    case 231:
      return `#${p[0]} "${String(p[1] ?? '')}" (${p[4]}, ${p[5]})`;
    case 232:
      return `#${p[0]} → (${p[4]}, ${p[5]}) · ${p[10]}f`;
    case 233:
      return `#${p[0]} speed ${p[1]}`;
    case 234: {
      const tone = Array.isArray(p[1]) ? p[1].join(',') : '0,0,0,0';
      return `#${p[0]} [${tone}] · ${p[2]}f`;
    }
    case 235:
      return `#${p[0]}`;
    case 236:
      return `${String(p[0] ?? 'none')} · Power ${p[1]} · ${p[2]}f`;
    case 241:
    case 245:
    case 249:
    case 250: {
      const audio = p[0] as MVAudioFile | undefined;
      return audio?.name ? `${audio.name} (${audio.volume}%, ${audio.pitch}%)` : '(none)';
    }
    case 242:
    case 246:
      return `${p[0]}s`;
    case 261:
      return String(p[0] ?? '');
    case 281:
      return p[0] === 0 ? 'ON' : 'OFF';
    case 282: {
      const ts = refs.tilesets?.[Number(p[0])];
      return ts ? `#${ts.id} ${ts.name}` : `Tileset #${p[0]}`;
    }
    case 283:
      return `${String(p[0] ?? '') || '(none)'} / ${String(p[1] ?? '') || '(none)'}`;
    case 284:
      return `${String(p[0] ?? '') || '(none)'}${p[1] ? ' · LoopX' : ''}${p[2] ? ' · LoopY' : ''}`;
    case 285: {
      const types = ['Terrain Tag', 'Event ID', 'Tile L1', 'Tile L2', 'Tile L3', 'Tile L4', 'Region ID'];
      return `${varLabel(refs, Number(p[0] ?? 1))} ← ${types[Number(p[1] ?? 0)] ?? `#${p[1]}`} (${p[3]}, ${p[4]})`;
    }
    case 301: {
      if (Number(p[0]) === 2) return 'Random Encounter';
      if (Number(p[0]) === 1) return `Troop Var ${varLabel(refs, Number(p[1]))}`;
      const tr = refs.troops?.[Number(p[1])];
      return tr ? `#${tr.id} ${tr.name}` : `Troop #${p[1]}`;
    }
    case 302: {
      const cnt = block.shopGoods?.length ?? 1;
      return `${cnt} item(s)${p[4] ? ' · Purchase Only' : ''}`;
    }
    case 303: {
      const actor = refs.actors?.[Number(p[0])];
      return `${actor?.name ?? `Actor #${p[0]}`} (max ${p[1]})`;
    }
    case 311:
    case 312:
    case 326: {
      const target = p[0] === 1 ? varLabel(refs, Number(p[1])) : Number(p[1]) === 0 ? 'Entire Party' : refs.actors?.[Number(p[1])]?.name ?? `Actor #${p[1]}`;
      const sign = p[2] === 0 ? '+' : '-';
      const val = p[3] === 1 ? varLabel(refs, Number(p[4])) : String(p[4]);
      const stat = block.code === 311 ? 'HP' : block.code === 312 ? 'MP' : 'TP';
      return `${target} ${sign}${val} ${stat}`;
    }
    case 313: {
      const target = p[0] === 1 ? varLabel(refs, Number(p[1])) : Number(p[1]) === 0 ? 'Entire Party' : refs.actors?.[Number(p[1])]?.name ?? `Actor #${p[1]}`;
      const st = refs.states?.[Number(p[3])]?.name ?? `State #${p[3]}`;
      return `${target} ${p[2] === 0 ? '+' : '-'} ${st}`;
    }
    case 314: {
      const target = p[0] === 1 ? varLabel(refs, Number(p[1])) : Number(p[1]) === 0 ? 'Entire Party' : refs.actors?.[Number(p[1])]?.name ?? `Actor #${p[1]}`;
      return `${target}`;
    }
    case 315:
    case 316: {
      const target = p[0] === 1 ? varLabel(refs, Number(p[1])) : Number(p[1]) === 0 ? 'Entire Party' : refs.actors?.[Number(p[1])]?.name ?? `Actor #${p[1]}`;
      const sign = p[2] === 0 ? '+' : '-';
      const val = p[3] === 1 ? varLabel(refs, Number(p[4])) : String(p[4]);
      return `${target} ${sign}${val} ${block.code === 315 ? 'EXP' : 'Lv'}`;
    }
    case 317: {
      const params = ['MHP', 'MMP', 'ATK', 'DEF', 'MAT', 'MDF', 'AGI', 'LUK'];
      const target = p[0] === 1 ? varLabel(refs, Number(p[1])) : Number(p[1]) === 0 ? 'Entire Party' : refs.actors?.[Number(p[1])]?.name ?? `Actor #${p[1]}`;
      return `${target} ${params[Number(p[2] ?? 0)] ?? 'P'} ${p[3] === 0 ? '+' : '-'}${p[4] === 1 ? varLabel(refs, Number(p[5])) : p[5]}`;
    }
    case 318: {
      const target = p[0] === 1 ? varLabel(refs, Number(p[1])) : Number(p[1]) === 0 ? 'Entire Party' : refs.actors?.[Number(p[1])]?.name ?? `Actor #${p[1]}`;
      const sk = refs.skills?.[Number(p[3])]?.name ?? `Skill #${p[3]}`;
      return `${target} ${p[2] === 0 ? '+' : '-'} ${sk}`;
    }
    case 319: {
      const actor = refs.actors?.[Number(p[0])]?.name ?? `Actor #${p[0]}`;
      return `${actor} slot #${p[1]} → #${p[2]}`;
    }
    case 320:
    case 324:
    case 325: {
      const actor = refs.actors?.[Number(p[0])]?.name ?? `Actor #${p[0]}`;
      return `${actor} = "${String(p[1] ?? '').slice(0, 40)}"`;
    }
    case 321: {
      const actor = refs.actors?.[Number(p[0])]?.name ?? `Actor #${p[0]}`;
      const cls = refs.classes?.[Number(p[1])]?.name ?? `Class #${p[1]}`;
      return `${actor} → ${cls}`;
    }
    case 322: {
      const actor = refs.actors?.[Number(p[0])]?.name ?? `Actor #${p[0]}`;
      return `${actor} (${String(p[1] ?? '') || '—'} / ${String(p[3] ?? '') || '—'})`;
    }
    case 323: {
      const veh = ['Boat', 'Ship', 'Airship'][Number(p[0] ?? 0)] ?? `#${p[0]}`;
      return `${veh}: ${String(p[1] ?? '') || '—'}`;
    }
    case 331:
    case 332:
    case 342: {
      const target = Number(p[0]) < 0 ? 'Entire Troop' : `Enemy #${Number(p[0]) + 1}`;
      const stat = block.code === 331 ? 'HP' : block.code === 332 ? 'MP' : 'TP';
      return `${target} ${p[1] === 0 ? '+' : '-'}${p[2] === 1 ? varLabel(refs, Number(p[3])) : p[3]} ${stat}`;
    }
    case 333: {
      const target = Number(p[0]) < 0 ? 'Entire Troop' : `Enemy #${Number(p[0]) + 1}`;
      const st = refs.states?.[Number(p[2])]?.name ?? `State #${p[2]}`;
      return `${target} ${p[1] === 0 ? '+' : '-'} ${st}`;
    }
    case 334:
      return Number(p[0]) < 0 ? 'Entire Troop' : `Enemy #${Number(p[0]) + 1}`;
    case 335:
      return `Enemy #${Number(p[0] ?? 0) + 1}`;
    case 336: {
      const en = refs.enemies?.[Number(p[1])]?.name ?? `Enemy #${p[1]}`;
      return `Enemy #${Number(p[0] ?? 0) + 1} → ${en}`;
    }
    case 337: {
      const an = refs.animations?.[Number(p[1])]?.name ?? `Anim #${p[1]}`;
      return `${p[2] ? 'All Enemies' : `Enemy #${Number(p[0] ?? 0) + 1}`} · ${an}`;
    }
    case 339: {
      const subj = p[0] === 0 ? `Enemy #${Number(p[1] ?? 0) + 1}` : refs.actors?.[Number(p[1])]?.name ?? `Actor #${p[1]}`;
      const sk = refs.skills?.[Number(p[2])]?.name ?? `Skill #${p[2]}`;
      return `${subj} → ${sk}`;
    }
    case 355: {
      const first = (block.lines ?? [])[0] ?? String(p[0] ?? '');
      const extra = (block.lines?.length ?? 1) - 1;
      return `${first}${extra > 0 ? ` (+${extra} L)` : ''}`;
    }
    case 356:
      return String(p[0] ?? '');
    default:
      return p.length > 0 ? JSON.stringify(p) : '';
  }
}
