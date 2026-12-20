import { useState } from 'react';
import { Modal } from '../../../components/Modal';
import { ImagePickerButton } from '../../../components/pickers/ImagePicker';
import { AudioPickerButton } from '../../../components/pickers/AudioPicker';
import { useI18n } from '../../../i18n/I18nContext';
import type { MVAudioFile, MVMapInfo, MVTileset } from '../../database/types';
import type { MVMapData } from '../../events/types';
import { resizeMapData } from '../mapTools';

const inputCls =
  'w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-indigo-500';
const selectCls =
  'w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100 outline-none focus:border-indigo-500';

export function MapPropertiesModal({
  projectId,
  mapInfo,
  map,
  tilesets,
  onSave,
  onClose,
}: {
  projectId: string;
  mapInfo: MVMapInfo;
  map: MVMapData;
  tilesets: (MVTileset | null)[];
  onSave: (nextInfo: MVMapInfo, nextMap: MVMapData) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [name, setName] = useState(mapInfo.name);
  const [displayName, setDisplayName] = useState(String(map.displayName ?? ''));
  const [width, setWidth] = useState(map.width);
  const [height, setHeight] = useState(map.height);
  const [tilesetId, setTilesetId] = useState(Number(map.tilesetId ?? 1));
  const [scrollType, setScrollType] = useState(Number(map.scrollType ?? 0));
  const [parallaxName, setParallaxName] = useState(String(map.parallaxName ?? ''));
  const [parallaxShow, setParallaxShow] = useState(Boolean(map.parallaxShow));
  const [autoplayBgm, setAutoplayBgm] = useState(Boolean(map.autoplayBgm));
  const [bgm, setBgm] = useState<MVAudioFile>(
    (map.bgm as MVAudioFile) ?? { name: '', volume: 90, pitch: 100, pan: 0 },
  );
  const [autoplayBgs, setAutoplayBgs] = useState(Boolean(map.autoplayBgs));
  const [bgs, setBgs] = useState<MVAudioFile>(
    (map.bgs as MVAudioFile) ?? { name: '', volume: 90, pitch: 100, pan: 0 },
  );

  const handleApply = () => {
    const w = Math.max(1, Math.min(256, Number(width) || map.width));
    const h = Math.max(1, Math.min(256, Number(height) || map.height));
    const data = w !== map.width || h !== map.height ? resizeMapData(map.data, map.width, map.height, w, h) : map.data;
    onSave(
      { ...mapInfo, name: name.trim() || mapInfo.name },
      {
        ...map,
        displayName,
        width: w,
        height: h,
        tilesetId,
        scrollType,
        parallaxName,
        parallaxShow,
        autoplayBgm,
        bgm,
        autoplayBgs,
        bgs,
        data,
      },
    );
  };

  return (
    <Modal title={`${t('map.properties')} — Map${String(mapInfo.id).padStart(3, '0')}`} onClose={onClose} wide>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">Name</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">Display Name</label>
            <input type="text" value={displayName} onChange={(e) => setDisplayName(e.target.value)} className={inputCls} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">Width</label>
            <input type="number" min={1} max={256} value={width} onChange={(e) => setWidth(Number(e.target.value) || 1)} className={`${inputCls} font-mono`} />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">Height</label>
            <input type="number" min={1} max={256} value={height} onChange={(e) => setHeight(Number(e.target.value) || 1)} className={`${inputCls} font-mono`} />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">Tileset</label>
            <select value={tilesetId} onChange={(e) => setTilesetId(Number(e.target.value))} className={selectCls}>
              {tilesets.filter(Boolean).map((ts) => (
                <option key={ts!.id} value={ts!.id}>{ts!.id}: {ts!.name || '—'}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">Scroll Type</label>
            <select value={scrollType} onChange={(e) => setScrollType(Number(e.target.value))} className={selectCls}>
              <option value={0}>No Loop</option>
              <option value={1}>Loop Vertically</option>
              <option value={2}>Loop Horizontally</option>
              <option value={3}>Loop Both</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="flex items-center gap-2 text-slate-300">
              <input type="checkbox" checked={autoplayBgm} onChange={(e) => setAutoplayBgm(e.target.checked)} className="accent-indigo-500" />
              Autoplay BGM
            </label>
            <AudioPickerButton projectId={projectId} category="bgm" value={bgm} disabled={!autoplayBgm} onChange={setBgm} />
          </div>
          <div className="space-y-1.5">
            <label className="flex items-center gap-2 text-slate-300">
              <input type="checkbox" checked={autoplayBgs} onChange={(e) => setAutoplayBgs(e.target.checked)} className="accent-indigo-500" />
              Autoplay BGS
            </label>
            <AudioPickerButton projectId={projectId} category="bgs" value={bgs} disabled={!autoplayBgs} onChange={setBgs} />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="flex items-center gap-2 text-slate-300">
            <input type="checkbox" checked={parallaxShow} onChange={(e) => setParallaxShow(e.target.checked)} className="accent-indigo-500" />
            Show Parallax Background
          </label>
          <ImagePickerButton projectId={projectId} category="parallaxes" name={parallaxName} onChange={(n) => setParallaxName(n)} />
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-800 pt-3">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800">
            {t('app.cancel')}
          </button>
          <button type="button" onClick={handleApply} className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-500">
            {t('picker.apply')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
