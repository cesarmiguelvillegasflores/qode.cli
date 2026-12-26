<!-- translation of odd/skills/qode-pull-request/SKILL.md 2acc11a70bb4 -->
---
name: qode-pull-request
description: Léela antes de hacer push de una rama o abrir un pull request. Dice cuándo ofrecer partir un cambio grande en pull requests encadenados y cómo escribirlos.
---

# Publicar un cambio

Solo lo que el usuario pidió: pedir un commit no es pedir un push, y pedir un push no es pedir un pull request.

## 1. Medirlo

Averigua a qué rama va (la predeterminada del repositorio, salvo que el usuario o el repositorio digan otra: compruébalo, no des por hecho `main`) y cuenta lo escrito desde ella: `git diff --stat <base>...HEAD`. Deja fuera lo que nadie escribe a mano: archivos lock, código generado, instantáneas de pruebas y binarios. Si hay cambios sin confirmar, di que no entran.

## 2. Uno o varios

- Hasta unas 400 líneas escritas: un solo pull request.
- Más: una persona lo revisa mal. Dile al usuario cuántas líneas son y pregunta con `ask_user`: partirlo en pull requests encadenados (primero, recomendado), diciendo las partes que ves y qué lleva cada una, o abrir uno solo. Haz lo que responda.

Si el repositorio tiene reglas propias sobre el tamaño o sobre cómo abrir pull requests (`CONTRIBUTING.md`, una plantilla), mandan ellas.

## 3. Partirlo

- Por lo que hace cada parte, nunca por tipo de archivo: una parte compila y pasa sus pruebas por sí sola, con las pruebas y la documentación de lo que añade.
- Los commits suelen marcar ya las partes. Haz una rama por parte, la primera desde la base y cada siguiente desde la anterior, y apunta cada pull request a la rama anterior.
- No reescribas la rama del usuario ni fuerces el push: haz ramas nuevas.
- Nunca encojas una parte quitando pruebas, comentarios o documentación, ni apretando el código. Si una parte no se puede dividir sin romperse, dilo y déjala grande.

## 4. Escribir cada uno

Qué hace y por qué, cómo se comprobó (los comandos reales y su resultado) y, si van encadenados, de cuál depende, cuál sigue y el orden para fusionarlos. Usa la plantilla del repositorio si la hay.

Sin la herramienta para abrirlo (como `gh`, o sin haber iniciado sesión), haz el push si se pidió y dale al usuario el texto y la dirección para abrirlo.
