import type { MVMapEvent } from '../events/types';

export type MapEditorMode = 'map' | 'event' | 'region';

export interface MapContextMenuContext {
  projectId: string;
  mapId: number;
  x: number;
  y: number;
  mode: MapEditorMode;
  event: MVMapEvent | null;
  canEdit: boolean;
}

export interface MapContextMenuItem {
  id: string;
  label: string;
  disabled?: boolean;
  danger?: boolean;
  onClick: () => void;
}

export type MapContextMenuProvider = (ctx: MapContextMenuContext) => MapContextMenuItem[];

class MapContextMenuRegistry {
  private providers = new Map<string, MapContextMenuProvider>();

  register(id: string, provider: MapContextMenuProvider): void {
    this.providers.set(id, provider);
  }

  unregister(id: string): void {
    this.providers.delete(id);
  }

  collect(ctx: MapContextMenuContext): MapContextMenuItem[] {
    const items: MapContextMenuItem[] = [];
    for (const provider of this.providers.values()) {
      try {
        items.push(...provider(ctx));
      } catch (err) {
        console.error('[mvweb] context menu plugin error:', err);
      }
    }
    return items;
  }
}

export const mapContextMenuRegistry = new MapContextMenuRegistry();

// Expose stable hook namespace for future Editor Plugins.
declare global {
  interface Window {
    __mvwebEditorHooks?: {
      mapContextMenu: MapContextMenuRegistry;
    };
  }
}

if (typeof window !== 'undefined') {
  window.__mvwebEditorHooks = {
    mapContextMenu: mapContextMenuRegistry,
  };
}
