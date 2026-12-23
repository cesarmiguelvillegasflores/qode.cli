---
name: historial-de-cambios
description: Mantiene el historial de git de qode_cli con un commit por cada cambio notable, y lo usa para deshacer o restaurar. Úsala sin que te lo pidan en cuanto termines y verifiques una funcionalidad, un cambio visible para el usuario o una refactorización completa, aunque el usuario no diga "commit". Úsala también cuando el usuario diga que algo no le gustó y quiere cambiarlo por completo ("no me gustó", "quítalo", "hazlo de otra forma", "vuelve a como estaba"), o cuando pida volver o restaurar a un commit, versión o estado anterior. No la uses para ediciones sueltas a mitad de una tarea.
---

# Historial de cambios

El usuario quiere un historial en el que cada commit sea una funcionalidad o
cambio notable. Así, si algo no le gusta, se revierte ese commit en vez de
borrar código a mano; y si quiere volver a un estado anterior, ese estado está
registrado. Que cada commit sea un paso con sentido es lo que hace posible las
dos cosas: un commit por cada edición llena el historial de ruido, y uno que
mezcla dos funcionalidades no se puede revertir por separado.

## Cuándo hacer commit

Haz commit cuando un cambio notable está terminado y verificado:

- una funcionalidad nueva o un cambio de comportamiento que el usuario ve;
- un rediseño o ajuste que el usuario pidió y ya funciona;
- una refactorización completa, o un arreglo de un error.

No hagas commit de pasos intermedios, de un estado con pruebas que fallan ni
de cambios a medias para "guardar". Si el usuario sigue iterando sobre lo mismo
en el mismo turno (por ejemplo, "mueve la mascota a la izquierda" justo
después de crearla), espera a que la petición esté cumplida y haz un solo
commit al final del turno. Cada petición nueva del usuario que deja el código
en un estado distinto y funcionando merece su propio commit.

El usuario ya autorizó estos commits: no hace falta pedir permiso cada vez.
No hagas push salvo que te lo pida.

## Cómo hacer el commit

1. Verifica: `npm run typecheck` y `npm test`. Si algo falla, arréglalo o
   díselo al usuario en vez de hacer commit.
2. Revisa `git status` y `git diff`. Incluye solo los archivos del cambio: si
   hay cambios ajenos (del usuario o de otra tarea), déjalos fuera y menciónalo.
   Nunca incluyas secretos (`.env`, credenciales, `.claude/settings.local.json`).
3. Si estás en `main`, crea antes una rama con un nombre descriptivo en español
   (`git switch -c pantalla-inicio`) y díselo al usuario.
4. Si hay dos cambios notables sin confirmar y sus archivos se separan bien,
   haz un commit por cada uno.
5. Haz el commit con un heredoc para conservar los saltos de línea, y comunica
   el hash corto y el asunto.

### Formato del mensaje

Sigue el estilo de `git log` del repositorio:

- **Asunto**: en español, en infinitivo, describe el resultado para el
  usuario, sin punto final, sin prefijos como `feat:`, y como mucho unos 72
  caracteres.
- **Cuerpo**, separado por una línea en blanco y con líneas de unos 72
  caracteres: qué cambia para el usuario y por qué, y las decisiones o límites
  que no se deducen del código (por ejemplo, "Pi no tiene una zona fija arriba,
  así que es un overlay"). No hace falta listar archivos: eso ya lo dice el
  diff.
- **Al final**, la línea `Co-Authored-By` que indique el recordatorio de
  atribución de la conversación (por ejemplo
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`).

Ejemplo:

```
Mostrar la mascota junto al logo pixel art en el inicio

La pantalla de inicio deja la tarjeta con bordes y dibuja centrados la
mascota pequeña a la izquierda de «qode» en pixel art, con la versión y
los atajos debajo. Si no cabe, muestra solo «qode v…».

El logo se dibuja desde un mapa de píxeles con medios bloques, para que
cada píxel quede cuadrado.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

## Deshacer un cambio que no gustó

Cuando el usuario dice que algo no le gustó y quiere cambiarlo por completo:

1. Busca el commit o commits de esa funcionalidad con
   `git log --oneline` (y `git show --stat <hash>` si dudas).
2. Si hay cambios sin confirmar, no los pierdas: si son parte de lo que se va a
   revertir, descártalos con el usuario al tanto; si no, guárdalos con
   `git stash` y recupéralos después.
3. Revierte con `git revert`, que añade un commit nuevo en vez de borrar
   historia, así que también es seguro si ya se hizo push:
   - un commit: `git revert --no-edit <hash>`;
   - varios de la misma funcionalidad: `git revert --no-commit <más-antiguo>^..<más-nuevo>`
     y un solo commit.
   Escribe el mensaje como cualquier otro: asunto `Revertir «<asunto original>»`
   y, en el cuerpo, por qué (lo que dijo el usuario).
4. Si hay conflictos, resuélvelos conservando los cambios posteriores que no
   forman parte de lo revertido, y verifica con typecheck y pruebas.
5. Implementa la nueva versión y haz su propio commit.

Si el usuario solo quiere ajustar algo (no rehacerlo), no reviertas: cambia el
código y haz commit del ajuste.

## Restaurar un estado anterior

Cuando el usuario pide volver a un commit o a "como estaba antes de X":

1. Identifica el commit con `git log --oneline` y confírmalo con el usuario si
   hay ambigüedad.
2. Por defecto, vuelve sin borrar historia: revierte todo lo posterior en un
   solo commit.

   ```bash
   git revert --no-commit <hash>..HEAD
   git commit   # asunto: Volver al estado de «<asunto de ese commit>»
   ```

   Así el código queda como en ese commit (incluidos archivos añadidos o
   borrados después) y cualquier cosa se puede recuperar más tarde.
3. Solo si el usuario pide expresamente borrar la historia, usa
   `git reset --hard <hash>`: antes confírmalo, avisa de que se pierden los
   cambios sin confirmar y comprueba con `git status -sb` que esos commits no
   se han subido. Si ya se subieron, explica que habría que reescribir el
   remoto y no lo hagas sin su permiso explícito.
