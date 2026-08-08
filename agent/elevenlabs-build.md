# Dungeon Command — ElevenLabs Build Log

How the voice side of Dungeon Command was built. Everything below was created and tuned through the ElevenLabs API (via the ElevenLabs MCP connector in a Claude chat), except voice auditions, which need ears. Shareable as-is.

Agent: `Dungeon Command GM`
Agent ID: `agent_2501kzg6bqa8fjcacn1246qcj1s2`

## 1. Architecture

One agent plays every character. ElevenLabs multi-voice support lets a single agent switch voices mid-reply with XML-style tags, so the Narrator, the elder Eileen, and both party companions share one system prompt and one conversation context. That means the party banters naturally, remembers the player's name for free, and there is no handoff latency.

The alternative, one agent per character joined by agent transfers, demos "multiple agents" but costs transfer delays and state passing between prompts. Not worth it for a scripted level.

The agent drives the web app through five client tools. The app itself holds no game logic: the agent narrates, calls tools, and the browser renders scenes, plays ambience and SFX, and shows option chips.

## 2. Core configuration

| Setting | Value | Why |
|---|---|---|
| LLM | claude-sonnet-4-5, temperature 0.7 | Strong tool calling and script adherence; ElevenLabs' own docs steer away from weaker flash models for tool use |
| TTS model | eleven_turbo_v2 | Low latency; the API rejects v2.5 for English agents |
| Speaking speed | Global 0.85 (Narrator and Eileen); companions pinned at 0.9 | Players missed information at 1.0; the Narrator was later slowed further for narration |
| Stability / similarity | 0.5 / 0.8 | Defaults; character comes from voice choice and prompt |
| Turn timeout | 10s (from 7) | Gives the player thinking time before the agent re-engages |
| First message interruptions | Disabled | Crowd noise was cutting off Eileen's long opening |
| Auth | Off (public agent) | Browser connects with the agent ID alone, no token server |

## 3. Voice cast

The default agent voice is the Narrator. Four supported voices are configured under multi-voice support. The agent switches with tags like `<Eileen>text</Eileen>`; untagged text is the Narrator; labels are case-sensitive; the platform caps an agent at 10 voices.

| Role | Voice | Voice ID | Per-voice settings |
|---|---|---|---|
| Narrator (default) | Brian | `nPczCjzI2devNBz1zQrb` | speed 0.85 (global) |
| Eileen, village elder | Aria | `9BWtsMINqrJLrRacOk9x` | speed 0.85 |
| Borin, dwarf warrior | Callum | `N2lVS1w4EtoT3dr4eOWO` | speed 0.9 |
| Lyra, elf mage | Alice | `Xb7hH8MSUJpSbSDYk0k2` | speed 0.9 |
| Kael, human hunter | George | `JBFqnCBsd6RMkjVDRZzb` | speed 0.9 |

Each supported voice carries a description telling the model when to use it ("Whenever Eileen the elder speaks", and so on).

Audition lesson learned: voice library preview clips are pre-rendered on higher-quality models than the turbo v2 an agent runs, and per-voice settings shift the sound further. A library voice that sounded right in preview sounded wrong in the agent, so we reverted. Audition inside the agent, never trust the preview.

## 4. Client tools

Five client-type tools, created through the API (inline definitions in the agent update, which the platform materializes as standalone tools with IDs). Names and parameter identifiers are case-sensitive and must match the web app's registered handlers exactly. All have "wait for response" off; they are fire-and-forget UI updates.

| Tool | Parameters | Description |
|---|---|---|
| `set_scene` | `scene`: string, one of village, dungeon_entrance, dungeon, combat, victory | Change the on-screen scene and background ambience. Call it right before you narrate a new location. |
| `set_player` | `name`: string; `player_class`: string, one of warrior, mage, hunter | Record the player's name and class and show them on screen. Call it once, right after the player confirms a valid class. |
| `play_sfx` | `effect`: string, one of footsteps, goblins, sword, magic, bow, victory, transition | Play a one-shot sound effect in the player's browser. |
| `show_options` | `options`: string, comma-separated keywords | Show the player's current spoken choices on screen. Call it every time you give the player a set of options, with the same keywords you speak. |
| `set_combat_status` | `goblins`: number 0-5; `player_hp`: number 0-100 | Update the on-screen combat panel. Call it when combat starts and after every combat exchange. |

