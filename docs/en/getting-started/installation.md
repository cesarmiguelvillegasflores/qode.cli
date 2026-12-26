[Documentation](../../README.md) › Getting started · [Español](../../es/primeros-pasos/instalacion.md)

# Installation

## Requirements

- [Node.js](https://nodejs.org/) **22.19 or newer** (24 LTS or newer recommended). Node runs qode.cli's TypeScript directly: there is nothing to build.
- [git](https://git-scm.com/).
- An account with a model provider supported by pi: an Anthropic (Claude) or ChatGPT subscription, an API key (Anthropic, OpenAI, Gemini, OpenRouter…), or a local or OpenAI-compatible endpoint.
- On Windows, [Git for Windows](https://git-scm.com/download/win): the agent runs its commands in Git Bash.

The side panels need a terminal of at least 114 columns and 21 rows. In a smaller one, qode.cli works without them.

## Install

```bash
git clone https://github.com/cesarmiguelvillegasflores/qode.cli.git
cd qode.cli
npm install --omit=dev
npm link
```

`npm link` makes the `qode` command available everywhere. If you prefer not to link it, run `node src/cli.ts` from that folder.

npm may warn that `protobufjs` has an install script that was not run; qode.cli does not need it.

## Update

From the folder where you cloned it:

```bash
git pull
npm install --omit=dev
```

## Use a specific version

Every [release](../project/releases.md) has a tag:

```bash
git fetch --tags
git checkout v0.5.0
npm install --omit=dev
```

`git checkout main` takes you back to the latest version.

## Uninstall

Remove the command and then delete the folder:

```bash
npm unlink -g qode.cli
```

Your sessions and configuration stay in [pi's agent directory](configuration.md).

---

[First steps](first-steps.md) →
