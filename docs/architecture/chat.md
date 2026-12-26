# Chat and activity

## Chat

**Chat** (`src/extensions/chat/`) owns the bottom of the screen: pi's editor, with full borders, and one line below, with null in miniature on their left. It relies on pi internals (`findContainer()`, `tui.children`), so check it when updating pi.

- Opening qode without a conversation starts in the **cover** (`ChatStatus` `cover`): only the top bar and the start card with "Press Enter to start creating". The editor and footer draw the same number of blank rows, so nothing moves when they appear, and what pi writes on startup (context, skills, warnings) is hidden until then, since it would scroll the card away. The editor keeps the focus. Enter opens the chat (`opening`: null glides from the card, `src/shared/null/travel.ts`; then `open`); any other key opens it and goes on to do its job, except quitting, suspending, Esc, the mouse and terminal replies (`effectOf()`). A message sent from elsewhere (`qode "question"`) also opens it. There is no cover with messages (`-c`), with text already typed, or on `/new`, `/clear`, `/resume` and `/reload`.
- It tells its state on `pi.events` (`CHAT_EVENT`) and hides the miniature while null is elsewhere (`NULL_EVENT`: whoever moves null, the welcome or a lesson, says where it is), so null is never on screen twice.
- `zone.ts` indents the lines of the editor's container and of what is below it, and writes the miniature in that gap: three rows by the editor and one by the footer. It is part of those lines, not an overlay, so it covers nothing and menus are drawn over it. Below 60 columns there is no miniature. Mouse events are shifted by the same amount.
- The miniature is the original sprite at half size, one dot per two pixels, in octants (2×4 square dots per cell, Unicode 16; `src/shared/dots.ts`), or the same dots in braille for terminals not known to draw octants (`strokeOf()`). `src/shared/null/size.ts` computes it, and every size between it and the full mascot, from `SPRITE`: a dot is filled if the sprite covers 40% of it, which keeps the eyes at every size. `tests/shared/null/size.test.ts` holds the approved miniature.
- When null travels between the miniature and its full size (from the card, and on leaving and returning in the welcome and the lessons) it grows or shrinks along the way (`onTheWay()`, `drawPose()` in `motion.ts`): slow start and end, placed by dots instead of cells, at 60 frames per second (`TRAVEL_FRAME`), and the last size is the miniature itself, so nothing jumps on arrival.
- `box.ts` renders each editor 4 columns narrower and closes its sides, using pi's own top and bottom rules, which carry the working indicator and the "↑ 3 more" notices. Suggestions stay below the box. An editor of another extension that does not draw those rules is left as is. `border.ts` keeps `borderColor` fixed, in the color of pi's default thinking level (`medium`), whatever level pi sets, and only changes it in bash mode: the level's color belongs to the top bar alone. It also makes the border look thinner by dimming it (SGR 2), except for colors that are already soft (those of the `off` and `minimal` levels) and in `qode-theme-light` (`dimsBorder()`), where dimming washes it out against the light background.
- `chat` must go after `panels` in `cli.ts`, because it draws outside what that one does with the container, and before the extensions that read keys, because in the cover it must see them first.
- `footer.ts` replaces pi's footer, or the one another extension sets (qode's extensions run after the user's), because the top bar already shows the folder, branch, context, cost and model. The line only has what extensions set with `setStatus()`, and stays when empty, for null's last row. It also draws pi's own top border when another extension writes the folder in it, as Omarchy's does; anything else there is kept.
- It publishes the zones `editor` and `null` with their real position.

## Activity

**Activity** (`src/extensions/activity/`) says what the agent is doing, in place of pi's "Working", with five states (`src/shared/activity.ts`): thinking (also answering and planning), exploring (`read`, `grep`, `find`, `ls`), building (`write`, `edit`), running (`bash`) and connecting (subagents, MCP and any other tool). Assign a new tool in `BY_TOOL` (`tracking.ts`).

