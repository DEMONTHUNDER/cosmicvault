// Curated 14-tone jewel/mineral atmospheric palette (CORS-safe, zero dead cards)
const MINERAL_PALETTE = [
  '217, 56, 30',   // Vermilion
  '225, 112, 85',  // Terracotta
  '194, 146, 56',  // Ochre Gold
  '56, 161, 134',  // Jade
  '45, 138, 162',  // Mineral Teal
  '72, 118, 198',  // Cobalt
  '106, 98, 206',  // Indigo
  '156, 92, 196',  // Amethyst
  '198, 78, 128',  // Rose Quartz
  '208, 72, 92',   // Garnet
  '92, 142, 96',   // Moss
  '82, 142, 178',  // Slate Cyan
  '176, 118, 74',  // Amber Clay
  '124, 138, 168', // Steel Pearl
];

const cache = new Map<string, string>();

function hashKey(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function getToolPigmentRgb(domainOrName: string): string {
  const key = domainOrName.toLowerCase().trim() || 'vault';
  const existing = cache.get(key);
  if (existing) return existing;
  const rgb = MINERAL_PALETTE[hashKey(key) % MINERAL_PALETTE.length];
  cache.set(key, rgb);
  return rgb;
}
