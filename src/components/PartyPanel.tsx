import type { Speaker } from '../speakers';

export type PlayerClass = 'warrior' | 'mage' | 'hunter';
export type Player = { name: string; playerClass: PlayerClass };

const CAST: Record<PlayerClass, string> = {
  warrior: 'Borin',
  mage: 'Lyra',
  hunter: 'Kael',
};

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

type PartyPanelProps = {
  player: Player;
  playerHp: number;
  activeSpeaker: Speaker | null;
};

export function PartyPanel({ player, playerHp, activeSpeaker }: PartyPanelProps) {
  const companions = (Object.keys(CAST) as PlayerClass[]).filter((c) => c !== player.playerClass);
  return (
    <aside className="party-panel">
      <h2 className="party-heading">Party</h2>
      <div className="party-card player-card">
        <span className="party-name">{player.name}</span>
        <span className="party-class">{cap(player.playerClass)}</span>
        <div className="hp-bar">
          <div className="hp-fill" style={{ width: `${playerHp}%` }} />
        </div>
      </div>
      {companions.map((c) => (
        <div className={`party-card${CAST[c] === activeSpeaker ? ' speaking' : ''}`} key={c}>
          <span className="party-name">{CAST[c]}</span>
          <span className="party-class">{cap(c)}</span>
        </div>
      ))}
    </aside>
  );
}
