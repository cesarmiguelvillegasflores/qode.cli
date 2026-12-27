[Documentación](../../README.es.md) › Guía · [English](../../en/guide/changes.md)

# Revisar los cambios

`Ctrl+R` o `/qode:changes` abre, a pantalla completa, los archivos sin confirmar en git, los haya cambiado quien los haya cambiado, junto al archivo elegido entero.

![La vista de cambios: la lista de archivos a la izquierda y el elegido, con lo agregado y lo eliminado, a la derecha](../../../assets/screenshots/changes.webp)

Los archivos van agrupados por worktree (rama y carpeta). Si la carpeta no tiene un repositorio de git, qode.cli te ofrece [crearlo](flujo-de-trabajo.md#el-git-de-tu-proyecto). Un archivo sale de la lista cuando se confirma en un commit, salvo que compares con otra cosa.

## Con qué se comparan los archivos

`Ctrl+T`, o un clic en el título, alterna entre:

| Vista | Qué muestra |
|---|---|
| Sin commit | Lo que aún no está en un commit, como siempre |
| Desde mi revisión | Lo que cambió desde que pulsaste `Alt+V` (marcar revisado), con commit o sin él |
| Toda la tarea | Todo desde que empezó la [tarea grande](flujo-de-trabajo.md#tareas-grandes) de esa carpeta, con commit o sin él |

Usa «Desde mi revisión» para revisar por tandas lo que hace el agente, también cuando hace commit en cada tarea. Hasta que marques algo, muestra lo mismo que «Toda la tarea». La marca es solo un marcapáginas: no cambia tus archivos ni tu historial. «Toda la tarea» aparece cuando en la carpeta empezó una tarea grande, con esta versión de qode.cli o una posterior, y cuenta desde la última. Si no hay nada sin commit, la pantalla se abre en una vista que sí tenga algo.

## En la lista

| Tecla | Qué hace |
|---|---|
| `↑` `↓` | Elegir un archivo |
| Cualquier letra | Buscar |
| `Enter` | Pasar al archivo |
| `Tab` | Editarlo aquí |
| `Ctrl+E` | Abrirlo en [tu editor](editor-y-git.md) |
| `Ctrl+N` | Pedir a [null](null.md) que lo explique |
| `Alt+G` | Abrir lazygit |
| `Esc` | Cerrar |

## En el archivo

| Tecla | Qué hace |
|---|---|
| Flechas, `Re Pág`, `Av Pág` | Moverte |
| `[` `]` | Cambio anterior o siguiente |
| `Shift` + flechas, o el ratón | Señalar |
| `Ctrl+C` | Copiar lo señalado |
| `Ctrl+N` | Pedir a null que explique el archivo o lo señalado |
| `E` | Editar ahí mismo |
| `Esc` | Volver a la lista |

## El editor integrado

Colores de sintaxis, selección con el teclado o el ratón, copiar y pegar, y deshacer. `Ctrl+S` guarda y `Esc` cierra, y pregunta antes si queda algo sin guardar.

- Si el agente u otro programa cambió el archivo mientras tanto, pregunta antes de sobrescribirlo.
- Tu siguiente mensaje le dice al agente qué archivos editaste.
- No abre archivos binarios, archivos que no son UTF-8 ni archivos de más de 1 MB.

## El panel CAMBIOS

`Alt+A` le da el teclado, para elegir un archivo sin salir del chat. También sirve un clic.

---

← [Flujo de trabajo](flujo-de-trabajo.md) · [null, tu guía](null.md) →
