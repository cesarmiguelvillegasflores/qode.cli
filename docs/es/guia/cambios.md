[Documentación](../../README.es.md) › Guía · [English](../../en/guide/changes.md)

# Revisar los cambios

`Ctrl+R` o `/qode:changes` abre, a pantalla completa, los archivos sin confirmar en git y los de una tarea grande que no has revisado, los haya cambiado quien los haya cambiado, junto al archivo elegido entero.

![La vista de cambios: la lista de archivos a la izquierda y el elegido, con lo agregado y lo eliminado, a la derecha](../../../assets/screenshots/changes.webp)

Los archivos van agrupados por worktree (rama y carpeta). Si la carpeta no tiene un repositorio de git, qode.cli te ofrece [crearlo](flujo-de-trabajo.md#el-git-de-tu-proyecto). En una carpeta donde no ha habido una tarea grande ni has marcado nada, un archivo sale de la lista cuando se confirma en un commit.

## Por revisar y ya revisado

La lista tiene dos partes, para que los commits del agente no se lleven lo que no has visto:

- **Por revisar:** lo que no has visto. Muestra solo lo nuevo desde que marcaste el archivo.
- **Ya revisado:** lo que marcaste, con su cambio entero.

| Tecla | Qué hace |
|---|---|
| `Alt+V` | Marcar el archivo elegido como revisado, o devolverlo |
| `Alt+T` | Marcar todo como revisado |

Un archivo revisado que vuelve a cambiar sube otra vez con solo las líneas nuevas. Desde que empieza una [tarea grande](flujo-de-trabajo.md#tareas-grandes), sus cambios se quedan hasta que los revisas, con commit o sin él, también cuando la tarea termina, cierras qode.cli o empieza otra. Marcar es solo un marcapáginas: no cambia tus archivos ni tu historial. Cada rama tiene su propia lista: al cambiar de rama ves la de esa. Al integrar una rama, lo que no habías visto pasa a la lista de la rama de destino. La lista se guarda dentro de `.git`, aparte de tus commits, y nunca se sube.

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
