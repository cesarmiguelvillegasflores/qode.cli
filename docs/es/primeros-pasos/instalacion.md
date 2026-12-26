[Documentación](../../README.es.md) › Primeros pasos · [English](../../en/getting-started/installation.md)

# Instalación

## Requisitos

- [Node.js](https://nodejs.org/) **22.19 o posterior** (se recomienda 24 LTS o posterior). Node ejecuta directamente el TypeScript de qode.cli: no hay nada que compilar.
- [git](https://git-scm.com/).
- Una cuenta con un proveedor de modelos compatible con pi: una suscripción de Anthropic (Claude) o ChatGPT, una clave de API (Anthropic, OpenAI, Gemini, OpenRouter…), o un servidor local o compatible con OpenAI.
- En Windows, [Git for Windows](https://git-scm.com/download/win): el agente ejecuta sus comandos en Git Bash.

Los paneles laterales necesitan una terminal de al menos 114 columnas y 21 filas. En una más pequeña, qode.cli funciona sin ellos.

## Instalar

```bash
git clone https://github.com/cesarmiguelvillegasflores/qode.cli.git
cd qode.cli
npm install --omit=dev
npm link
```

`npm link` deja el comando `qode` disponible en cualquier carpeta. Si prefieres no enlazarlo, ejecuta `node src/cli.ts` desde esa carpeta.

Es posible que npm avise de que `protobufjs` tiene un script de instalación que no se ejecutó; qode.cli no lo necesita.

## Actualizar

Desde la carpeta en la que lo clonaste:

```bash
git pull
npm install --omit=dev
```

## Usar una versión concreta

Cada [versión](../proyecto/versiones.md) tiene su etiqueta:

```bash
git fetch --tags
git checkout v0.5.0
npm install --omit=dev
```

Con `git checkout main` vuelves a la última.

## Desinstalar

Quita el comando y después borra la carpeta:

```bash
npm unlink -g qode.cli
```

Tus sesiones y tu configuración se quedan en la [carpeta del agente de pi](configuracion.md).

---

[Primer uso](primer-uso.md) →
