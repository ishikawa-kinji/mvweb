import { useEffect, useRef } from 'react';
import * as Y from 'yjs';
import { useCollab } from './CollabContext';

interface UseYjsDocOptions {
  docKey: string | null;
  canEdit: boolean;
  /** Called once when the room indicates this client should seed the initial Y.Doc from disk data. */
  onSeed?: (doc: Y.Doc) => void;
  /** Called whenever remote updates (or initial sync replay) are applied to the Y.Doc. */
  onRemoteChange: (doc: Y.Doc) => void;
  /** Called when another client saved the file on disk. */
  onFileSaved?: (savedBy?: string) => void;
}

/**
 * Manages a Y.Doc synchronized through CollabContext for the given docKey.
 * Returns a ref to the current Y.Doc so callers can apply local diffs inside mutations.
 */
export function useYjsDoc({
  docKey,
  canEdit,
  onSeed,
  onRemoteChange,
  onFileSaved,
}: UseYjsDocOptions) {
  const collab = useCollab();
  const docRef = useRef<Y.Doc | null>(null);
  const seededRef = useRef(false);
  const awaitingSeedRef = useRef(false);

  const onSeedRef = useRef(onSeed);
  onSeedRef.current = onSeed;
  const onRemoteRef = useRef(onRemoteChange);
  onRemoteRef.current = onRemoteChange;
  const onSavedRef = useRef(onFileSaved);
  onSavedRef.current = onFileSaved;
  const canEditRef = useRef(canEdit);
  canEditRef.current = canEdit;

  useEffect(() => {
    if (!collab || !docKey) {
      docRef.current?.destroy();
      docRef.current = null;
      seededRef.current = false;
      awaitingSeedRef.current = false;
      return;
    }

    const doc = new Y.Doc();
    docRef.current = doc;
    seededRef.current = false;
    awaitingSeedRef.current = false;

    const handleUpdate = (update: Uint8Array, origin: unknown) => {
      if (origin === 'remote') return;
      if (!canEditRef.current) return;
      collab.sendYjsUpdate(docKey, update);
    };
    doc.on('update', handleUpdate);

    const unsubscribe = collab.subscribeYjsRoom(docKey, (ev) => {
      if (ev.type === 'sync') {
        if (ev.updates && ev.updates.length > 0) {
          for (const u of ev.updates) {
            Y.applyUpdate(doc, u, 'remote');
          }
          seededRef.current = true;
          awaitingSeedRef.current = false;
          onRemoteRef.current(doc);
        } else if (ev.isSeeder) {
          awaitingSeedRef.current = true;
          if (onSeedRef.current) {
            onSeedRef.current(doc);
          }
        }
      } else if (ev.type === 'update' && ev.update) {
        Y.applyUpdate(doc, ev.update, 'remote');
        seededRef.current = true;
        awaitingSeedRef.current = false;
        onRemoteRef.current(doc);
      } else if (ev.type === 'file_saved') {
        onSavedRef.current?.(ev.savedBy);
      }
    });

    return () => {
      unsubscribe();
      doc.off('update', handleUpdate);
      doc.destroy();
      if (docRef.current === doc) {
        docRef.current = null;
      }
    };
  }, [collab, docKey]);

  const trySeed = (fn: (doc: Y.Doc) => void) => {
    const doc = docRef.current;
    if (!doc || seededRef.current) return;
    if (awaitingSeedRef.current || doc.share.size === 0) {
      seededRef.current = true;
      awaitingSeedRef.current = false;
      fn(doc);
    }
  };

  return { docRef, trySeed };
}
