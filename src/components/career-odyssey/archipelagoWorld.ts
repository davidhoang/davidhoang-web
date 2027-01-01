/** World-space positions shared by the 3D voyage and the lightweight chart. */
export const ISLAND_POSITIONS: Record<string, { x: number; z: number }> = {
  exacttarget: { x: -62, z: 6 },
  xhatch: { x: -42, z: -13 },
  'black-pixel': { x: -23, z: 9 },
  'one-medical': { x: -2, z: -11 },
  webflow: { x: 20, z: 13 },
  replit: { x: 42, z: -10 },
  atlassian: { x: 64, z: 7 },
};

export const ISLAND_ORDER = [
  'exacttarget',
  'xhatch',
  'black-pixel',
  'one-medical',
  'webflow',
  'replit',
  'atlassian',
] as const;
