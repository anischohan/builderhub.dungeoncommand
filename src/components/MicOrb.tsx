type MicOrbProps = {
  open: boolean;
  speaking: boolean;
  ptt: boolean;
  connected: boolean;
  onHold: (held: boolean) => void;
};

export function MicOrb({ open, speaking, ptt, connected, onHold }: MicOrbProps) {
  const state = !connected ? 'idle' : open ? 'open' : 'muted';
  return (
    <div className="mic-orb-wrap">
      <div
        className={`mic-orb ${state}${speaking ? ' speaking' : ''}`}
        onPointerDown={() => onHold(true)}
        onPointerUp={() => onHold(false)}
        onPointerLeave={() => onHold(false)}
      >
        <span className="mic-icon" role="img" aria-label="microphone">
          🎙
        </span>
      </div>
      {connected && ptt && <span className="orb-hint">Hold to speak</span>}
    </div>
  );
}
