import { useEffect, useState } from 'react';
import { GitCompareArrows, RotateCcw, Save } from 'lucide-react';
import { Badge } from '../../../components/Badge';
import { useI18n } from '../../../i18n/I18nContext';
import { DatabaseProvider, useDatabase } from '../DatabaseContext';
import type { DatabaseFileKey } from '../types';
import { PreCommitDiffModal } from '../components/PreCommitDiffModal';
import { SoftLockBanner } from '../../collab/CollabWidgets';
import { ActorsEditor } from './ActorsEditor';
import { ClassesEditor } from './ClassesEditor';
import { SkillsEditor } from './SkillsEditor';
import { ItemsEditor } from './ItemsEditor';
import { WeaponsEditor } from './WeaponsEditor';
import { ArmorsEditor } from './ArmorsEditor';
import { EnemiesEditor } from './EnemiesEditor';
import { TroopsEditor } from './TroopsEditor';
import { StatesEditor } from './StatesEditor';
import { AnimationsEditor } from './AnimationsEditor';
import { TilesetsEditor } from './TilesetsEditor';
import { CommonEventsEditor } from './CommonEventsEditor';
import { SystemEditor } from './SystemEditor';

const DB_TABS: { key: DatabaseFileKey; labelKey: string }[] = [
  { key: 'Actors.json', labelKey: 'db.tabs.actors' },
  { key: 'Classes.json', labelKey: 'db.tabs.classes' },
  { key: 'Skills.json', labelKey: 'db.tabs.skills' },
  { key: 'Items.json', labelKey: 'db.tabs.items' },
  { key: 'Weapons.json', labelKey: 'db.tabs.weapons' },
  { key: 'Armors.json', labelKey: 'db.tabs.armors' },
  { key: 'Enemies.json', labelKey: 'db.tabs.enemies' },
  { key: 'Troops.json', labelKey: 'db.tabs.troops' },
  { key: 'States.json', labelKey: 'db.tabs.states' },
  { key: 'Animations.json', labelKey: 'db.tabs.animations' },
  { key: 'Tilesets.json', labelKey: 'db.tabs.tilesets' },
  { key: 'CommonEvents.json', labelKey: 'db.tabs.commonEvents' },
  { key: 'System.json', labelKey: 'db.tabs.system' },
];

export function DatabaseEditorView({
  projectId,
  canEdit,
  onSavedAny,
  onDirtyCountChange,
}: {
  projectId: string;
  canEdit: boolean;
  onSavedAny?: () => void;
  onDirtyCountChange?: (count: number) => void;
}) {
  return (
    <DatabaseProvider projectId={projectId} canEdit={canEdit} onSavedAny={onSavedAny}>
      <DatabaseInner onDirtyCountChange={onDirtyCountChange} />
    </DatabaseProvider>
  );
}

function DatabaseInner({ onDirtyCountChange }: { onDirtyCountChange?: (count: number) => void }) {
  const { t } = useI18n();
  const {
    canEdit,
    loading,
    error,
    savingFile,
    dirtyFiles,
    lastSavedMsg,
    activeFile: activeTab,
    setActiveFile: setActiveTab,
    saveFile,
    saveAllDirty,
    revertFile,
  } = useDatabase();

  const [diffOpen, setDiffOpen] = useState(false);

  useEffect(() => {
    onDirtyCountChange?.(dirtyFiles.size);
  }, [dirtyFiles.size, onDirtyCountChange]);

  const activeDirty = dirtyFiles.has(activeTab);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (!canEdit || savingFile !== null) return;
        if (activeDirty) void saveFile(activeTab);
        else if (dirtyFiles.size > 0) void saveAllDirty();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canEdit, savingFile, activeDirty, activeTab, dirtyFiles.size, saveFile, saveAllDirty]);

  if (loading) {
    return <div className="p-8 text-sm text-slate-400">{t('app.loading')}</div>;
  }

  return (
    <div className="flex flex-1 flex-col space-y-4">
      {/* Top toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-semibold text-white">{t('db.title')}</h2>
          {dirtyFiles.size > 0 && (
            <Badge variant="amber">{t('db.dirtyCount', { count: dirtyFiles.size })}</Badge>
          )}
          {lastSavedMsg && (
            <Badge variant="emerald">{t('app.saved')}: {lastSavedMsg}</Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && activeDirty && (
            <>
              <button
                type="button"
                onClick={() => revertFile(activeTab)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {t('db.revert')}
              </button>
              <button
                type="button"
                disabled={savingFile !== null}
                onClick={() => void saveFile(activeTab)}
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {savingFile === activeTab ? t('app.saving') : t('app.save')}
              </button>
            </>
          )}
          {canEdit && dirtyFiles.size > 1 && (
            <button
              type="button"
              disabled={savingFile !== null}
              onClick={() => void saveAllDirty()}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {t('db.saveAll')}
            </button>
          )}
          <button
            type="button"
            onClick={() => setDiffOpen(true)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
          >
            <GitCompareArrows className="h-3.5 w-3.5" />
            {t('db.diffAndCommit')}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
          {error}
        </div>
      )}
      <SoftLockBanner file={`data/${activeTab}`} yjsEnabled />

      {/* Category tabs */}
      <div className="flex flex-wrap gap-1 rounded-xl border border-slate-800 bg-slate-900/70 p-1.5">
        {DB_TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          const isDirty = dirtyFiles.has(tab.key);
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                isActive
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              <span>{t(tab.labelKey)}</span>
              {isDirty && <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />}
            </button>
          );
        })}
      </div>

      {/* Active editor */}
      <div className="flex flex-1 flex-col">
        {activeTab === 'Actors.json' && <ActorsEditor />}
        {activeTab === 'Classes.json' && <ClassesEditor />}
        {activeTab === 'Skills.json' && <SkillsEditor />}
        {activeTab === 'Items.json' && <ItemsEditor />}
        {activeTab === 'Weapons.json' && <WeaponsEditor />}
        {activeTab === 'Armors.json' && <ArmorsEditor />}
        {activeTab === 'Enemies.json' && <EnemiesEditor />}
        {activeTab === 'Troops.json' && <TroopsEditor />}
        {activeTab === 'States.json' && <StatesEditor />}
        {activeTab === 'Animations.json' && <AnimationsEditor />}
        {activeTab === 'Tilesets.json' && <TilesetsEditor />}
        {activeTab === 'CommonEvents.json' && <CommonEventsEditor />}
        {activeTab === 'System.json' && <SystemEditor />}
      </div>

      {diffOpen && <PreCommitDiffModal onClose={() => setDiffOpen(false)} />}
    </div>
  );
}
