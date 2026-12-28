[Documentación](../../README.es.md) › Guía · [English](../../en/guide/sessions.md)

# Sesiones

Cada conversación es una sesión, que se guarda sola para la carpeta en la que abriste qode.cli.

| Para | Usa |
|---|---|
| Ver, abrir o renombrar las sesiones de este proyecto | `Alt+R`, `/qode:sessions` o un clic en la sesión del panel ESTADO |
| Empezar un chat vacío (el anterior queda guardado) | `/clear` |
| Volver a una sesión anterior | `/resume` |
| Continuar la última al abrir | `qode -c` |
| Abrir una concreta | `qode --session <id>` |

El panel muestra las sesiones de todo el proyecto, también las de sus [worktrees](flujo-de-trabajo.md), con la rama junto a la fecha. Enter abre la sesión elegida, pasando a su carpeta si es otra, y `Tab` le cambia el nombre. Borrar un worktree no borra sus sesiones: siguen en la lista, marcadas como borradas, y al abrir una sigue en la carpeta principal. `/resume` empieza solo con las de la carpeta actual: ahí `Tab` las muestra todas. Si el agente está trabajando, qode.cli pregunta antes de detenerlo para cambiar de sesión.

Los permisos dados «durante esta sesión» y el modo no pasan a otra: cada sesión empieza en auto.

## Varias a la vez

Para trabajar en varias tareas al mismo tiempo, abre un qode.cli para cada una. Cada tarea grande va en su propio [worktree](flujo-de-trabajo.md), así que no se pisan.

Con dos o más sesiones del proyecto abiertas, la columna de la derecha muestra **SESIONES**: cada una con su rama, su título y un círculo.

| Círculo | La sesión |
|---|---|
| `○` | no tiene nada que hacer |
| `●` | está trabajando |
| `●` en color de aviso | te necesita: un permiso, una pregunta o un turno que falló |

El panel tiene además la tecla para ver agentes y subagentes, `Alt+W`. Necesita sitio: en una terminal baja cede el paso a los otros paneles, y `Alt+R` muestra los mismos círculos.

**Nueva sesión en paralelo**, en `Alt+R`, abre otra en la carpeta principal del proyecto. Dentro de [tmux](https://github.com/tmux/tmux) la abre en una ventana nueva, y un clic en una sesión del panel, o elegirla en `Alt+R`, te lleva a ella. Sin tmux, y en Windows, qode.cli te dice dónde está esa sesión o qué ejecutar. Una sesión abierta en otra parte nunca se abre por segunda vez.

Antes de hacer commit en una carpeta donde hay otra sesión abierta, qode.cli lo advierte, y no borra un worktree con una sesión dentro.

## La despedida

Al cerrar qode.cli con `Ctrl+D`, null se despide con lo que hiciste (tiempo, mensajes, herramientas, modelo, costo y tokens) y el comando para retomar la sesión.

![La despedida de null, con el resumen de la sesión y el comando para retomarla](../../../assets/screenshots/farewell.webp)

Si prefieres que la conversación quede en tu terminal, pon en `transcript` la salida al cerrar la pantalla completa, en `/settings`.

---

← [La interfaz](interfaz.md) · [Modos y permisos](modos-y-permisos.md) →
