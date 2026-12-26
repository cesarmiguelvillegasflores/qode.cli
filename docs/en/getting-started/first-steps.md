[Documentation](../../README.md) › Getting started · [Español](../../es/primeros-pasos/primer-uso.md)

# First steps

Open qode.cli in the folder of the project you want to work on:

```bash
cd ~/my-project
qode
```

![The start screen, with the logo, the version, the folder and the main shortcuts](../../../assets/screenshots/startup.webp)

## The first time

1. **Press Enter** to open the chat. null, qode.cli's pet, explains the screen: Enter goes on and `Esc` skips it. `/welcome` shows it again.
2. **Connect a provider** with `/login`, with a subscription or an API key. You can also set `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`… before starting.
3. **Choose the model** with `/model`.
4. **Type what you need** and press Enter.

![An empty session, with the chat, null beside it and the side panels](../../../assets/screenshots/new-session.webp)

## What happens next

The agent reads your project, and asks you before editing a file or running a command. You decide each time, or you give it more freedom with the [modes](../guide/modes-and-permissions.md).

When it finishes, press `Ctrl+R` to [review what changed](../guide/changes.md).

## If you get lost

- `Ctrl+H`: null teaches you a topic, or answers a question.
- `Ctrl+P`: every command, searchable.
- `Ctrl+K`: every shortcut, searchable.

---

← [Installation](installation.md) · [Configuration and data](configuration.md) →
