import { useCallback, useEffect, useRef, useState } from 'react';
import { ConversationProvider, useConversation, useConversationClientTool } from '@elevenlabs/react';
import { audio, SCENES, SFX, type Scene, type Sfx } from './audio';
import { parseSegments, CPS_DEFAULT, CPS_EILEEN, VOICE_SWITCH_S, type Segment, type Speaker } from './speakers';
import { PartyPanel, type Player } from './components/PartyPanel';
import { CombatPanel, type CombatStatus } from './components/CombatPanel';
import { OptionChips } from './components/OptionChips';
import { MicOrb } from './components/MicOrb';
import { StatusPill } from './components/StatusPill';
import './App.css';

export default function App() {
  return (
    <ConversationProvider agentId={import.meta.env.VITE_ELEVENLABS_AGENT_ID}>
      <Game />
    </ConversationProvider>
  );
}

/** Two stacked full-viewport layers; scene changes swap which one is visible
 *  so the background art crossfades (CSS transition: opacity 1.5s). */
function SceneBackdrop({ scene }: { scene: Scene }) {
  const [bg, setBg] = useState<{ layers: [Scene, Scene]; active: number }>({
    layers: [scene, scene],
    active: 0,
  });

  useEffect(() => {
    setBg((prev) => {
      if (prev.layers[prev.active] === scene) return prev; // already showing it
      const active = prev.active === 0 ? 1 : 0;
      const layers: [Scene, Scene] = [...prev.layers];
      layers[active] = scene;
      return { layers, active };
    });
  }, [scene]);

  return (
    <>
      {bg.layers.map((s, i) => (
        <div key={i} className={`scene-layer scene-${s}${i === bg.active ? ' visible' : ''}`} />
      ))}
    </>
  );
}

