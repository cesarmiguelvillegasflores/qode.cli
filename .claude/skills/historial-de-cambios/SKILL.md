---
name: historial-de-cambios
description: Mantiene el historial de git de qode_cli con un commit por cada cambio notable, cada funcionalidad en su propia rama y worktree para que las sesiones en paralelo no se pisen, y la integración en la rama dev. Úsala sin que te lo pidan al empezar a cambiar código en una sesión (para crear el worktree de la funcionalidad), en cuanto termines y verifiques una funcionalidad, un cambio visible para el usuario o una refactorización completa, aunque el usuario no diga "commit". Úsala también cuando el usuario diga que algo no le gustó y quiere cambiarlo por completo ("no me gustó", "quítalo", "hazlo de otra forma", "vuelve a como estaba"), o cuando pida volver o restaurar a un commit, versión o estado anterior. Úsala también cuando el usuario diga que una funcionalidad ya quedó ("ya quedó", "listo", "intégralo", "pásalo a dev"), para integrarla en dev y borrar su worktree y su rama, y cuando pida publicar o pasar dev a main. No la uses para ediciones sueltas a mitad de una tarea.
---

# Historial de cambios

El usuario quiere un historial en el que cada commit sea una funcionalidad o
cambio notable. Así, si algo no le gusta, se revierte ese commit en vez de
borrar código a mano; y si quiere volver a un estado anterior, ese estado está
registrado. Que cada commit sea un paso con sentido es lo que hace posible las
dos cosas: un commit por cada edición llena el historial de ruido, y uno que
mezcla dos funcionalidades no se puede revertir por separado.

## Una funcionalidad, una rama y un worktree

El usuario abre varias sesiones de agentes a la vez, cada una con una
funcionalidad. Si todas usaran la misma carpeta, al cambiar una de rama le
cambiarían los archivos a las demás a mitad de trabajo. Por eso cada
funcionalidad vive en su propia rama y en su propia carpeta (un *worktree*:
otra carpeta del mismo repositorio, con otra rama abierta y el historial
compartido), y todas se combinan en la rama `dev`, que el usuario prueba en
`~/Projects/qode_cli-dev` para ver que todo funciona integrado. `dev` está
también en GitHub (`origin/dev`); `main` no se toca salvo que el usuario lo
pida. La carpeta principal (`~/Projects/qode_cli`) se queda en `main`: no
trabajes en ella.

Git no deja abrir la misma rama en dos carpetas. Por eso nunca cambies de rama
en una carpeta que no sea la tuya, ni toques worktrees o ramas de otras
sesiones: `git worktree list` muestra cuáles hay.

### Al empezar

Antes de la primera edición de código de la sesión:

1. Mira `git worktree list` y la carpeta actual. Si ya estás en el worktree de
   esta funcionalidad (por ejemplo, porque la sesión sigue una anterior), sigue
   en él.
2. Si no, crea la rama desde `dev` en un worktree hermano del repositorio, con
   un nombre corto en español que describa la funcionalidad:

   ```bash
   git worktree add -b menu-comandos ../qode_cli-menu-comandos dev
   cd ../qode_cli-menu-comandos && npm ci
   ```

   Cada worktree necesita su propio `node_modules`.
3. Trabaja, verifica y haz commit solo en esa carpeta. Díselo al usuario: la
   carpeta y la rama, para que sepa dónde probarla. Mientras la funcionalidad
   no esté terminada, el usuario la revisa ahí (ejecuta `node src/cli.ts` en
   ese worktree); solo cuando la da por buena se integra en `dev`.

Si `dev` no existe, créala desde `main` (`git branch dev main`) y avisa.

### Al terminar: integrar en dev

Cuando el usuario diga que la funcionalidad ya quedó:

1. En el worktree de la funcionalidad, comprueba que no queda nada sin
   confirmar (`git status`); si queda algo, haz su commit.
