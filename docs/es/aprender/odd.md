[Documentación](../../README.es.md) › Aprende · [English](../../en/learn/odd.md)

# Qué es ODD

ODD (Organic Driven Development, desarrollo orgánico guiado) es la forma de trabajar que qode.cli le da al modelo. No es un comando que ejecutes: se aplica a todo lo que pides.

ODD nace en [Gentle-AI](https://github.com/Gentleman-Programming/gentle-ai), de [Gentleman Programming](https://github.com/Gentleman-Programming). Esta página explica cómo lo aplica qode.cli.

## La idea

*Orgánico* quiere decir que el proceso crece con la tarea. Corregir un texto no debería pedir un plan y un documento; añadir cuentas de usuario no debería hacerse de golpe a partir de una suposición.

Un modelo por su cuenta tiende a dos errores: empieza a escribir antes de entender, y rellena lo que no dijiste con lo que «una aplicación así suele tener». ODD está contra los dos.

## Las piezas

| Pieza | Qué significa |
|---|---|
| Preguntar | Cada decisión que cambia lo que recibes es una pregunta, nunca una suposición |
| Medir | Antes de cambiar nada, el pedido es pequeño o grande |
| Documentar | Una tarea grande se escribe en `odd/tasks/`, con lo que pediste, los pasos y la prueba de cada uno |
| Aislar | Una tarea grande puede ir en su propia rama y carpeta, y tu otro trabajo queda como estaba |
| Delegar | Los subagentes leen, escriben o revisan partes del trabajo |
| Verificar | Nada está «hecho» sin ejecutar lo que lo demuestra |
| Decir el riesgo | Cada cambio termina con lo pendiente y lo que podría romperse |

Dos más, solo cuando las pides:

- **RDD** (desarrollo guiado por revisión): `/qode:review` envía cuatro revisores, cada uno buscando una cosa.
- **Pull requests**: un cambio grande puede partirse en varios encadenados, más fáciles de revisar.

## Tu parte

1. Di lo que quieres, con tus palabras. Di también lo que no quieres.
2. Contesta las preguntas. Basta una respuesta corta, y siempre hay una fila para escribir la tuya.
3. Lee el plan antes de aprobarlo: puedes pedir cambios.
4. En una tarea grande, elige dónde trabajar y cuándo hacer commit.
5. Lee la última línea: el riesgo.

## Verlo en detalle

- [Flujo de trabajo](../guia/flujo-de-trabajo.md): qué pasa paso a paso, el documento de la tarea y los subagentes.
- En qode.cli, `Ctrl+H` › «Flujo de trabajo con qode» › «Las guías que sigue la IA»: las instrucciones exactas que lee el modelo.
- «Mis reglas», en esa misma lista: escribe ahí cómo quieres que trabaje.
