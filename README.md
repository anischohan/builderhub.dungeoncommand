# Dungeon Command

A voice-first dungeon crawler you play by talking. An ElevenLabs conversational agent is the Dungeon Master: it narrates the story out loud, listens to what you say, and drives the entire UI — scene art, ambient audio, sound effects, party roster, combat HUD, and suggested actions — by calling client tools in the browser.

> **Where's the backend?** This project deliberately has no server. The "backend" is the ElevenLabs agent itself: the game's logic, story arc, and rules live in the agent's system prompt, and its full configuration is versioned in this repo under [`agent/`](agent/) ([prompt](agent/prompt.md), [tool schemas](agent/tools.json)). The browser connects to it directly over WebRTC.

## What we built

- **A playable voice adventure** — a five-act arc (village → dungeon entrance → dungeon → goblin combat → victory) run end-to-end by an LLM game master speaking through ElevenLabs TTS.
- **Agent-driven UI** — five client tools let the agent change scenes, register your character, play sound effects, update combat state, and suggest actions. The React app is a thin renderer over state that only the agent writes.
- **A cinematic audio layer** — looping ambience per scene with 1.5s crossfades, automatic ducking while the DM speaks, and one-shot SFX (swords, magic, goblins...).
- **Careful mic discipline** — push-to-talk (hold Space or the orb) or open-mic mode that auto-mutes while the agent speaks, with trailing delays tuned so the agent never hears its own tail end.
- **Scene crossfades** — two stacked backdrop layers swap opacity so art transitions feel like a film cut, not a repaint.

## Architecture overview

```mermaid
flowchart LR
    subgraph Browser["Browser (this repo)"]
        UI["React UI<br/>scenes · party · combat · options"]
        Tools["Client tool handlers<br/>(src/App.tsx)"]
        Audio["AudioEngine<br/>(src/audio.ts)<br/>ambience · ducking · SFX"]
    end
    subgraph ElevenLabs["ElevenLabs Agents platform ('backend')"]
        Agent["Agent = Game Master<br/>system prompt (agent/prompt.md)<br/>LLM + STT + TTS"]
    end
    Mic["🎙 Player voice"] -->|WebRTC audio| Agent
    Agent -->|WebRTC audio (narration)| Speakers["🔊"]
    Agent -->|"client tool calls<br/>set_scene · set_player · play_sfx<br/>show_options · set_combat_status"| Tools
    Tools --> UI
    Tools --> Audio
```

**Flow:** `@elevenlabs/react`'s `ConversationProvider` opens a WebRTC session to the agent. The player's speech streams up; the agent's narration streams back. When the agent wants to change anything on screen, it emits a client tool call, which the SDK routes to handlers registered with `useConversationClientTool`. Handlers validate the payload, update React state, and trigger audio. Data flows one way: **agent → tools → state → render**. The app never sends game state up — the agent's conversation context *is* the source of truth.

### Client tools (the agent ⇄ UI contract)

