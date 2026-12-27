[Documentación](../../README.es.md) › Guía · [English](../../en/guide/customization.md)

# Personalización

## Temas

`/theme` abre la lista, con vista previa al momento, y `/theme nombre` lo cambia directamente:

- **Los de qode.cli**: Qode Theme Dark y Qode Theme Light.
- **Paletas conocidas**: Catppuccin (Latte, Frappé, Macchiato, Mocha), Dracula, Everforest, Gruvbox, Kanagawa, Nord, One Dark, Rosé Pine y Tokyo Night.
- **`system`**: sigue los colores de tu terminal, con su fondo y su transparencia. Las capturas de esta documentación lo usan.

## Idioma

`/language en` o `/language es` cambia los textos propios de qode.cli. Por defecto usa el idioma de tu sistema. Los menús y avisos de pi siguen en inglés.

## Sonidos

qode.cli suena cuando el agente pide un permiso o te pregunta algo (dos notas que suben) y cuando termina (dos que bajan), para que puedas mirar otra cosa mientras tanto. `/qode:sound` los desactiva y los vuelve a activar.

Usan el reproductor de tu sistema (PipeWire, PulseAudio o ALSA en Linux, el propio en macOS y Windows). Por SSH, o sin reproductor, suena la campana de tu terminal.

## Dictado por voz

`Alt+M` o `/qode:voice` empiezan a grabar; vuelve a pulsarlo y lo que dijiste se escribe en el chat, para que lo leas antes de enviarlo. `Esc` cancela, y una grabación termina sola a los dos minutos.

Funciona en tu equipo: el audio no se envía a ningún sitio. Necesita un programa para grabar y otro para transcribir, y si falta alguno qode.cli te dice cómo instalarlo:

| Sistema | Para grabar | Para transcribir (cualquiera) |
|---|---|---|
| Linux | `parecord` (PulseAudio o PipeWire) o `arecord` (ALSA) | [Voxtype](https://voxtype.io) (en Omarchy, `omarchy-install-dictation-voxtype`; en otros, instálalo y ejecuta `voxtype setup --download`), `pipx install openai-whisper`, o whisper.cpp |
| macOS | `brew install sox` | `pipx install openai-whisper`, o whisper.cpp |

whisper.cpp no trae modelo: descarga uno ggml y pon su ruta en `~/.pi/agent/qode.json` como `"voiceModel"`. El idioma es un ajuste propio de Voxtype; los demás lo detectan.

En Windows todavía no está disponible: su propio `Win+H` dicta en cualquier ventana.

## Nivel de razonamiento

`Shift+↑` y `Shift+↓` cambian cuánto piensa el modelo antes de responder, entre los niveles que admite. Pensar más tarda más y cuesta más.

## Los ajustes de pi

`/settings` abre el resto de las opciones, que son de pi.

---

← [Procesos y tareas](procesos-y-tareas.md) · [Atajos de teclado](../referencia/atajos.md) →
