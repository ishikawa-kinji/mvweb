export type Role = 'admin' | 'editor' | 'viewer';

export interface User {
  id: number;
  username: string;
  displayName: string;
  email: string;
  role: Role;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  projectCount: number;
}

export interface ProjectMeta {
  schemaVersion: number;
  displayName: string;
  description?: string;
  git: {
    autoCommit: boolean;
    autoCommitIntervalMinutes: number;
  };
  externalEditors: {
    pluginCodeUrlTemplate: string;
  };
  editorPlugins: string[];
  banner?: string;
}

export interface GitFileStatus {
  path: string;
  index: string;
  worktree: string;
  status: string;
  origPath?: string;
  untracked: boolean;
}

export interface GitStatus {
  isGitRepo: boolean;
  branch: string;
  ahead: number;
  behind: number;
  clean: boolean;
  files: GitFileStatus[];
}

export interface ProjectInfo {
  id: string;
  mvVersion: string;
  gameTitle: string;
  locale: string;
  hasMetaFile: boolean;
  meta: ProjectMeta;
  effectiveCodeServerUrlTemplate?: string;
}

export interface ProjectListItem extends ProjectInfo {
  effectiveRole: Role;
  git: GitStatus | null;
}

export interface ProjectDetailResponse {
  project: ProjectInfo;
  effectiveRole: Role;
  git: GitStatus;
}

export interface DataFileInfo {
  name: string;
  size: number;
}

export interface ProjectPermission {
  projectId: string;
  roleOverride?: 'editor' | 'viewer' | '';
}

export interface AssetReference {
  file: string;
  count: number;
}

export interface PluginEntry {
  name: string;
  status: boolean;
  description: string;
  parameters: Record<string, string>;
}

export interface PluginParamOption {
  label: string;
  value: string;
}

export interface PluginParamDef {
  name: string;
  text?: string;
  desc?: string;
  type?: string;
  default: string;
  min?: string;
  max?: string;
  on?: string;
  off?: string;
  dir?: string;
  options?: PluginParamOption[];
}

export interface PluginFileInfo {
  name: string;
  file: string;
  size: number;
  description: string;
  author: string;
  help: string;
  params: PluginParamDef[];
}

export interface PluginsPayload {
  entries: PluginEntry[];
  available: PluginFileInfo[];
}
