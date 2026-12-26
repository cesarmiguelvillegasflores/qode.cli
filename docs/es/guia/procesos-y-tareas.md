[Documentación](../../README.es.md) › Guía · [English](../../en/guide/processes-and-tasks.md)

# Procesos y tareas

<img src="../../../imagenes/capturas/paneles.webp" alt="Los paneles PROCESOS y TAREAS, debajo de ESTADO y CAMBIOS" width="420">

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

### En cada sistema

- **Linux**: todo lo anterior.
- **macOS**: el sistema oculta información de sus propios programas, así que un comando hecho solo con ellos, como `sleep 100 &`, no aparece.
- **Windows**: terminar un proceso siempre lo fuerza, porque Windows no puede pedirle a un programa de consola que se cierre. qode.cli deja un PowerShell abierto para mirar los procesos.

## Tareas

En un trabajo de varios pasos, con o sin plan, el agente los apunta y los va tachando al avanzar. Los pasos de un plan que apruebas en [modo plan](modos-y-permisos.md#modo-plan) también van ahí.

---

← [Tu editor y lazygit](editor-y-git.md) · [Personalización](personalizacion.md) →
