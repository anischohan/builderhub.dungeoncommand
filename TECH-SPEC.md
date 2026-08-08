# Dungeon Command — Tech Spec

## Problem

Voice agents are usually demoed as disembodied chat: you talk, they talk back. We wanted to prove something harder — that a conversational agent can *run an interactive experience*, where speech is the only controller and the agent orchestrates everything the user sees and hears in real time. A short RPG is the ideal testbed: it needs low-latency turn-taking, mid-utterance side effects (scene changes, SFX timed to narration), structured state (HP, enemy counts) flowing out of unstructured conversation, and graceful handling of users saying literally anything.

## Architecture

**The agent is the backend.** There is no application server. Game rules, story arc, and vocabularies live in the ElevenLabs agent's system prompt (see `agent/elevenlabs-build.md` for the full build log); the agent's conversation context is the single source of truth for game state. One agent plays every character via ElevenLabs multi-voice support — Narrator, elder, and both companions switch with in-reply voice tags, avoiding multi-agent transfer latency. The browser is a dumb terminal with good speakers.

```
Player voice ⇄ (WebRTC) ⇄ ElevenLabs Agent [STT → LLM + system prompt → TTS]
                                   │ client tool calls (JSON)
                                   ▼
        React handlers (validate/clamp) → React state → UI + AudioEngine
```

- **One-way data flow:** agent → 5 client tools (`set_scene`, `set_player`, `play_sfx`, `show_options`, `set_combat_status`) → validated React state → render. The UI never pushes state back; the contract is just tool names + value vocabularies (`agent/tools.json`).
- **Defensive boundary:** every handler validates and clamps agent-supplied input (unknown scenes ignored, HP clamped 0–100, goblins 0–5) and returns `"ok"` fire-and-forget, so a hallucinated payload can never crash a session or stall narration.
- **Audio engine** (`src/audio.ts`): per-scene ambience loops with 1.5s crossfades, ducking driven by the SDK's `isSpeaking`, one-shot SFX. Scene art crossfades via two stacked layers toggling opacity.
- **Mic discipline** (`src/App.tsx`): push-to-talk (hold Space/orb) or open-mic that auto-mutes while the agent speaks — mic opens instantly but closes on a 250–400ms delay so trailing words aren't clipped and the agent doesn't hear its own tail through speakers.

## Tool choices

| Choice | Why |
| --- | --- |
| **ElevenLabs Agents** | Best-in-class TTS for a narrator role, plus turnkey STT + turn-taking + LLM orchestration and first-class client tools — the whole "backend" without running one. |
| **`@elevenlabs/react`** | `useConversationClientTool` gives per-tool typed handlers; provider/hooks manage session lifecycle, `isSpeaking`, and mute state we build ducking and PTT on. |
| **WebRTC** (over WebSocket) | Lower latency and built-in echo cancellation/noise suppression — critical for open-mic mode. |
| **React 19 + Vite + TypeScript** | Fast iteration; scene/SFX/class vocabularies as string-literal union types make the agent contract compile-time checked on the client side. |
| **No server, no state library** | The agent holds game state; the UI needs ~5 `useState`s. oxlint over ESLint for speed. Trade-off accepted: the agent id ships to the browser (unauthenticated public agent), fine for a demo. |

## Known limitations

Nothing persists across sessions; the agent id is public and quota-bearing; game "rules" are prompt-enforced, so the LLM can occasionally fudge numbers (clamping catches the worst); assets are fixed at build time.

## V2

1. **Token backend** — a ~50-line endpoint minting signed conversation tokens, so the agent isn't publicly connectable and per-user quotas/analytics become possible.
2. **Authoritative game engine as tools** — move dice rolls, HP math, and inventory into client/server tools the agent must call (`roll_attack`, `apply_damage`), keeping the LLM as narrator-director rather than rules engine.
3. **Persistence & branching** — save runs, multiple storylines, death as a real outcome, campaign memory across sessions.
4. **Generated assets** — ElevenLabs SFX/music APIs + image generation to produce scene art and audio on demand, unlocking arbitrary settings instead of five fixed scenes.
5. **Evals** — scripted conversation replays asserting tool-call sequences (e.g. "combat always sets scene before status"), to regression-test prompt changes.
