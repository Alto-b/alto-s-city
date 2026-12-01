export type Quality = 'low' | 'medium' | 'high';

/**
 * high: soft sun shadows + night bloom · medium: shadows only · low: neither (phones, slow GPUs, the hero preview).
 * `?quality=low|medium|high` in the URL forces a level and turns off the automatic step-down.
 */
export function initialQuality(): { level: Quality; forced: boolean } {
  const q = new URLSearchParams(location.search).get('quality');
  if (q === 'low' || q === 'medium' || q === 'high') return { level: q, forced: true };
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  return { level: coarse ? 'low' : 'high', forced: false };
}