function Game() {
  // Game state: written only by the client tools (plus session reset).
  const [scene, setScene] = useState<Scene>('village');
  const [player, setPlayer] = useState<Player | null>(null);
  const [options, setOptions] = useState<string[]>([]);
  const [combat, setCombat] = useState<CombatStatus>({ goblins: 0, playerHp: 100 });
  // Speaker highlight: who is talking right now (null = nobody).
  const [activeSpeaker, setActiveSpeaker] = useState<Speaker | null>(null);
  const highlightTimers = useRef<number[]>([]);
  // Session / mic state.
  const [started, setStarted] = useState(false);
  const [everStarted, setEverStarted] = useState(false);
  const [ptt, setPtt] = useState(true);
  const [held, setHeld] = useState(false);

  const clearHighlightTimers = useCallback(() => {
    highlightTimers.current.forEach(clearTimeout);
    highlightTimers.current = [];
  }, []);

  // Multi-speaker replies: sequence highlights on a timeline scaled to
  // segment length. Order is exact; timing is an estimate (drift is fine).
  const scheduleHighlights = useCallback(
    (segments: Segment[]) => {
      let t = 0;
      for (const seg of segments) {
        highlightTimers.current.push(window.setTimeout(() => setActiveSpeaker(seg.speaker), t * 1000));
        const cps = seg.speaker === 'Eileen' ? CPS_EILEEN : CPS_DEFAULT;
        t += Math.max(1, seg.text.length / cps) + VOICE_SWITCH_S;
      }
    },
    []
  );

  const onAgentReply = useCallback(
    (reply: string) => {
      // Step 0 verification: raw reply must contain <Borin>...</Borin> style
      // markup for highlights to work. Check this log in the console.
      console.log('agent reply raw:', reply);
      clearHighlightTimers();
      const segments = parseSegments(reply);
      if (segments.length === 0) return;
      const speakers = new Set(segments.map((s) => s.speaker));
      if (speakers.size === 1) {
        setActiveSpeaker(segments[0].speaker); // exact: cleared when isSpeaking flips false
      } else {
        scheduleHighlights(segments); // estimated timeline
      }
    },
    [clearHighlightTimers, scheduleHighlights]
  );

  const { status, isSpeaking, isMuted, setMuted, startSession, endSession } = useConversation({
    onDisconnect: () => {
      audio.stopAll();
      setStarted(false);
      setHeld(false);
      clearHighlightTimers();
      setActiveSpeaker(null);
    },
    onError: (error) => console.warn('conversation error', error),
    onUnhandledClientToolCall: (call) => console.warn('unhandled client tool call', call),
    onMessage: ({ message, role }) => {
      if (role === 'agent') onAgentReply(message);
    },
    onInterruption: () => {
      clearHighlightTimers();
      setActiveSpeaker(null);
    },
  });

  // Ambience ducking follows the agent's voice.
  useEffect(() => {
    audio.duck(isSpeaking);
  }, [isSpeaking]);

  // Highlight teardown: silence must never leave a stale glow.
  useEffect(() => {
    if (!isSpeaking) {
      clearHighlightTimers();
      setActiveSpeaker(null);
    }
  }, [isSpeaking, clearHighlightTimers]);

  // The one place that decides mic state after connect.
  // PTT: open only while held. Open mic: closed while the agent speaks.
  // Open immediately; close late (250ms PTT / 400ms open mic) so trailing
  // words and speaker tail-end never leak.
  useEffect(() => {
    if (status !== 'connected') return;
    const open = ptt ? held : !isSpeaking;
    const delay = open ? 0 : ptt ? 250 : 400;
    const id = window.setTimeout(() => {
      try {
        setMuted(!open);
      } catch (err) {
        console.warn('failed to toggle mic mute', err);
      }
    }, delay);
    return () => clearTimeout(id);
  }, [ptt, held, isSpeaking, status, setMuted]);

  // Spacebar is a push-to-talk key. preventDefault stops page scroll and
  // keeps a focused button (e.g. Begin/End) from being activated by space.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      e.preventDefault();
      if (!e.repeat) setHeld(true);
    };
    const up = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      e.preventDefault();
      setHeld(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  useConversationClientTool('set_scene', (params: { scene?: unknown }) => {
    console.log('set_scene called', params);
    const scene = String(params?.scene ?? '').trim().toLowerCase().replace(/\s+/g, '_') as Scene;
    if (!SCENES.includes(scene)) {
      console.warn('set_scene: unknown scene', params?.scene);
      return 'ok';
    }
    setScene(scene);
    setOptions([]);
    audio.crossfadeTo(scene);
    return 'ok';
  });

  useConversationClientTool('set_player', (params: { name?: unknown; player_class?: unknown }) => {
    const name = String(params?.name ?? '').trim();
    const playerClass = String(params?.player_class ?? '').trim().toLowerCase();
    if (!name || !['warrior', 'mage', 'hunter'].includes(playerClass)) {
      console.warn('set_player: bad input', params);
      return 'ok';
    }
    setPlayer({ name, playerClass: playerClass as Player['playerClass'] });
    return 'ok';
  });

  useConversationClientTool('play_sfx', (params: { effect?: unknown }) => {
    const effect = String(params?.effect ?? '').trim().toLowerCase() as Sfx;
    if (!SFX.includes(effect)) {
      console.warn('play_sfx: unknown effect', params?.effect);
      return 'ok';
    }
    audio.playSfx(effect);
    return 'ok';
  });

  useConversationClientTool('show_options', (params: { options?: unknown }) => {
    if (typeof params?.options !== 'string') {
      console.warn('show_options: bad input', params);
      return 'ok';
    }
    setOptions(
      params.options
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean)
    );
    return 'ok';
  });

  useConversationClientTool('set_combat_status', (params: { goblins?: unknown; player_hp?: unknown }) => {
    const goblins = Number(params?.goblins);
    const playerHp = Number(params?.player_hp);
    if (!Number.isFinite(goblins) || !Number.isFinite(playerHp)) {
      console.warn('set_combat_status: bad input', params);
      return 'ok';
    }
    setCombat({
      goblins: Math.max(0, Math.min(5, Math.round(goblins))),
      playerHp: Math.max(0, Math.min(100, Math.round(playerHp))),
    });
    return 'ok';
  });

  // Dev-only: verify scene rendering without the agent.
  // In the browser console: dcSetScene('combat')
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (window as unknown as Record<string, unknown>).dcSetScene = (s: Scene) => {
      if (!SCENES.includes(s)) return `unknown scene: ${s}`;
      setScene(s);
      audio.crossfadeTo(s);
      return `scene -> ${s}`;
    };
  }, []);

  const begin = async () => {
    if (status !== 'disconnected') return; // guard against double-start
    try {
      await navigator.mediaDevices.getUserMedia({ audio: true });
      setScene('village');
      setPlayer(null);
      setOptions([]);
      setCombat({ goblins: 0, playerHp: 100 });
      setHeld(false);
      startSession({
        connectionType: 'webrtc',
        // Start muted the instant the session connects; the mic effect
        // takes over from there.
        onConnect: () => {
          try {
            setMuted(true);
          } catch (err) {
            console.warn('failed to mute on connect', err);
          }
        },
      });
      setStarted(true);
      setEverStarted(true);
      audio.crossfadeTo('village');
    } catch (err) {
      console.warn('failed to start session', err);
    }
  };

  const end = () => {
    endSession();
    audio.stopAll();
    setStarted(false);
    setHeld(false);
  };

  const connected = status === 'connected';
  const micOpen = connected && !isMuted;

  return (
    <div className="stage">
      <SceneBackdrop scene={scene} />
      <div className="vignette" />
      <header className="topbar">
        <span className="wordmark">Dungeon Command</span>
        <div className="topbar-right">
          <button className="mode-toggle" onClick={() => setPtt((p) => !p)}>
            Mic: {ptt ? 'Hold to talk' : 'Open'}
          </button>
          <StatusPill status={status} isSpeaking={isSpeaking} />
        </div>
      </header>

      {player && <PartyPanel player={player} playerHp={combat.playerHp} activeSpeaker={activeSpeaker} />}
      {scene === 'combat' && <CombatPanel combat={combat} />}

      <div className="bottom-stack">
        <OptionChips options={options} />
        <MicOrb open={micOpen} speaking={isSpeaking} ptt={ptt} connected={connected} onHold={setHeld} />
        <button className="session-btn" onClick={started ? end : begin}>
          {started ? 'End' : 'Begin'}
        </button>
      </div>

      {!started && (
        <div className="overlay">
          <h1 className="title">Dungeon Command</h1>
          <p className="tagline">A voice adventure. Turn your sound up.</p>
          <button className="begin-btn" onClick={begin}>
            {everStarted ? 'Restart' : 'Begin'}
          </button>
        </div>
      )}
    </div>
  );
}
