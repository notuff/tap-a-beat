export const barsText = (bars: number): string => `${bars} ${bars === 1 ? 'bar' : 'bars'}`;

/** How long so many bars last, such as "1:26". */
export function trackTime(bars: number, bpm: number): string {
  const seconds = Math.round((bars * 4 * 60) / bpm);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
