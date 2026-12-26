[Documentación](../../README.es.md) › Guía · [English](../../en/guide/modes-and-permissions.md)

# Modos y permisos

`Shift+Tab` o `/mode` eligen cuánta libertad tiene el agente. Cada sesión empieza en manual.

| | Plan | Manual | Auto |
|---|---|---|---|
| Leer y buscar | sí | sí | sí |
| Editar archivos del proyecto | no | pregunta | sí |
| Comandos de solo lectura (`git status`) | sí | sí | sí |
| Otros comandos (`npm test`) | no | pregunta | pregunta |
| Editar archivos fuera del proyecto | no | siempre pregunta | siempre pregunta |
| Comandos peligrosos (`rm -rf`) | no | siempre pregunta | siempre pregunta |
| Archivos con claves (`.env`, claves privadas) | leer: siempre pregunta | siempre pregunta | siempre pregunta |
| Servidores MCP y otras extensiones | siempre pregunta | pregunta | pregunta |

«Siempre pregunta» significa que solo se puede permitir una vez, y ningún permiso guardado lo salta.

## Cuando pregunta

Muestra exactamente lo que va a hacer, y tú lo permites una vez, durante esta sesión, siempre en este proyecto (comandos y otras herramientas) o lo bloqueas.

- **El permiso es del comando, no de todo bash**: permitir `npm test` no permite `npm publish`. De subórdenes conocidas (`git commit`, `npm run build`, `cargo test`…) se recuerda el prefijo; de lo demás, el comando exacto.
- **Editar archivos y ejecutar comandos son permisos separados**: permitir ediciones nunca permite comandos.
- **Un comando [en segundo plano](procesos-y-tareas.md#comandos-que-el-agente-no-espera) pide permiso como los demás**, y un permiso o una regla de un comando vale para las dos formas.
- **Los cambios en `.git` y `.pi` siempre preguntan**, también en modo auto, porque pueden ejecutar código.
- **Los permisos guardados** se ven y se quitan con `/permissions`. También puedes [escribir reglas para prohibir](../primeros-pasos/configuracion.md#reglas-de-permisos).

> [!IMPORTANT]
> Reconocer comandos peligrosos y archivos con claves es una orientación, no un entorno aislado: un comando o script que apruebes puede leer o escribir todo lo que pueda tu usuario.

## Modo plan

El agente investiga sin cambiar nada y te muestra un plan. Apruébalo para seguir en modo manual o auto, o sigue planeando. Sus pasos se convierten en las [tareas](procesos-y-tareas.md#tareas).

## Cuando tiene una duda

Si algo solo lo puedes resolver tú, el agente te pregunta con opciones para elegir, o escribes tu respuesta.

## Sin interfaz

Con `-p`, en modo JSON, o con la entrada o la salida redirigidas, todo lo que necesita permiso se bloquea, así que esos modos son de solo lectura. Las excepciones son los permisos guardados y lo que indique `--allow`:

```bash
qode -p --allow "edit,npm test" "arregla las pruebas"
```

`edit` es editar dentro del proyecto; `npm test *` admite más argumentos.

---

← [Sesiones](sesiones.md) · [Flujo de trabajo](flujo-de-trabajo.md) →