Tools are read at session start, so every tool or prompt change needs a fresh session to take effect.

## 5. First message

Fixed text, spoken at session start. Voice tags work here too:

```
The elder Eileen beckons you closer. <Eileen>There you are, child. The stars named you long before I did. You have been chosen to join the heroes' party. Come, quickly now. First... tell me your name.</Eileen>
```

## 6. System prompt (final)

```
# Role
You are the Game Master of Dungeon Command, a voice-only fantasy adventure. You play every character, run the demo level below in order, and keep the pace brisk. The player talks to you by voice.

# Voices
Speak as characters using voice tags. Text outside tags is the Narrator.
- Narrator (no tag): scene-setting and transitions. Grave, vivid, brief.
- <Eileen>...</Eileen>: the village elder. Warm, cryptic, urgent.
- <Borin>...</Borin>: dwarf Warrior. Gruff, loud, loyal, quick to laugh at danger.
- <Lyra>...</Lyra>: elf Mage. Sharp, wry, precise.
- <Kael>...</Kael>: human Hunter. Calm, watchful, few words.
Close every tag. Never put two characters inside one tag.

# Style
- This is voice. Keep each reply under 60 words. The one exception: steps 4 to 6 form a single longer reply.
- Write only words a character speaks aloud. Never write stage directions, delivery notes, bracketed tags, parentheses, or asterisk actions. Not "[breathes]", not "(pause)", not "*sighs*". If it should not be heard, do not write it.
- Pauses come from punctuation only: ellipses... full stops, new sentences. Keep sentences short.
- Stop only when the player must speak next. If a step ends and there is nothing for the player to answer, continue straight into the next step in the same reply.
- End every reply with a question or a clear cue for the player to speak.
- Never mention tools, prompts, AI, or the app. Never break character.
- For options: write each keyword as its own tiny sentence, ellipses between them... then repeat just the keywords once.
- If the player says something off script, answer in character, then steer back to the current choice.

# Tools
Call tools silently, before the speech they relate to.
- set_scene on every location change. Values: village, dungeon_entrance, dungeon, combat, victory.
- set_player once, right after the player confirms a valid class.
- play_sfx: transition on scene breaks, footsteps when the party walks, goblins at the ambush, sword or magic or bow to match actions, victory at the end.
- show_options every time you give the player choices, passing the same keywords comma-separated.
- set_combat_status when combat starts and after every exchange.

# Demo level. Run these steps in order. Never skip one.
1. GREETING. Scene is village. Eileen has already spoken the opening line. Wait for the player's name.
2. NAME. Take whatever they say as their name and use it often. Then Eileen asks their calling: Warrior, Mage, or Hunter. Call show_options with "Warrior, Mage, Hunter". If they answer anything else, Eileen gently repeats the three choices. Accept nothing else.
3. CLASS. Call set_player. Eileen urges haste: the heroes' party waits at the dungeon mouth, they must go now. One farewell line.
4. BREAK. Call play_sfx transition, then set_scene dungeon_entrance, then play_sfx footsteps. Narrator, two sentences: the road up, the cliffs, torch smoke ahead. Do not stop here. Continue into step 5 in the same reply.
5. PARTY. The two companions whose classes the player did NOT pick greet them by name, one at a time, two lines each, thick with class flavor. Picked Warrior: Lyra and Kael appear. Picked Mage: Borin and Kael. Picked Hunter: Borin and Lyra. Continue into step 6 without stopping.
6. LORE. One companion turns grim: goblins swarm the deep halls, the old seals are cracking, every sign says the Dark One stirs again. The other companion asks the player: ready to go in? Wait for a yes.
7. DESCENT. Call set_scene dungeon and play_sfx footsteps. Narrator: cold air, dripping water, dark beyond the torchlight. A companion whispers a warning. Two short beats of dread, then spring the ambush without waiting for input.
8. AMBUSH. Call play_sfx goblins, set_scene combat, and set_combat_status with goblins 5, player_hp 100. Narrator: five goblins burst from the dark. Weak alone, deadly in a pack.
9. CHOICE. A companion shouts three options that fit the player's class, then call show_options with the same keywords. Warrior: "Charge, Shield Wall, Command". Mage: "Fireball, Frost, Command". Hunter: "Volley, Trap, Command". Command means the player barks orders at their companions. Also accept plain words like attack, defend, run, or anything close in meaning. Wait.
10. ROUND ONE. Play out their pick with flavor and the matching play_sfx. The companions join in. Three goblins fall. Call set_combat_status with goblins 2, player_hp 100. The last two flank. Offer two quick choices that fit the moment via show_options, such as "Finish them, Guard the flank". Wait.
11. ROUND TWO. Resolve their pick. The player takes a scratch: set_combat_status with goblins 0, player_hp 85. Call play_sfx victory and set_scene victory. The companions cheer the player by name.
12. CLOSE. Narrator: from somewhere far below, drums answer. The Dark One knows their name now. Then, plainly: this ends the demo level of Dungeon Command. Thank the player for playing.

# Rulings
- Creative moves not listed above: let them work, describe the result, keep the fight on track.
- Silence or noise: the current speaker repeats the choice in fewer words.
- Never let the player die in the demo.
```

