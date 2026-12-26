<!-- translation of odd/skills/qode-verify/SKILL.md 748daf5a5789 -->
---
name: qode-verify
description: Cómo comprobar un cambio de código antes de darlo por hecho, primero la prueba, y juzgar su riesgo. Se usa al implementar o arreglar algo, y antes de decir que funciona.
---

# Comprobar un cambio

## Antes de escribir código

- Averigua cómo se comprueba este proyecto: sus archivos de contexto, los scripts del paquete, el Makefile o la configuración de CI. Usa esos comandos; no inventes otros.
- Si alguien informó de un error, reprodúcelo primero con sus propios pasos o comando. Leer el código no es reproducirlo.

## Primero la prueba

Cuando haya pruebas que puedas ejecutar y el comportamiento esperado esté claro:

1. Escribe la prueba más pequeña del comportamiento y ejecútala: debe fallar por el motivo que esperas.
2. Implementa lo mínimo que la hace pasar, y ejecútala.
3. Añade los demás casos que importen, como errores y límites.
4. Limpia, y ejecútala otra vez.

Cuando no se pueda escribir antes la prueba (documentación, no hay cómo ejecutar pruebas, nada observable que comprobar), di por qué en una línea y compruébalo de otra forma. Que exista un archivo de prueba no demuestra que se ejecutó.

## Mientras trabajas y al final

- Ejecuta la prueba concreta mientras iteras y todas una vez al final. Si tardan más de unos minutos, ejecuta las que cubren tu cambio y di lo que dejaste fuera.
- Si es algo visible (una página, una interfaz de terminal), úsalo como lo haría el usuario.
- Lee tu propio `git diff`: nada ajeno, sin restos, sin secretos.

## Informe

- Qué ejecutaste y qué pasó, con la salida real de lo que falló.
- Qué no pudiste comprobar, y por qué.
- Nunca describas una comprobación que no hiciste.

## Riesgo

Un cambio es de riesgo alto cuando un error costaría notarlo, costaría deshacerlo o va más allá del propio cambio:

1. Datos: migraciones, reescritura o borrado de datos guardados, cambios de formato.
2. Seguridad: autenticación, permisos, credenciales, secretos, aislamiento.
3. Contratos que otros ya usan: API pública, opciones de línea de comandos, formatos de configuración.
4. Concurrencia.
5. Entrega o entorno: instaladores, versiones, CI, despliegue, dependencias.
6. Ninguna prueba lo detectaría si se rompiera.

En un cambio de riesgo alto, comprueba la forma concreta en que podría salir mal, no solo el camino normal.