2. Trae `dev` a tu rama, para resolver los conflictos aquí y no dejar `dev`
   rota ni un momento: `git merge dev`. Al resolver un conflicto, conserva lo
   de las dos partes salvo que se contradigan.
3. Verifica la compatibilidad, no solo que no haya conflictos: `npm run
   typecheck`, `npm test`, y abre qode en tmux para comprobar que tu
   funcionalidad y las que ya había en `dev` funcionan juntas. Busca también
   incompatibilidades que git no ve: textos o atajos que otra funcionalidad
   cambió, la lista de extensiones de `src/cli.ts`, `src/comun/`, `CLAUDE.md`.
   Si algo no cuadra, arréglalo y haz commit en tu rama.
4. Integra en la carpeta donde está abierta `dev` (`git worktree list`; suele
   ser `~/Projects/qode_cli-dev`). Si allí hay cambios sin confirmar, no son
   tuyos: para y pregunta. Si no:

   ```bash
   git -C ../qode_cli-dev merge --no-ff menu-comandos
   ```

   El mensaje sigue el formato de siempre, con asunto `Integrar «<funcionalidad>»
   en dev` y un cuerpo que diga qué aporta y qué se ajustó para que encaje.
   Vuelve a pasar typecheck y pruebas en esa carpeta.
5. Borra tu worktree y tu rama, que ya están en `dev`:

   ```bash
   git -C ../qode_cli-dev worktree remove ../qode_cli-menu-comandos
   git -C ../qode_cli-dev branch -d menu-comandos
   ```

   `worktree remove` y `branch -d` se niegan si queda algo sin confirmar o sin
   integrar: no los fuerces, revisa qué queda. Después la carpeta de la sesión
   ya no existe; trabaja desde la de `dev` si hace falta algo más.
6. Cuenta al usuario el hash del merge, qué ajustaste y que puede probarlo en
   `~/Projects/qode_cli-dev`. No hagas push salvo que te lo pida.

## Publicar en main

Solo cuando el usuario lo pida. `main` es lo que instala cualquier usuario: solo
lleva lo necesario para usar la app, sin pruebas, skills ni documentación
técnica. Se publica con la lista de lo que entra, no de lo que se quita, para
que un archivo nuevo de desarrollo no llegue por descuido.

1. Comprueba que `dev` pasa typecheck y pruebas, y que `README.md` y
   `README.es.md` están al día y dicen lo mismo.
2. En la carpeta de `main` (`~/Projects/qode_cli`), estas dos órdenes no deben
   mostrar nada. Si la segunda muestra un arreglo hecho solo en `main`, para:
   publicar lo borraría; llévalo antes a `dev` con `git cherry-pick`, sin
   mezclarlo con otros cambios (así la orden reconoce que ya está en `dev`).

   ```bash
   git status --short
   git log --oneline --no-merges --right-only --cherry-pick dev...main
   ```

3. Publica:

   ```bash
   git merge --no-ff --no-commit -s ours dev
   git rm -rq .
   git checkout dev -- src imagenes package.json package-lock.json LICENSE .gitignore README.md README.es.md
   git commit
   ```

   El asunto es `Publicar dev en main` y el cuerpo resume lo que trae para el
   usuario. Si la app necesita un archivo nuevo fuera de `src/`, añádelo a esta
   lista y a la de `CLAUDE.md`.
4. Prueba `main` como un usuario: clónala en una carpeta temporal, `npm install
   --omit=dev` y ábrela en tmux. Haz push solo si te lo pide.

Nunca integres `main` en `dev`: borraría allí las pruebas, las skills y la
documentación técnica.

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
3. Haz commit en la rama de la funcionalidad, nunca directamente en `main` ni
   en `dev` (salvo el merge de integración).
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

Si la funcionalidad ya está integrada en `dev`, revierte en la carpeta de `dev`
su commit de integración: `git revert -m 1 --no-edit <hash-del-merge>`
(`-m 1` indica que se conserva el lado de `dev`).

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
