export type ArchiveMode = 'simple' | 'full';
export type ViewMode = 'grid' | 'index';

export interface TopicDef {
  id: string;
  label: string;
  shortLabel: string;
  accentHex: string;
  accentRgb: string;
  nsfw?: boolean;
}

export interface VaultItem {
  id: string;
  name: string;
  url: string;
  domain: string;
  topic: string;
  topicLabel: string;
  sub: string;
  origSection: string;
  description: string;
  tags: string[];
  features: string[];
  featured: boolean;
  editorsPick: boolean;
  topPick: boolean;
  recommended: boolean;
  superstar: boolean;
  nsfw: boolean;
  source: 'curated' | 'modified' | 'synced';
  simpleOrder: number;
  searchIdx: string;
}

export interface SimpleTop50Payload {
  _meta?: {
    counts?: Record<string, number>;
  };
  byTopic?: Record<string, string[]>;
}
