import { useEffect, useState } from 'react';
import { apiRequest } from '../../api/client';
import type { AudioAssetInfo, AudioCategory, ImageAssetInfo, ImageCategory } from './assetUrls';

const imgCache = new Map<string, ImageAssetInfo[]>();
const audioCache = new Map<string, AudioAssetInfo[]>();

export function invalidateAssetCache(
  projectId: string,
  kind: 'img' | 'audio',
  category?: string,
) {
  const cache = kind === 'img' ? imgCache : audioCache;
  if (category) {
    cache.delete(`${projectId}:${kind}:${category}`);
    return;
  }
  const prefix = `${projectId}:${kind}:`;
  for (const key of cache.keys()) {
    if (key.startsWith(prefix)) {
      cache.delete(key);
    }
  }
}

export function useImageAssets(projectId: string, category: ImageCategory) {
  const key = `${projectId}:img:${category}`;
  const [files, setFiles] = useState<ImageAssetInfo[]>(() => imgCache.get(key) ?? []);
  const [loading, setLoading] = useState(!imgCache.has(key));

  useEffect(() => {
    const cached = imgCache.get(key);
    if (cached) {
      setFiles(cached);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void apiRequest<{ files: ImageAssetInfo[] }>(
      `/projects/${encodeURIComponent(projectId)}/assets/img/${category}`,
    )
      .then((res) => {
        imgCache.set(key, res.files);
        if (!cancelled) {
          setFiles(res.files);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFiles([]);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [key, projectId, category]);

  return { files, loading };
}

export function useAudioAssets(projectId: string, category: AudioCategory) {
  const key = `${projectId}:audio:${category}`;
  const [files, setFiles] = useState<AudioAssetInfo[]>(() => audioCache.get(key) ?? []);
  const [loading, setLoading] = useState(!audioCache.has(key));

  useEffect(() => {
    const cached = audioCache.get(key);
    if (cached) {
      setFiles(cached);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void apiRequest<{ files: AudioAssetInfo[] }>(
      `/projects/${encodeURIComponent(projectId)}/assets/audio/${category}`,
    )
      .then((res) => {
        audioCache.set(key, res.files);
        if (!cancelled) {
          setFiles(res.files);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFiles([]);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [key, projectId, category]);

  return { files, loading };
}
