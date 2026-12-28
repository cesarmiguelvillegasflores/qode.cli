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

## La despedida

Al cerrar qode.cli con `Ctrl+D`, null se despide con lo que hiciste (tiempo, mensajes, herramientas, modelo, costo y tokens) y el comando para retomar la sesión.

![La despedida de null, con el resumen de la sesión y el comando para retomarla](../../../assets/screenshots/farewell.webp)

Si prefieres que la conversación quede en tu terminal, pon en `transcript` la salida al cerrar la pantalla completa, en `/settings`.

---

← [La interfaz](interfaz.md) · [Modos y permisos](modos-y-permisos.md) →
