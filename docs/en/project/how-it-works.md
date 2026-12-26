[Documentation](../../README.md) › The project · [Español](../../es/proyecto/como-funciona.md)

# How it works

## Agent or harness?

Both, depending on where you look from:

- **To use it, it is a coding agent**: you describe what you need, and it investigates, proposes and changes your code.
- **Inside, it is a harness**: the program around an AI model that gives it tools, permissions, modes, sessions and an interface. You bring the model.

## On top of pi

qode.cli is built on [pi](https://github.com/earendil-works/pi), which provides the agent loop, model access, tools, sessions and the base of the interface. It is not a fork: it opens pi with its own set of extensions on top, so pi's options, subcommands and commands also work.

```mermaid
flowchart TD
    U[You] --> I[pi's interface]
    I --> B[pi's agent loop]
    B --> M[AI model]
    B --> P{qode.cli's permissions}
    P -->|allowed| H[Tools: read, edit, bash…]
    P -->|asks| U
    E[qode.cli's extensions] -.-> I
```

## The code

| Folder | What it holds |
|---|---|
| `src/cli.ts` | Reads the arguments and opens pi with the extensions |
| `src/extensiones/` | One folder per feature, which does not import the others |
| `src/comun/` | What several extensions share |
| `reglas/`, `skills/` | How the model is told to work, in Markdown ([workflow](../guide/workflow.md)) |
| `pruebas/` | The tests, with the same folders |

Node runs the TypeScript directly, with no build step.

To change the code, start with the [contributing guide](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/CONTRIBUTING.md). The [technical notes](https://github.com/cesarmiguelvillegasflores/qode.cli/tree/dev/docs/arquitectura) explain each part from the inside, and the [decisions](https://github.com/cesarmiguelvillegasflores/qode.cli/tree/dev/docs/adr) (in Spanish), why it is this way.

---

← [Command line](../reference/command-line.md) · [Releases](releases.md) →
