[Documentación](../../README.es.md) › Primeros pasos · [English](../../en/getting-started/first-steps.md)

# Primer uso

Abre qode.cli en la carpeta del proyecto en el que quieras trabajar:

```bash
cd ~/mi-proyecto
qode
```

![La pantalla de inicio, con el logo, la versión, la carpeta y los atajos principales](../../../assets/screenshots/startup.webp)

## La primera vez

1. **Pulsa Enter** para abrir el chat. null, la mascota de qode.cli, te explica la pantalla: Enter sigue y `Esc` lo salta. `/welcome` lo vuelve a mostrar.
2. **Conecta un proveedor** con `/login`, con una suscripción o una clave de API. También puedes definir `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`… antes de empezar.
3. **Elige el modelo** con `/model`.
4. **Escribe lo que necesites** y pulsa Enter.

![Una sesión vacía, con el chat, null a su lado y los paneles laterales](../../../assets/screenshots/new-session.webp)

## Qué pasa después

El agente lee tu proyecto, y te pregunta antes de editar un archivo o ejecutar un comando. Decides cada vez, o le das más libertad con los [modos](../guia/modos-y-permisos.md).

Cuando termine, pulsa `Ctrl+R` para [revisar lo que cambió](../guia/cambios.md).

## Si te pierdes

- `Ctrl+H`: null te enseña un tema o responde a una pregunta.
- `Ctrl+P`: todos los comandos, con búsqueda.
- `Ctrl+K`: todos los atajos, con búsqueda.

---

← [Instalación](instalacion.md) · [Configuración y datos](configuracion.md) →
