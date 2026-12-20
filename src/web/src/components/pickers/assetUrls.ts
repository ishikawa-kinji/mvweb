export type ImageCategory =
  | 'animations'
  | 'battlebacks1'
  | 'battlebacks2'
  | 'characters'
  | 'enemies'
  | 'faces'
  | 'parallaxes'
  | 'pictures'
  | 'sv_actors'
  | 'sv_enemies'
  | 'system'
  | 'tilesets'
  | 'titles1'
  | 'titles2';

export type AudioCategory = 'bgm' | 'bgs' | 'me' | 'se';

export const IMAGE_CATEGORIES: ImageCategory[] = [
  'animations',
  'battlebacks1',
  'battlebacks2',
  'characters',
  'enemies',
  'faces',
  'parallaxes',
  'pictures',
  'sv_actors',
  'sv_enemies',
  'system',
  'tilesets',
  'titles1',
  'titles2',
];

export const AUDIO_CATEGORIES: AudioCategory[] = ['bgm', 'bgs', 'me', 'se'];

export interface ImageAssetInfo {
  name: string;
  file: string;
  size: number;
  width?: number;
  height?: number;
}

export interface AudioAssetInfo {
  name: string;
  formats: string[];
  sizes?: Record<string, number>;
}

export function imgAssetUrl(projectId: string, category: ImageCategory, name: string): string {
  const file = name.toLowerCase().endsWith('.png') ? name : `${name}.png`;
  return `/api/v1/projects/${encodeURIComponent(projectId)}/assets/img/${category}/${encodeURIComponent(file)}`;
}

export function audioAssetUrl(
  projectId: string,
  category: AudioCategory,
  name: string,
  ext: string,
): string {
  return `/api/v1/projects/${encodeURIComponent(projectId)}/assets/audio/${category}/${encodeURIComponent(`${name}.${ext}`)}`;
}

export function pickPlayableAudioExt(formats: string[]): string | null {
  if (formats.length === 0) return null;
  const audio = document.createElement('audio');
  if (formats.includes('ogg') && audio.canPlayType('audio/ogg; codecs="vorbis"') !== '') {
    return 'ogg';
  }
  if (formats.includes('m4a') && audio.canPlayType('audio/mp4') !== '') {
    return 'm4a';
  }
  return formats[0];
}