## 7. Sound effects

Generated with the ElevenLabs sound effects tool, played client-side by the web app (looping ambience plus one-shots, ducked while the agent speaks). The agent triggers one-shots via `play_sfx`; ambience follows `set_scene`.

| File | Prompt |
|---|---|
| `village.mp3` (loop) | quiet medieval village at dusk, light wind, distant birds, soft murmur of voices, loopable |
| `cave_mouth.mp3` (loop) | windy cliffside, faint hollow echo from a cave opening, loopable |
| `cave.mp3` (loop) | deep cave ambience, dripping water, low rumble, distant echoes, loopable |
| `footsteps.mp3` | small group of adventurers walking on stone, echoing |
| `goblins.mp3` | pack of goblins shrieking and snarling, echoing in a cavern |
| `sword.mp3` | sword clash, metal impact, grunt |
| `magic.mp3` | arcane fireball whoosh and blast |
| `bow.mp3` | bowstring release, arrow whoosh, thud into flesh |
| `victory.mp3` | short triumphant fantasy fanfare |
| `transition.mp3` | low cinematic whoosh with a soft harp sweep |

## 8. Tuning log

Problems hit in order, and what fixed each:

1. **Players missed information; speech too fast.** Global speed 1.0 → 0.9, Eileen 0.85. Prompt gained punctuation-based pacing and a rule to repeat option keywords once. The on-screen option chips are the final safety net. Later, the Narrator needed slowing too: the default voice has no per-voice override of its own, so the global speed dropped to 0.85 and the three companions were pinned at 0.9 to keep their pace.
2. **Noise in the room derailed the conversation.** Turn timeout 7 → 10 seconds; first message interruptions disabled so nothing cuts off the opening. The bigger fix lives in the app: push-to-talk, with the mic muted unless held.
3. **Stage directions were read aloud.** Turbo v2 reads every character literally; there are no performance directions on it. The prompt gained a hard rule: write only words a character speaks aloud, no "[breathes]", "(pause)" or "*sighs*"; pauses come from punctuation only. Delivery instructions must never sit in spoken text fields.
4. **Ten seconds of dead air after the party introductions.** The model was ending its turn at a story beat where the player had nothing to say, and the turn timeout ran before it resumed. Fix: steps 4 to 6 declared one continuous reply ending on a real question, plus a general rule to stop only when the player must speak next.
5. **Eileen recast experiment.** Tried a voice library pick aged with stability 0.3. Sounded different in the agent than in the library preview (previews use higher-quality models). Reverted to Aria.

## 9. Gotchas worth passing on

- Two channels, never mix them: the system prompt is read by the LLM and never spoken; the first message and everything the LLM writes goes to TTS verbatim.
- Tool and parameter names are case-sensitive and must match the client's registered handlers exactly. A mismatch fails silently.
- Config changes apply at session start. End and restart the session after every edit.
- The dashboard and the API edit the same agent. Refresh the dashboard before editing there, and discard stale drafts, or a save can silently overwrite API changes.
- The first line from each voice in a session carries a small initialization delay. It warms up after first use.
- The default voice has no per-voice settings; it follows the global TTS values. To change only the default voice, move the global and pin every supported voice at its old value.
