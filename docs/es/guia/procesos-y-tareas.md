[Documentación](../../README.es.md) › Guía · [English](../../en/guide/processes-and-tasks.md)

# Procesos y tareas

<img src="../../../assets/screenshots/panels.webp" alt="Los paneles PROCESOS y TAREAS, debajo de ESTADO y CAMBIOS" width="420">

## Procesos

El panel PROCESOS muestra los comandos de este proyecto que siguen en segundo plano, como un servidor local, y cuánto llevan en marcha. Incluye los que dejó un qode.cli que ya cerraste.

`Alt+S`, `/qode:processes` o un clic en uno abre el panel para administrarlos:

| Tecla | Qué hace |
|---|---|
| `↑` `↓` | Elegir uno |
| `Enter` | Pausarlo o, si está en pausa, reanudarlo |
| `X`, dos veces | Terminarlo definitivamente, con todo lo que lanzó |
| `Esc` | Cerrar |

- **En pausa**, un servidor deja de responder, pero conserva su puerto y su memoria. Al reanudarlo sigue por donde iba.
- **Para terminar uno**, qode.cli le pide que se cierre y, si en 3 segundos no lo hace, lo fuerza.
- **El agente se entera** con tu siguiente mensaje, para que no cuente con un servidor que cerraste.

### Comandos que el agente no espera

Para algo lento, como las pruebas, una compilación o esperar el CI, el agente puede lanzarlo y seguir con otra cosa. Cuando termina, qode.cli se lo dice solo, con el resultado y las últimas líneas de la salida, **aunque el agente ya hubiera acabado y tú no hayas escrito nada**. También sirve para un servidor: el agente se entera si se cae.

- Pide el mismo permiso que cualquier otro comando.
- Sale en el panel PROCESOS, donde puedes pausarlo o terminarlo. Si lo terminas tú, el agente se entera sin que lo despierte.
- `Esc` detiene al agente, no al comando.
- Tras `/new`, `/resume` o `/fork` sigue en marcha, pero ya no avisa: esa conversación se cerró.
- Al cerrar qode.cli se termina.
- Cada aviso hace trabajar al modelo y gasta tokens.

Necesita interfaz: con `-p` el agente espera sus comandos.

### En cada sistema

- **Linux**: todo lo anterior.
- **macOS**: el sistema oculta información de sus propios programas, así que un comando hecho solo con ellos, como `sleep 100 &`, no aparece.
- **Windows**: terminar un proceso siempre lo fuerza, porque Windows no puede pedirle a un programa de consola que se cierre. qode.cli deja un PowerShell abierto para mirar los procesos.

## Tareas

En un trabajo de varios pasos, con o sin plan, el agente los apunta y los va tachando al avanzar. Los pasos de un plan que apruebas en [modo plan](modos-y-permisos.md#modo-plan) también van ahí.

En una [tarea grande](flujo-de-trabajo.md#tareas-grandes) el panel muestra las tareas de su [documento de tarea](flujo-de-trabajo.md#el-documento-de-tarea).

---

← [Tu editor y lazygit](editor-y-git.md) · [Personalización](personalizacion.md) →
