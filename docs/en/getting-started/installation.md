[Documentation](../../README.md) › Getting started · [Español](../../es/primeros-pasos/instalacion.md)

# Installation

## Requirements

- [Node.js](https://nodejs.org/) **22.19 or newer** (24 LTS or newer recommended).
- [git](https://git-scm.com/).
- An account with a model provider supported by pi: an Anthropic (Claude) or ChatGPT subscription, an API key (Anthropic, OpenAI, Gemini, OpenRouter…), or a local or OpenAI-compatible endpoint.
- On Windows, [Git for Windows](https://git-scm.com/download/win): the agent runs its commands in Git Bash.

The side panels need a terminal of at least 114 columns and 21 rows. In a smaller one, qode.cli works without them.

## Install

```bash
npm install -g qode.cli
```

The `qode` command is then available everywhere. npm may warn that some dependency has an install script that was not run; qode.cli does not need it.

## Update

```bash
npm install -g qode.cli@latest
```

## Use a specific version

Every [release](../project/releases.md) can be installed by its number:

```bash
npm install -g qode.cli@0.6.0
```

## Uninstall

```bash
npm uninstall -g qode.cli
```

Your sessions and configuration stay in [pi's agent directory](configuration.md).

## From the repository

To have the code at hand, or to change it, clone it instead. Node runs its TypeScript directly: there is nothing to build.

```bash
git clone https://github.com/cesarmiguelvillegasflores/qode.cli.git
cd qode.cli
npm install --omit=dev
npm link
```

To update it, run `git pull` and `npm install --omit=dev` in that folder. To remove the command, `npm unlink -g qode.cli`, and then delete the folder.

---

[First steps](first-steps.md) →
