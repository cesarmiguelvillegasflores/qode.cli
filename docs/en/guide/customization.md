[Documentation](../../README.md) › Guide · [Español](../../es/guia/personalizacion.md)

# Customization

## Themes

`/theme` opens the list, with live preview, and `/theme name` changes it directly:

- **qode.cli's own**: Qode Theme Dark and Qode Theme Light.
- **Known palettes**: Catppuccin (Latte, Frappé, Macchiato, Mocha), Dracula, Everforest, Gruvbox, Kanagawa, Nord, One Dark, Rosé Pine and Tokyo Night.
- **`system`**: follows your terminal's colors, with its background and transparency. The screenshots of this documentation use it.

## Language

`/language en` or `/language es` changes qode.cli's own text. By default it follows your system's language. pi's menus and notices stay in English.

## Sounds

qode.cli sounds when the agent asks for a permission or asks you something (two rising notes) and when it finishes (two falling ones), so you can look elsewhere meanwhile. `/qode:sound` turns them off and on again.

They use your system's player (PipeWire, PulseAudio or ALSA on Linux, the built-in one on macOS and Windows). Over SSH, or without a player, your terminal's bell rings.

## Voice dictation

`Alt+M` or `/qode:voice` starts recording; press it again and what you said is written in the chat, so you can read it before sending it. `Esc` cancels, and a recording ends by itself after two minutes.

It runs on your computer: no audio is sent anywhere. It needs a program to record and another to transcribe, and if one is missing qode.cli tells you how to install it:

| System | To record | To transcribe (any of them) |
|---|---|---|
| Linux | `parecord` (PulseAudio or PipeWire) or `arecord` (ALSA) | [Voxtype](https://voxtype.io) (on Omarchy, `omarchy-install-dictation-voxtype`; elsewhere, install it and run `voxtype setup --download`), `pipx install openai-whisper`, or whisper.cpp |
| macOS | `brew install sox` | `pipx install openai-whisper`, or whisper.cpp |

whisper.cpp does not come with a model: download a ggml one and put its path in `~/.pi/agent/qode.json` as `"voiceModel"`. The language is Voxtype's own setting; the others detect it.

On Windows it is not available yet: its own `Win+H` dictates into any window.

## Thinking level

`Shift+↑` and `Shift+↓` change how much the model thinks before answering, among the levels it supports. More thinking takes longer and costs more.

## pi's settings

`/settings` opens the rest of the options, which are pi's.

---

← [Processes and tasks](processes-and-tasks.md) · [Keyboard shortcuts](../reference/shortcuts.md) →
