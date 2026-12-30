[Documentación](../../README.es.md) › Aprende · [English](../../en/learn/skills.md)

# Skills

Una skill es una carpeta con instrucciones para un tipo de trabajo: cómo escribe tu equipo los mensajes de commit, cómo llenar un informe, cómo desplegar tu proyecto. El modelo solo ve su nombre y descripción hasta que una tarea la necesita, así que tener muchas gasta poco contexto.

## Usar una

El modelo carga una skill solo cuando tu pedido coincide con su descripción. Para forzarla, escribe `/skill:nombre` seguido de tu pedido.

## Ver las tuyas

`/qode:skills` (o `Alt+E`) muestra tus skills y, debajo, las que puedes instalar. Elige una de las tuyas para leerla, apagarla o quitarla.

## Instalar una

Las skills vienen como una carpeta, un repositorio de git o un paquete de npm. Lee lo que instalas: una skill puede decirle al modelo que ejecute programas.

- **Desde la pantalla:** `/qode:skills` lista las skills de Anthropic (PDF, Word, hojas de cálculo, presentaciones, diseño…) y «Buscar en skills.sh» encuentra más: detente en un resultado y su `SKILL.md` aparece a la derecha, sin descargar la skill (`→` para leerlo). Pulsa `Enter`: se descarga solo la carpeta de esa skill, con `git` y sin ejecutar nada, y ves sus instrucciones, archivos y licencia antes de instalarla. **Las de una búsqueda no están revisadas.**
- **Varias a la vez:** «Instalar desde npm, git o una carpeta», con una fuente como `git:github.com/autor/skills`.
- **Desde una terminal:** `qode install git:github.com/anthropics/skills`.
- **A mano:** copia la carpeta de la skill a `~/.pi/agent/skills/` (todos tus proyectos) o a `.agents/skills/` (un proyecto).

Después escribe `/reload`.

Dónde encontrarlas: [skills.sh](https://skills.sh), las [skills de Anthropic](https://github.com/anthropics/skills) y la [galería de paquetes de pi](https://pi.dev/packages).

## Crear una

qode.cli trae **skill-creator**, la skill de Anthropic para crear skills. Pídela con tus palabras, «crea una skill para escribir las notas de mis versiones», o elige «Crear una skill» en `/qode:skills`. Te pregunta lo que necesita y escribe los archivos.

## Las partes de una skill

```text
notas-de-version/           la carpeta, con el nombre de la skill
├── SKILL.md                el único archivo obligatorio
├── scripts/                programas que puede ejecutar (opcional)
├── references/             documentos que se leen solo si hacen falta (opcional)
└── assets/                 plantillas, imágenes… usadas en el resultado (opcional)
```

`SKILL.md` tiene dos partes. Primero un encabezado entre líneas `---`:

```markdown
---
name: notas-de-version
description: Escribe las notas de una versión a partir de los commits. Úsala cuando el usuario pida notas de versión, un changelog o qué cambió en una versión.
---
```

| Campo | Qué escribir |
|---|---|
| `name` | Letras minúsculas, números y guiones, hasta 64 caracteres. Es también el `/skill:nombre` |
| `description` | Hasta 1024 caracteres: **qué hace y cuándo usarla**. Es todo lo que ve el modelo para decidir, así que nombra las palabras que usarías |
| `license`, `compatibility`, `metadata` | Opcionales |
| `disable-model-invocation` | `true` para usarla solo con `/skill:nombre` |

Los nombres de los campos van en inglés; lo que escribes en ellos puede ir en tu idioma.

Después las instrucciones, en Markdown normal:

```markdown
# Notas de versión

1. Lista los commits desde la última etiqueta.
2. Agrúpalos: nuevo, arreglado, cambiado.
3. Escríbelos para quien usa el programa, no para quien lo hizo.

Lee `references/estilo.md` antes de escribir.
```

## Consejos

- Da los pasos y por qué importan; un modelo sigue mejor una razón que una orden.
- Deja `SKILL.md` corto (menos de 500 líneas) y lleva lo largo a `references/`.
- Nombra sus archivos con rutas relativas a la carpeta.
- Una skill de un proyecto solo se carga después de confiar en el proyecto (`/trust`).
- Escribirla en inglés gasta algo menos de contexto; en español funciona igual.
