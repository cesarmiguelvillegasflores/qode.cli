[Documentación](../../README.es.md) › Aprende · [English](../../en/learn/extensions.md)

# Extensiones y paquetes

qode.cli está hecho sobre [pi](https://pi.dev), así que se le puede añadir lo que se hace para pi.

| Palabra | Qué es |
|---|---|
| **Extensión** | Un programa (TypeScript) que cambia o amplía el agente: un comando, un atajo, una herramienta, un panel |
| **Paquete** | Lo que se instala y se comparte: puede traer juntas extensiones, skills, plantillas y temas. Es lo que otros agentes llaman plugin |
| **Plantilla de prompt** | Un archivo Markdown cuyo nombre se vuelve un comando |
| **Tema** | Los colores |

El propio qode.cli es pi más sus extensiones.

## Antes de instalar

Una extensión corre con acceso total a tu equipo, fuera de los modos y permisos. Instala solo lo que sea de confianza, y mira antes su código o su autor. Además, una extensión hecha para pi puede no encajar con las pantallas de qode.cli.

## Instalar una

Se encuentran en la [galería de paquetes de pi](https://pi.dev/packages) o en npm, buscando `pi-package`.

- **Desde la pantalla:** `/qode:plugins` muestra los tuyos y, debajo, los paquetes más descargados de npm y una búsqueda. **No están revisados.** «Instalar desde npm, git o una carpeta» admite cualquier otra fuente.
- **Desde una terminal:**

```bash
qode install npm:@autor/paquete           # desde npm
qode install git:github.com/autor/repo    # desde git
qode install ./mi-carpeta                 # desde tu equipo
```

Añade `-l` para instalarlo solo en el proyecto. Para probar uno sin instalarlo: `qode -e npm:@autor/paquete`.

Después escribe `/reload`. Eso también reinicia los permisos que diste para la sesión.

## Ver, apagar y quitar

`/qode:plugins` lista tus paquetes y extensiones, con los mismos nombres que el panel de estado: las de una misma carpeta, como las de Omarchy, son un solo plugin, que apagas entero o por partes; elige uno para apagarlo o quitarlo. Desde una terminal: `qode list`, `qode remove <fuente>`, `qode update --extensions` y `qode config`, que enciende y apaga piezas sueltas de un paquete.

## Escribir la tuya

Pon un archivo `.ts` en `~/.pi/agent/extensions/` (todos tus proyectos) o en `.pi/extensions/` (un proyecto):

```ts
export default function (pi) {
    pi.registerCommand("hola", {
        description: "Saludar",
        handler: async (_args, ctx) => ctx.ui.notify("¡Hola!", "info"),
    });
}
```

`/reload` y escribe `/hola`. También puedes pedirle al agente que la escriba: pi trae su documentación y ejemplos, y el modelo puede leerlos.
