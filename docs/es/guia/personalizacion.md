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

## Nivel de razonamiento

`Shift+↑` y `Shift+↓` cambian cuánto piensa el modelo antes de responder, entre los niveles que admite. Pensar más tarda más y cuesta más.

## Los ajustes de pi

`/settings` abre el resto de las opciones, que son de pi.

---

← [Procesos y tareas](procesos-y-tareas.md) · [Atajos de teclado](../referencia/atajos.md) →
