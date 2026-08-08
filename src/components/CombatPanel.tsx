export type CombatStatus = { goblins: number; playerHp: number };

const GOBLIN_SPRITES = ['/goblins/goblin1.png', '/goblins/goblin2.png', '/goblins/goblin3.png'];

export function CombatPanel({ combat }: { combat: CombatStatus }) {
  return (
    <div className="combat-panel">
      <div className="goblins">
        {Array.from({ length: combat.goblins }, (_, i) => (
          <img
            className="goblin"
            key={i}
            src={GOBLIN_SPRITES[i % GOBLIN_SPRITES.length]}
            alt="goblin"
            draggable={false}
          />
        ))}
        {combat.goblins === 0 && <span className="goblins-clear">No goblins remain</span>}
      </div>
    </div>
  );
}