- `Tracking` takes the tool from the call the model is still writing, since that is where a long `write` spends its time, and shows each state for at least `MINIMUM`, so that a read of a few milliseconds is seen; a tool that started and ended meanwhile is shown next.
- It tells the state on `pi.events` (`ACTIVITY_EVENT`) and `chat` draws null doing it (`src/shared/null/poses.ts`): a thought bubble, a magnifying glass, a pickaxe, a keyboard or a plug. They are the user's drawings at half size, like the miniature. The body is always computed from `SPRITE` (only the feet, a squinting eye and where the eyes look change) and moves whole with what it does, one dot at most (`dx`, `dy` of each `FrameImage`): it floats while thinking, leans after the glass, drops with the pickaxe, sways between two keys and shakes with the sparks. Body and eyes move by whole dots so they keep their shape. The objects are dot maps, moved just enough to fit in null's four rows, so nothing is added above the chat. `#` is null and `O` the object, in the theme's `text`; a cell has one color, so a shared one takes that of whoever fills more of it.
- `animation.ts` opens `OBJECT_WIDTH` columns for the object, one at a time, and closes them at the end. null goes back to its still miniature while the agent asks something or null is elsewhere, and the object is not drawn if it would leave the chat narrower than its minimum (`objectFits()`).

## Prompt history

**History** (`src/extensions/history/`) fills pi's editor, on `session_start`, with the prompts of the project's saved sessions, so that ↑ works in a new session too. Pi only adds those sent by the running process and those of a resumed session.

- It is read from the session files (`prompts.ts`), the newest first and only until there are enough: no file of its own. So a `/command` typed in an earlier run is not recalled, since pi does not save it as a message. A skill's message is turned back into its `/skill:name`.
- It relies on pi adding a resumed session's prompts after `session_start`, and on `addToHistory()` moving a repeated one to the latest: check both when updating pi.
- The editor keeps its history across `/new` and `/reload`, so each one is filled once per folder.

## Sounds

**Sounds** (`src/extensions/sounds/`) plays a chime when the user is wanted: a permission (`PERMISSION_EVENT`), another question of the agent (`ASK_EVENT`, `src/shared/ask.ts`, told by whoever asks it: `ask_user`, the plan's approval and the workflow's questions) and the end of a run that was not aborted (`agent_settled`). A new question for the user must tell `ASK_EVENT`.

- The two WAV files are computed (`chimes.ts`) and written to `qode-sounds/` in pi's agent directory. They are played with the system's player (`player.ts`); over SSH, or if none works, the terminal's bell.
- Questions the user opens from a command or the help do not sound, and neither does `-p` or RPC.
- On or off is `sound` in `qode.json`, changed with `/qode:sound`.

## Voice

**Voice** (`src/extensions/voice/`) is Alt+M (`VOICE_KEY`) or `/qode:voice`: it records, and on the second press transcribes and writes the text at the cursor, never sending it. Everything runs on the computer.

- The recorder writes raw 16 kHz mono samples to its output (`recorder.ts`), so there is no file until it ends and one WAV header (`src/shared/wav.ts`) serves every recorder. A new one must do the same.
- The transcriber is the first ready of Voxtype, whisper.cpp (needs `voiceModel` in `qode.json`) and openai-whisper (`transcriber.ts`). Voxtype prints what it does before the text: check `voxtypeText()` when it updates.
- A silent recording is not transcribed, because whisper makes up words from silence.
- While recording, a widget above the chat shows the time and the keys, and Esc cancels instead of reaching the agent.
- Windows has no recorder that works without naming the device, so it is not offered there.

## Images

**Images** (`src/extensions/images/`) attaches the images pasted in the chat. Pi saves the clipboard's image in a temporary file and writes its path with the editor's `insertTextAtCursor()`; the extension wraps it and writes `[Image 1]` instead (`markers.ts`), except in a `!` command, which needs the path. On `input` it reads the files the message names and sends them with it; pi resizes them.

- While the message names them, a widget above the chat shows their thumbnails (`preview.ts`). On kitty they are images placed with Unicode placeholders (`src/shared/kitty.ts`), not pi's `Image`: pi does not composite overlays over its image lines, so the side panels would break. Other terminals get the number and size.
- It relies on the name pi gives the file (`pi-clipboard-<uuid>`): check it when updating pi. If it changes, the path is written as in pi, and the model opens it with `read`.
- The model is also told the paths, in a hidden message, so that it can use the file (copy it into the project, for example). One that cannot see images gets the path in the text, and the user a warning.
- Numbers are not repeated in a session, and the marks last as long as it does, so a message recalled with ↑ sends its image again. Backspace deletes a whole mark, sending pi's editor as many as it has characters.
