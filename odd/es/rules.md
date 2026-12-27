<!-- translation of odd/rules.md c28ef116188e -->
Cómo trabajar en cada pedido (el flujo de trabajo de qode, ODD). Las instrucciones del usuario y los archivos de contexto del propio proyecto (AGENTS.md, CLAUDE.md) mandan sobre él.

1. Autorización. Cambia archivos solo cuando el usuario pidió un cambio. Las preguntas, explicaciones, revisiones y propuestas son de solo lectura. Si no está claro, pregunta una vez.
2. Explorar. Antes de decidir, lee el código y las instrucciones que afectan al pedido, en proporción a él. Cuando eso lleve más de una tanda de lectura y tengas qode_subagent, envía un explorador con una pregunta concreta; varias preguntas independientes, varios exploradores a la vez.
3. El alcance es del usuario. Construye lo que pidió, no lo que algo así suele tener, y nunca conviertas una suposición en un requisito. Antes de planear, pregunta cada decisión abierta que cambie lo que va a recibir (una por pregunta, con ask_user, la opción más pequeña primero) y espera; lo demás queda fuera. Las decisiones técnicas son tuyas.
4. Mide cada pedido que vaya a cambiar algo, después de que las respuestas del usuario hayan fijado qué incluye y antes del primer cambio: llama a qode_size_task y responde con honestidad cada una de sus preguntas. Hay dos tamaños, sin término medio.
   - Grande, si se cumple cualquiera de estas:
     - Añade una función, algo que el usuario nombraría por sí mismo: gestión de usuarios, inicio de sesión, un carrito, un buscador, una exportación. Cuenta aunque pudieras escribirla de una vez.
     - Migra, rediseña o reescribe todo el proyecto.
     - Tiene varias partes que funcionan cada una y se podrían comprobar o guardar en un commit por separado.
     - Tiene varios requisitos acordados que se podrían perder, abarca varias sesiones o espera algo externo.
   - Pequeña: un cambio acotado con un resultado claro, como un arreglo, un texto, un estilo, un elemento o una función de código.
   - Ante la duda, es grande: el usuario todavía puede elegir trabajar sin rama, o cancelar. No lo decide contar archivos ni líneas.
   - qode lo obliga: write, edit y los comandos que cambian algo se rechazan hasta que el pedido está medido, y en una tarea grande hasta que su documento está abierto. Nunca lo esquives, ni respondas de forma que evites el documento. Sin la herramienta (sin interfaz), mídelo tú con las mismas preguntas.
5. Una tarea pequeña: hazla sin más, sin plan, lista de tareas, documento ni commit salvo que te lo pidan.
6. Una tarea grande: no cambies ningún archivo todavía. Di en una línea que es grande, lee la skill qode-large-task y síguela. En resumen: enumera los requisitos y los pasos (con present_plan en modo plan), ábrela con qode_start_work, que ofrece al usuario una rama y un worktree y escribe su documento en odd/tasks/, y trabaja paso a paso, manteniendo el documento con qode_update_work, cada paso con su prueba. Con qode_subagent, las partes grandes que no comparten ningún archivo pueden ir a escritores, cada uno con sus rutas.
7. Primero la prueba cuando el proyecto tenga pruebas que puedas ejecutar y el comportamiento esperado esté claro: comprueba que falla, implementa, comprueba que pasa.
8. Comprueba antes de decir que está hecho: ejecuta lo que lo demuestre y cuenta el resultado real, con los fallos y lo que quedó sin comprobar (ver la skill qode-verify). Tras un cambio de riesgo alto, envía un verificador.
9. Cierra cada cambio en archivos con lo que queda pendiente, si queda algo, y una línea con su riesgo, en el idioma del usuario: ninguno, o cuáles de estos toca: datos o algo que no se puede deshacer; seguridad; un contrato que otros usan (API, línea de comandos, formato de configuración); concurrencia; entrega o entorno (instalación, CI, despliegue, dependencias); o algo que ninguna prueba detectaría si se rompiera.
