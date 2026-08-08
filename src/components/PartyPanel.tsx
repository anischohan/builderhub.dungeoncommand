export type PlayerClass = 'warrior' | 'mage' | 'hunter';
export type Player = { name: string; playerClass: PlayerClass };

const CAST: Record<PlayerClass, string> = {
  warrior: 'Borin',
  mage: 'Lyra',
  hunter: 'Kael',
};

/** Accepts a companion name (borin/lyra/kael), a class, or the player's own
 *  name/'player', and resolves it to the matching party card. */
export function resolveSpeaker(raw: string, player: Player): PlayerClass | 'player' | null {
  const s = raw.trim().toLowerCase();
  if (!s || s === 'none' || s === 'narrator') return null;
  if (s === 'player' || s === player.name.toLowerCase()) return 'player';
  for (const [cls, name] of Object.entries(CAST) as [PlayerClass, string][]) {
    if (s === name.toLowerCase() || s === cls) return cls;
  }
  return null;
}

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

type PartyPanelProps = {
  player: Player;
  playerHp: number;
  speaker: PlayerClass | 'player' | null;
};

export function PartyPanel({ player, playerHp, speaker }: PartyPanelProps) {
  const companions = (Object.keys(CAST) as PlayerClass[]).filter((c) => c !== player.playerClass);
  return (
    <aside className="party-panel">
      <h2 className="party-heading">Party</h2>
      <div className={`party-card player-card${speaker === 'player' ? ' speaking' : ''}`}>
        <span className="party-name">{player.name}</span>
        <span className="party-class">{cap(player.playerClass)}</span>
        <div className="hp-bar">
          <div className="hp-fill" style={{ width: `${playerHp}%` }} />
        </div>
      </div>
      {companions.map((c) => (
        <div className={`party-card${speaker === c ? ' speaking' : ''}`} key={c}>
          <span className="party-name">{CAST[c]}</span>
          <span className="party-class">{cap(c)}</span>
        </div>
      ))}
    </aside>
  );
}
