import type { ChoiceBranch, EventBlock, MVEventCommand, MVMoveCommand, MVMoveRoute, ShopGood } from './types';

let uidSeq = 1;
export function nextBlockUid(): string {
  return `blk_${uidSeq++}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Converts RPG Maker MV's flat indent-based event command array into a lossless nested block AST.
 */
export function unflattenCommands(list: MVEventCommand[]): EventBlock[] {
  const { blocks } = parseSection(list, 0, 0);
  return blocks;
}

function parseSection(
  list: MVEventCommand[],
  startIdx: number,
  expectedIndent: number,
): { blocks: EventBlock[]; nextIdx: number } {
  const blocks: EventBlock[] = [];
  let i = startIdx;

  while (i < list.length) {
    const cmd = list[i];
    if (!cmd) {
      i++;
      continue;
    }
    if (cmd.indent < expectedIndent) {
      break;
    }
    if (cmd.code === 0 && cmd.indent === expectedIndent) {
      i++;
      break;
    }
    // Continuation/closing codes belonging to an outer container
    if (
      cmd.indent === expectedIndent &&
      (cmd.code === 411 ||
        cmd.code === 412 ||
        cmd.code === 402 ||
        cmd.code === 403 ||
        cmd.code === 404 ||
        cmd.code === 413 ||
        cmd.code === 601 ||
        cmd.code === 602 ||
        cmd.code === 603 ||
        cmd.code === 604)
    ) {
      break;
    }

    const baseIndent = cmd.indent;

    // 101 Show Text + 401 continuation lines
    if (cmd.code === 101) {
      const lines: string[] = [];
      i++;
      while (i < list.length && list[i].code === 401 && list[i].indent === baseIndent) {
        lines.push(String(list[i].parameters?.[0] ?? ''));
        i++;
      }
      blocks.push({
        uid: nextBlockUid(),
        code: 101,
        parameters: cloneJson(cmd.parameters),
        lines,
      });
      continue;
    }

    // 105 Show Scrolling Text + 405 continuation lines
    if (cmd.code === 105) {
      const lines: string[] = [];
      i++;
      while (i < list.length && list[i].code === 405 && list[i].indent === baseIndent) {
        lines.push(String(list[i].parameters?.[0] ?? ''));
        i++;
      }
      blocks.push({
        uid: nextBlockUid(),
        code: 105,
        parameters: cloneJson(cmd.parameters),
        lines,
      });
      continue;
    }

    // 108 Comment + 408 continuation lines (keep consecutive 108 chunks separate!)
    if (cmd.code === 108) {
      const lines: string[] = [String(cmd.parameters?.[0] ?? '')];
      i++;
      while (i < list.length && list[i].code === 408 && list[i].indent === baseIndent) {
        lines.push(String(list[i].parameters?.[0] ?? ''));
        i++;
      }
      blocks.push({
        uid: nextBlockUid(),
        code: 108,
        parameters: cloneJson(cmd.parameters),
        lines,
      });
      continue;
    }

    // 355 Script + 655 continuation lines
    if (cmd.code === 355) {
      const lines: string[] = [String(cmd.parameters?.[0] ?? '')];
      i++;
      while (i < list.length && list[i].code === 655 && list[i].indent === baseIndent) {
        lines.push(String(list[i].parameters?.[0] ?? ''));
        i++;
      }
      blocks.push({
        uid: nextBlockUid(),
        code: 355,
        parameters: cloneJson(cmd.parameters),
        lines,
      });
      continue;
    }

    // 205 Set Movement Route + 505 companion commands
    if (cmd.code === 205) {
      const params = cloneJson(cmd.parameters) as unknown[];
      i++;
      while (i < list.length && list[i].code === 505 && list[i].indent === baseIndent) {
        i++;
      }
      blocks.push({
        uid: nextBlockUid(),
        code: 205,
        parameters: params,
      });
      continue;
    }

    // 111 Conditional Branch (411 Else, 412 End)
    if (cmd.code === 111) {
      i++;
      const thenRes = parseSection(list, i, baseIndent + 1);
      i = thenRes.nextIdx;

      let hasElse = false;
      let elseBlocks: EventBlock[] = [];
      if (i < list.length && list[i].code === 411 && list[i].indent === baseIndent) {
        hasElse = true;
        i++;
        const elseRes = parseSection(list, i, baseIndent + 1);
        elseBlocks = elseRes.blocks;
        i = elseRes.nextIdx;
      }
      if (i < list.length && list[i].code === 412 && list[i].indent === baseIndent) {
        i++;
      }
      blocks.push({
        uid: nextBlockUid(),
        code: 111,
        parameters: cloneJson(cmd.parameters),
        thenBlocks: thenRes.blocks,
        hasElse,
        elseBlocks,
      });
      continue;
    }

    // 102 Show Choices (402 When, 403 Cancel, 404 End)
    if (cmd.code === 102) {
      const params = cloneJson(cmd.parameters) as unknown[];
      const labels = Array.isArray(params[0]) ? params[0].map(String) : [];
      const choiceBranches: ChoiceBranch[] = [];
      let hasCancelBranch = false;
      let cancelBlocks: EventBlock[] = [];
      i++;

      while (i < list.length) {
        const sub = list[i];
        if (sub.indent === baseIndent && sub.code === 402) {
          const idx = Number(sub.parameters?.[0] ?? choiceBranches.length);
          const lbl = String(sub.parameters?.[1] ?? labels[idx] ?? '');
          i++;
          const bodyRes = parseSection(list, i, baseIndent + 1);
          i = bodyRes.nextIdx;
          choiceBranches.push({ index: idx, label: lbl, blocks: bodyRes.blocks });
          continue;
        }
        if (sub.indent === baseIndent && sub.code === 403) {
          hasCancelBranch = true;
          i++;
          const cancelRes = parseSection(list, i, baseIndent + 1);
          cancelBlocks = cancelRes.blocks;
          i = cancelRes.nextIdx;
          continue;
        }
        if (sub.indent === baseIndent && sub.code === 404) {
          i++;
          break;
        }
        break;
      }

      blocks.push({
        uid: nextBlockUid(),
        code: 102,
        parameters: params,
        choiceBranches,
        hasCancelBranch,
        cancelBlocks,
      });
      continue;
    }

    // 112 Loop (413 Repeat Above)
    if (cmd.code === 112) {
      i++;
      const bodyRes = parseSection(list, i, baseIndent + 1);
      i = bodyRes.nextIdx;
      if (i < list.length && list[i].code === 413 && list[i].indent === baseIndent) {
        i++;
      }
      blocks.push({
        uid: nextBlockUid(),
        code: 112,
        parameters: cloneJson(cmd.parameters),
        bodyBlocks: bodyRes.blocks,
      });
      continue;
    }

    // 301 Battle Processing (optional 601 Win / 602 Escape / 603 Lose / 604 End)
    if (cmd.code === 301) {
      const params = cloneJson(cmd.parameters) as unknown[];
      i++;
      let hasBattleBranches = false;
      let winBlocks: EventBlock[] = [];
      let escapeBlocks: EventBlock[] = [];
      let loseBlocks: EventBlock[] = [];

      if (
        i < list.length &&
        list[i].indent === baseIndent &&
        (list[i].code === 601 || list[i].code === 602 || list[i].code === 603)
      ) {
        hasBattleBranches = true;
        while (i < list.length) {
          const sub = list[i];
          if (sub.indent === baseIndent && sub.code === 601) {
            i++;
            const res = parseSection(list, i, baseIndent + 1);
            winBlocks = res.blocks;
            i = res.nextIdx;
            continue;
          }
          if (sub.indent === baseIndent && sub.code === 602) {
            i++;
            const res = parseSection(list, i, baseIndent + 1);
            escapeBlocks = res.blocks;
            i = res.nextIdx;
            continue;
          }
          if (sub.indent === baseIndent && sub.code === 603) {
            i++;
            const res = parseSection(list, i, baseIndent + 1);
            loseBlocks = res.blocks;
            i = res.nextIdx;
            continue;
          }
          if (sub.indent === baseIndent && sub.code === 604) {
            i++;
            break;
          }
          break;
        }
      }

      blocks.push({
        uid: nextBlockUid(),
        code: 301,
        parameters: params,
        hasBattleBranches,
        winBlocks,
        escapeBlocks,
        loseBlocks,
      });
      continue;
    }

    // 302 Shop Processing (+ 605 additional goods)
    if (cmd.code === 302) {
      const params = cloneJson(cmd.parameters) as unknown[];
      const shopGoods: ShopGood[] = [
        {
          type: Number(params[0] ?? 0),
          id: Number(params[1] ?? 1),
          priceType: Number(params[2] ?? 0),
          price: Number(params[3] ?? 0),
        },
      ];
      i++;
      while (i < list.length && list[i].code === 605 && list[i].indent === baseIndent) {
        const gp = list[i].parameters ?? [];
        shopGoods.push({
          type: Number(gp[0] ?? 0),
          id: Number(gp[1] ?? 1),
          priceType: Number(gp[2] ?? 0),
          price: Number(gp[3] ?? 0),
        });
        i++;
      }
      blocks.push({
        uid: nextBlockUid(),
        code: 302,
        parameters: params,
        shopGoods,
      });
      continue;
    }

    // Default single-line command (including unimplemented MV codes preserved losslessly)
    blocks.push({
      uid: nextBlockUid(),
      code: cmd.code,
      parameters: cloneJson(cmd.parameters),
    });
    i++;
  }

  return { blocks, nextIdx: i };
}

/**
 * Flattens a nested block AST back into RPG Maker MV's exact indent-based flat command array,
 * always terminating the list with { code: 0, indent, parameters: [] }.
 */
export function flattenBlocks(blocks: EventBlock[], indent = 0): MVEventCommand[] {
  const out: MVEventCommand[] = [];

  for (const blk of blocks) {
    if (blk.code === 101) {
      out.push({ code: 101, indent, parameters: cloneJson(blk.parameters) });
      for (const line of blk.lines ?? []) {
        out.push({ code: 401, indent, parameters: [line] });
      }
      continue;
    }

    if (blk.code === 105) {
      out.push({ code: 105, indent, parameters: cloneJson(blk.parameters) });
      for (const line of blk.lines ?? []) {
        out.push({ code: 405, indent, parameters: [line] });
      }
      continue;
    }

    if (blk.code === 108) {
      const lines = blk.lines && blk.lines.length > 0 ? blk.lines : [String(blk.parameters?.[0] ?? '')];
      out.push({ code: 108, indent, parameters: [lines[0]] });
      for (let k = 1; k < lines.length; k++) {
        out.push({ code: 408, indent, parameters: [lines[k]] });
      }
      continue;
    }

    if (blk.code === 355) {
      const lines = blk.lines && blk.lines.length > 0 ? blk.lines : [String(blk.parameters?.[0] ?? '')];
      out.push({ code: 355, indent, parameters: [lines[0]] });
      for (let k = 1; k < lines.length; k++) {
        out.push({ code: 655, indent, parameters: [lines[k]] });
      }
      continue;
    }

    if (blk.code === 205) {
      const params = cloneJson(blk.parameters) as unknown[];
      out.push({ code: 205, indent, parameters: params });
      const route = params[1] as MVMoveRoute | undefined;
      if (route && Array.isArray(route.list)) {
        for (const mc of route.list as MVMoveCommand[]) {
          if (mc && mc.code !== 0) {
            out.push({ code: 505, indent, parameters: [cloneJson(mc)] });
          }
        }
      }
      continue;
    }

    if (blk.code === 111) {
      out.push({ code: 111, indent, parameters: cloneJson(blk.parameters) });
      out.push(...flattenBlocks(blk.thenBlocks ?? [], indent + 1));
      if (blk.hasElse) {
        out.push({ code: 411, indent, parameters: [] });
        out.push(...flattenBlocks(blk.elseBlocks ?? [], indent + 1));
      }
      out.push({ code: 412, indent, parameters: [] });
      continue;
    }

    if (blk.code === 102) {
      out.push({ code: 102, indent, parameters: cloneJson(blk.parameters) });
      const branches = blk.choiceBranches ?? [];
      for (const br of branches) {
        out.push({ code: 402, indent, parameters: [br.index, br.label] });
        out.push(...flattenBlocks(br.blocks ?? [], indent + 1));
      }
      if (blk.hasCancelBranch) {
        out.push({ code: 403, indent, parameters: [6, null] });
        out.push(...flattenBlocks(blk.cancelBlocks ?? [], indent + 1));
      }
      out.push({ code: 404, indent, parameters: [] });
      continue;
    }

    if (blk.code === 112) {
      out.push({ code: 112, indent, parameters: cloneJson(blk.parameters) });
      out.push(...flattenBlocks(blk.bodyBlocks ?? [], indent + 1));
      out.push({ code: 413, indent, parameters: [] });
      continue;
    }

    if (blk.code === 301) {
      const params = cloneJson(blk.parameters) as unknown[];
      out.push({ code: 301, indent, parameters: params });
      if (blk.hasBattleBranches) {
        out.push({ code: 601, indent, parameters: [] });
        out.push(...flattenBlocks(blk.winBlocks ?? [], indent + 1));
        if (Boolean(params[2])) {
          out.push({ code: 602, indent, parameters: [] });
          out.push(...flattenBlocks(blk.escapeBlocks ?? [], indent + 1));
        }
        if (Boolean(params[3])) {
          out.push({ code: 603, indent, parameters: [] });
          out.push(...flattenBlocks(blk.loseBlocks ?? [], indent + 1));
        }
        out.push({ code: 604, indent, parameters: [] });
      }
      continue;
    }

    if (blk.code === 302) {
      const params = cloneJson(blk.parameters) as unknown[];
      const purchaseOnly = Boolean(params[4]);
      const goods =
        blk.shopGoods && blk.shopGoods.length > 0
          ? blk.shopGoods
          : [
              {
                type: Number(params[0] ?? 0),
                id: Number(params[1] ?? 1),
                priceType: Number(params[2] ?? 0),
                price: Number(params[3] ?? 0),
              },
            ];
      const first = goods[0];
      out.push({
        code: 302,
        indent,
        parameters: [first.type, first.id, first.priceType, first.price, purchaseOnly],
      });
      for (let g = 1; g < goods.length; g++) {
        const item = goods[g];
        out.push({
          code: 605,
          indent,
          parameters: [item.type, item.id, item.priceType, item.price],
        });
      }
      continue;
    }

    out.push({ code: blk.code, indent, parameters: cloneJson(blk.parameters) });
  }

  out.push({ code: 0, indent, parameters: [] });
  return out;
}

export function cloneBlockWithNewUids(blk: EventBlock): EventBlock {
  return {
    ...cloneJson(blk),
    uid: nextBlockUid(),
    thenBlocks: blk.thenBlocks?.map(cloneBlockWithNewUids),
    elseBlocks: blk.elseBlocks?.map(cloneBlockWithNewUids),
    bodyBlocks: blk.bodyBlocks?.map(cloneBlockWithNewUids),
    choiceBranches: blk.choiceBranches?.map((br) => ({
      ...br,
      blocks: br.blocks.map(cloneBlockWithNewUids),
    })),
    cancelBlocks: blk.cancelBlocks?.map(cloneBlockWithNewUids),
    winBlocks: blk.winBlocks?.map(cloneBlockWithNewUids),
    escapeBlocks: blk.escapeBlocks?.map(cloneBlockWithNewUids),
    loseBlocks: blk.loseBlocks?.map(cloneBlockWithNewUids),
  };
}

function cloneJson<T>(v: T): T {
  return v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T);
}
