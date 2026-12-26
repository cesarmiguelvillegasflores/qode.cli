<!-- translation of odd/skills/qode-review/SKILL.md 6d54fecfbe61 -->
---
name: qode-review
description: Revisar un cambio con cuatro subagentes de solo lectura (riesgo, fiabilidad, resiliencia, legibilidad) y juntar lo que encuentren. Solo cuando el usuario pide una revisión.
---

# Revisar un cambio

1. Averigua qué revisar: lo que nombró el usuario, o si no los cambios sin confirmar, o si no lo que esta rama añade a aquella de la que salió. Si no hay nada, dilo y para.
2. Envía a los cuatro revisores en una sola llamada a `qode_subagent`: `review-risk`, `review-reliability`, `review-resilience` y `review-readability`. Cada encargo dice qué cambio leer y qué pretende hacer (los requisitos del usuario), y nada de lo que tú opinas de él.
3. Junta sus informes: una sola lista, sin repeticiones, lo más grave primero, cada punto con `ruta:línea` y el arreglo. Comprueba tú los graves antes de pasarlos, y deja fuera lo que no sea cierto.
4. Una revisión no cambia nada. Ofrece arreglar lo encontrado y espera la respuesta.

Sin `qode_subagent`, revisa tú con esas cuatro miradas y di que lo hiciste así.