| Tool | Parameters | Effect in the browser |
| --- | --- | --- |
| `set_scene` | `scene`: `village` \| `dungeon_entrance` \| `dungeon` \| `combat` \| `victory` | Crossfades backdrop art + ambient loop, clears option chips |
| `set_player` | `name`: string, `player_class`: `warrior` \| `mage` \| `hunter` | Shows the party panel (you + the two companions you didn't pick) |
| `play_sfx` | `effect`: `footsteps` \| `goblins` \| `sword` \| `magic` \| `bow` \| `victory` \| `transition` | Plays a one-shot sound effect |
| `show_options` | `options`: comma-separated string | Renders suggested-action chips |
| `set_combat_status` | `goblins`: 0–5, `player_hp`: 0–100 | Updates goblin sprites and the HP bar |

All handlers validate/clamp inputs and return `"ok"` — bad payloads are logged and ignored rather than crashing the session.

### Project structure

```
agent/                  The "backend": ElevenLabs agent config
  prompt.md               System prompt + first message (paste into the dashboard)
  tools.json              Client tool schemas (recreate in the dashboard)
src/
  App.tsx                 Session lifecycle, mic logic, client tool handlers, layout
  audio.ts                AudioEngine: ambience crossfades, ducking, SFX
  components/             PartyPanel · CombatPanel · OptionChips · MicOrb · StatusPill
  App.css / index.css     All styling (scene layers, HUD, orb states)
public/
  scenes/                 Backdrop art per scene
  audio/                  Ambience loops + SFX
  goblins/                Combat sprites
```

## Setup

### Prerequisites

- Node.js 20+ (or [Bun](https://bun.sh))
- An ElevenLabs account and a configured agent — see [Create your own agent](#create-your-own-elevenlabs-agent) below
- A Chromium-based browser or Firefox with a working microphone

### Run it

```bash
# 1. Install dependencies
npm install          # or: bun install

# 2. Configure your agent id (never commit .env — it's gitignored)
cp .env.example .env # then set VITE_ELEVENLABS_AGENT_ID=<your agent id>

# 3. Start the dev server
npm run dev          # or: bun run dev
```

Open the printed URL (default `http://localhost:5173`), click **Begin**, allow the microphone, and answer the Dungeon Master. Hold **Space** (or the orb) to talk, or switch to open-mic with the toggle in the top bar.

Other commands: `npm run build` (typecheck + production build), `npm run lint` (oxlint), `npm run preview` (serve the build).

## Create your own ElevenLabs agent

The app is just a shell — the game lives in the agent. Here's how to build the same agent (or your own variant) in about ten minutes. Everything you need to paste is in [`agent/`](agent/).

1. **Create the agent.** Sign in at [elevenlabs.io](https://elevenlabs.io), go to **Agents** ([app/agents](https://elevenlabs.io/app/agents)), and create a new blank agent.

2. **Set the prompt.** In the **Agent** tab, paste the system prompt from [`agent/prompt.md`](agent/prompt.md) and set the first message (also in that file). The prompt encodes the story arc, the exact scene/class/SFX vocabularies, and the tool-calling rules — this is effectively the game's source code.

3. **Pick LLM, voice, language.** Any tool-capable model works; prefer a fast one (flash/mini class) since every tool call happens mid-conversation. Pick a voice that suits a narrator, and set output quality/latency to taste.

4. **Add the five client tools.** In the **Tools** section, add a tool of type **Client** for each entry in [`agent/tools.json`](agent/tools.json): `set_scene`, `set_player`, `play_sfx`, `show_options`, `set_combat_status`. Copy the names, parameter names, types, and descriptions exactly — the browser handlers in `src/App.tsx` match on tool name and parameter shape. Leave "wait for response" off (they're fire-and-forget UI updates; the handlers return `"ok"` immediately).

5. **Allow browser connections.** This app connects with only the agent id (no API key in the client, no token server), which requires the agent to accept unauthenticated sessions — in the agent's **Security**/**Advanced** settings, leave authentication **disabled**. Treat the agent id as public-but-quota-bearing: fine for a demo, but for production put a signed-URL/conversation-token endpoint in front (see TECH-SPEC → V2).

6. **Wire it up.** Copy the **Agent ID** from the agent's settings into `.env` as `VITE_ELEVENLABS_AGENT_ID`, restart `npm run dev`, click **Begin**, and talk.

### Adapting it to your own game

Change the story in the prompt freely — the contract with the UI is only the five tool names and their value vocabularies. To add a scene: drop art in `public/scenes/<name>.jpg` and a loop in `public/audio/`, add the id to `SCENES`/`SCENE_MAP` in `src/audio.ts` plus a `.scene-<name>` rule in `App.css`, then mention the new scene id in your prompt. Same pattern for SFX.

## Troubleshooting

- **"Begin" does nothing / status stays Disconnected** — check `VITE_ELEVENLABS_AGENT_ID` is set and the dev server was restarted after editing `.env`; check the browser console for the agent error (commonly: authentication enabled on the agent).
- **Agent talks but the screen never changes** — the client tools aren't registered on the agent, or names/params don't match `agent/tools.json`. Unmatched calls are logged as `unhandled client tool call` in the console.
- **The agent responds to itself in open-mic mode** — use headphones, or stick to push-to-talk.
- **No ambience** — browsers block autoplay until a user gesture; audio starts after you click **Begin**. Placeholder files in `public/audio/` and `public/scenes/` can be replaced with your own under the same names.
- **Testing visuals without burning agent minutes** — in dev, run `dcSetScene('combat')` in the browser console to force any scene.
