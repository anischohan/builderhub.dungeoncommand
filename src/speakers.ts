export type Speaker = 'Narrator' | 'Eileen' | 'Borin' | 'Lyra' | 'Kael';
export type Segment = { speaker: Speaker; text: string };

/** Characters-per-second estimates for the highlight timeline. */
export const CPS_DEFAULT = 14; // agent voices at 0.9 speed
export const CPS_EILEEN = 12; // Eileen at 0.85
export const VOICE_SWITCH_S = 0.3;

/** Split an agent reply on multi-voice markup like <Borin>...</Borin>.
 *  Text outside tags is the Narrator. Unknown tags stay Narrator text. */
export function parseSegments(reply: string): Segment[] {
  const re = /<(Eileen|Borin|Lyra|Kael)>([\s\S]*?)<\/\1>/g;
  const out: Segment[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(reply))) {
    const before = reply.slice(last, m.index).trim();
    if (before) out.push({ speaker: 'Narrator', text: before });
    out.push({ speaker: m[1] as Speaker, text: m[2].trim() });
    last = re.lastIndex;
  }
  const tail = reply.slice(last).trim();
  if (tail) out.push({ speaker: 'Narrator', text: tail });
  return out;
}
