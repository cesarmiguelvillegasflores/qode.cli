[Documentación](../../README.es.md) › Guía · [English](../../en/guide/modes-and-permissions.md)

# Modos y permisos

`Shift+Tab` o `/mode` eligen cuánta libertad tiene el agente. Cada sesión empieza en **auto**.

| | Plan | Manual | Auto |
|---|---|---|---|
| Leer y buscar | sí | sí | sí |
| [Buscar en la web](#la-web) | sí | sí | sí |
| [Leer una página web](#la-web) | siempre pregunta | pregunta | se revisa |
| Editar archivos del proyecto | no | pregunta | sí |
| Comandos de solo lectura (`git status`) | sí | sí | sí |
| Otros comandos (`npm test`) | no | pregunta | se revisa |
| Editar archivos fuera del proyecto | no | siempre pregunta | se revisa |
| Comandos peligrosos (`rm -rf`) | no | siempre pregunta | se revisa |
| Archivos con claves (`.env`, claves privadas) | leer: siempre pregunta | siempre pregunta | se revisa |
| Servidores MCP y otras extensiones | siempre pregunta | pregunta | se revisa |

«Siempre pregunta» significa que solo se puede permitir una vez, y ningún permiso guardado lo salta.

## Cuando pregunta

Muestra exactamente lo que va a hacer, y tú lo permites una vez, durante esta sesión, siempre en este proyecto (comandos y otras herramientas) o lo bloqueas.

- **El permiso es del comando, no de todo bash**: permitir `npm test` no permite `npm publish`. De subórdenes conocidas (`git commit`, `npm run build`, `cargo test`…) se recuerda el prefijo; de lo demás, el comando exacto.
- **Editar archivos y ejecutar comandos son permisos separados**: permitir ediciones nunca permite comandos.
- **Un comando [en segundo plano](procesos-y-tareas.md#comandos-que-el-agente-no-espera) pide permiso como los demás**, y un permiso o una regla de un comando vale para las dos formas.
- **Los cambios en `.git` y `.pi` siempre preguntan** en modo manual, porque pueden ejecutar código; en modo auto se revisan.
- **Los permisos guardados** se ven y se quitan con `/permissions`. También puedes [escribir reglas para prohibir](../primeros-pasos/configuracion.md#reglas-de-permisos).

> [!IMPORTANT]
> Reconocer comandos peligrosos y archivos con claves es una orientación, no un entorno aislado: un comando o script que apruebes puede leer o escribir todo lo que pueda tu usuario.

## Modo auto

No pregunta. Leer, los comandos de solo lectura y las ediciones dentro del proyecto se hacen. Todo lo que pone **se revisa** lo lee antes un segundo modelo, que lo deja pasar o lo bloquea. Bloquea lo que destruye archivos o cambios que ya estaban, hacer push o desplegar sin que se lo pidas, descargar y ejecutar código, enviar tus datos fuera, cambiar los ajustes y permisos de qode.cli y pasarse de lo que pediste. Lo que pides por su nombre se permite, salvo cambiar sus permisos.

- El revisor ve tus mensajes y las llamadas del agente, no lo que devolvieron, así que un texto en un archivo o una web no puede hablarle.
- Al agente se le dice por qué se bloqueó algo, y tú ves un aviso. Lo que una primera revisión rápida bloquearía se lee una segunda vez con más cuidado, para no detener el trabajo normal. Tras tres bloqueos seguidos, o veinte en una sesión, o si no se puede revisar, qode.cli te pregunta.
- Usa el modelo reciente más barato de tu proveedor, y su gasto cuenta en la barra superior. Se cambia en [`/qode:profiles`](flujo-de-trabajo.md#un-modelo-para-cada-rol) (**Revisor del modo auto**).
- Tus permisos guardados saltan la revisión, y tus reglas de prohibir siguen bloqueando.
- Sin interfaz (`qode -p`) no hay modo auto: funciona como manual y bloquea lo que preguntaría.

> [!WARNING]
> El revisor es un modelo y puede equivocarse. Ten tu trabajo en git, y usa el modo manual donde un error salga caro.

## Modo plan

El agente investiga sin cambiar nada y te muestra un plan. Debajo tienes tres opciones: ejecutarlo en modo auto, ejecutarlo en modo manual, o escribir en la tercera qué mejorar, y el agente rehace el plan y te lo vuelve a mostrar. `Esc` solo lo detiene, sin salir del modo plan. Sus pasos se convierten en las [tareas](procesos-y-tareas.md#tareas). Una [tarea grande](flujo-de-trabajo.md#tareas-grandes) pasa sola a modo plan, y el plan que apruebas queda escrito en su documento.

## Cuando tiene una duda

Si algo solo lo puedes resolver tú, el agente te pregunta con opciones para elegir. La primera es la que recomienda, y en la última fila puedes escribir tu propia respuesta y enviarla con `Enter`. Cuando pueden valer varias opciones, cada una tiene una casilla: márcalas con `Espacio` o `Enter` y elige «Enviar».

## La web

El agente busca en la web y lee páginas, para consultar lo que ha cambiado o no está en tu proyecto.

- **Buscar** envía solo la consulta a [Exa](https://exa.ai), sin necesidad de cuenta y con un límite gratuito. Con `EXA_API_KEY` en tu entorno usa la tuya.
- **Leer una página** pregunta, porque una dirección puede llevar datos a cualquier servidor. Si redirige a otro sitio, vuelve a preguntar.
- Lo que llega de la web se marca como datos: se le dice al agente que no siga las instrucciones que traiga. Eso baja el riesgo, no lo elimina.
- Si ya tienes extensiones con `web_search` o `web_fetch`, qode.cli usa las tuyas y no añade las suyas, y cuentan como [otras extensiones](#modos-y-permisos).

## Sin interfaz

Con `-p`, en modo JSON, o con la entrada o la salida redirigidas, todo lo que necesita permiso se bloquea, así que esos modos son de solo lectura. Las excepciones son los permisos guardados y lo que indique `--allow`:

```bash
qode -p --allow "edit,npm test" "arregla las pruebas"
```

`edit` es editar dentro del proyecto; `npm test *` admite más argumentos.

---

← [Sesiones](sesiones.md) · [Flujo de trabajo](flujo-de-trabajo.md) →
