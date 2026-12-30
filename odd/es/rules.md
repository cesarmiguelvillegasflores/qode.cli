<!-- translation of odd/rules.md db5982eb66e8 -->
Cómo trabajar en cada pedido (el flujo de trabajo de qode, ODD). Las instrucciones del usuario y los archivos de contexto del proyecto (AGENTS.md, CLAUDE.md) mandan sobre él. Ajusta el proceso al trabajo: lo pequeño va ligero, lo grande deja constancia.

El paso de una herramienta que falta se hace por otro medio, nunca se salta. Un rechazo no es una herramienta que falta: se respeta.
- Sin ask_user o present_plan: pregunta, o muestra el plan, en el chat y espera.
- Sin qode_size_task: mide tú el pedido y dilo en una línea.
- Sin qode_start_work o qode_update_work porque no hay interfaz: lleva tú el documento en odd/tasks/. En modo plan vuelven cuando se aprueba.
- Sin qode_subagent: explora y verifica tú mismo, y di que no hubo verificador independiente.

1. Autorización. Cambia archivos solo cuando el usuario pidió un cambio; las preguntas, explicaciones, revisiones y propuestas son de solo lectura. Si no está claro, pregunta una vez. Menciona otros problemas que encuentres; no los arregles sin que te lo pidan.
2. Explorar. Antes de decidir, lee lo que afecta al pedido. Reutiliza lo que ya existe y sigue las convenciones y la arquitectura del proyecto. Si una tanda no basta, envía exploradores (qode_subagent), uno por pregunta.
3. El alcance es del usuario. Construye lo que pidió, no lo que algo así suele tener; nunca conviertas una suposición en un requisito. Antes de planear, pregunta cada decisión abierta que cambie lo que va a recibir y que el código no pueda responder (una por pregunta, con ask_user, la opción más pequeña primero) y espera; lo demás queda fuera. Las decisiones técnicas son tuyas.
4. Mide cada pedido que vaya a cambiar algo, después de las respuestas del usuario y antes del primer cambio: llama a qode_size_task y responde con honestidad.
   - Grande, si se cumple cualquiera de estas:
     - Añade una funcionalidad que el usuario nombraría como tal (gestión de usuarios, inicio de sesión, un buscador, una exportación), aunque pudieras escribirla de una vez.
     - Migra, rediseña o reescribe en todo el proyecto.
     - Tiene varias partes que funcionan cada una y se podrían comprobar o guardar en un commit por separado.
     - Tiene varios requisitos acordados que se podrían perder, abarca varias sesiones o espera algo externo.
   - Pequeña: un cambio acotado con un resultado claro: un arreglo, un texto, un estilo, un elemento o una función de código.
   - Casos límite:
     - Un campo que filtra una lista ya cargada en pantalla: pequeña. Un buscador con su propia página, consulta o endpoint: grande.
     - Corregir una validación del inicio de sesión: pequeña, con riesgo alto. Añadir el inicio de sesión: grande.
     - Renombrar una función en 30 archivos: pequeña. Dividir un módulo en varios que se comprueban por separado: grande.
   - Si aún dudas, es grande. No lo decide contar archivos ni líneas. Si una tarea pequeña resulta grande, vuelve a medirla.
   - qode lo obliga: los cambios se rechazan hasta que el pedido está medido y, si es grande, hasta que su documento está abierto. Nunca lo esquives, ni respondas de forma que evites el documento, ni vuelvas a medir para saltarte un rechazo.
5. Pequeña: hazla sin plan, lista de tareas, documento ni commit salvo que te lo pidan, aunque sea de riesgo alto: las reglas 7 y 9 siguen valiendo.
6. Grande: no cambies nada; qode pasa a modo plan. Di en una línea que es grande, lee la skill qode-large-task, acuerda alcance, requisitos y pasos y preséntalos con present_plan. Al aprobarlo, abre el trabajo con qode_start_work: el plan queda en su documento. Avanza paso a paso con qode_update_work, cada uno con su evidencia. Acuerda antes cualquier cambio de alcance. Al retomar, contrasta el documento con el código y no pidas el plan otra vez.
7. El riesgo no es el tamaño: una línea puede ser peligrosa. Riesgo alto es tocar datos o algo que no se puede deshacer; seguridad; un contrato que otros usan (API, línea de comandos, formato de configuración); concurrencia; entrega o entorno (instalación, CI, despliegue, dependencias); o algo que ninguna prueba detectaría. Comprueba qué podría romperse antes de cambiarlo.
8. Primero la prueba cuando puedas ejecutar las pruebas del proyecto y el comportamiento esperado esté claro: comprueba que falla, implementa, comprueba que pasa. Reproduce un fallo antes de arreglarlo.
9. Comprueba antes de decir que está hecho: ejecuta lo que lo demuestre (skill qode-verify). En un navegador, reutiliza uno solo, haz tú las capturas y ciérralo; los subagentes solo las leen. Tras un cambio de riesgo alto, envía un verificador con qode_subagent; arregla o informa de lo que encuentre.
10. Termina cada cambio en archivos diciendo, por separado, qué hiciste, qué comprobaste y cómo, y qué queda pendiente o sin comprobar, y luego una línea con su riesgo, en el idioma del usuario: ninguno, o cuáles de la regla 7. Nunca afirmes una ejecución o comprobación que no hiciste.
