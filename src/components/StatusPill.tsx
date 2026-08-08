export function StatusPill({ status, isSpeaking }: { status: string; isSpeaking: boolean }) {
  const label =
    status === 'connected' ? (isSpeaking ? 'Speaking' : 'Listening') : status === 'connecting' ? 'Connecting' : 'Disconnected';
  return <span className={`status-pill status-${label.toLowerCase()}`}>{label}</span>;
}
