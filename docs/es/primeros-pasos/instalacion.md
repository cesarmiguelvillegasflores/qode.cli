[Documentación](../../README.es.md) › Primeros pasos · [English](../../en/getting-started/installation.md)

# Instalación

## Requisitos

- [Node.js](https://nodejs.org/) **22.19 o posterior** (se recomienda 24 LTS o posterior).
- [git](https://git-scm.com/).
- Una cuenta con un proveedor de modelos compatible con pi: una suscripción de Anthropic (Claude) o ChatGPT, una clave de API (Anthropic, OpenAI, Gemini, OpenRouter…), o un servidor local o compatible con OpenAI.
- En Windows, [Git for Windows](https://git-scm.com/download/win): el agente ejecuta sus comandos en Git Bash.

Los paneles laterales necesitan una terminal de al menos 114 columnas y 21 filas. En una más pequeña, qode.cli funciona sin ellos.

## Instalar

```bash
npm install -g qode.cli
```

El comando `qode` queda disponible en cualquier carpeta. Es posible que npm avise de que alguna dependencia tiene un script de instalación que no se ejecutó; qode.cli no lo necesita.

## Actualizar

```bash
npm install -g qode.cli@latest
```

## Usar una versión concreta

Cada [versión](../proyecto/versiones.md) se puede instalar por su número:

```bash
npm install -g qode.cli@0.6.0
```

## Desinstalar

```bash
npm uninstall -g qode.cli
```

Tus sesiones y tu configuración quedan en la [carpeta del agente de pi](configuracion.md).

## Desde el repositorio

Para tener el código a mano, o para cambiarlo, clónalo. Node ejecuta directamente su TypeScript: no hay nada que compilar.

```bash
git clone https://github.com/cesarmiguelvillegasflores/qode.cli.git
cd qode.cli
npm install --omit=dev
npm link
```

Para actualizarlo, ejecuta `git pull` y `npm install --omit=dev` en esa carpeta. Para quitar el comando, `npm unlink -g qode.cli`, y después borra la carpeta.

---

[Primer uso](primer-uso.md) →
