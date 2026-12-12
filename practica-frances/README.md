# Practicar francés con OpenMAIC

Configuración para usar este fork como aula personal de francés: la interfaz en español, las clases con voz en francés y el micrófono para responder hablando.

## Qué incluye

| Archivo | Para qué sirve |
| --- | --- |
| `openmaic.yml` | Modelos: chat (`gpt-5.5`), voz (`gpt-4o-mini-tts`) y reconocimiento de voz (`gpt-4o-transcribe`), todos con una sola clave de OpenAI. |
| `compose.frances.yml` | Monta `openmaic.yml` en el contenedor sin tocar `docker-compose.yml`. |
| `../docker-compose.override.yml` | Hace lo mismo de forma automática, para que `docker compose up` sin `-f` también use `openmaic.yml`. |
| `env.local.ejemplo` | Plantilla de `.env.local` con las variables necesarias. |

Ningún archivo de esta carpeta contiene claves. La clave va solo en `.env.local`, que está en `.gitignore`.

## Requisitos

- Docker con Docker Compose.
- Una clave de API de OpenAI con acceso a `gpt-5.5`, `gpt-4o-mini-tts` y `gpt-4o-transcribe`.

## Arranque con Docker

Desde la raíz del repositorio:

```bash
cp practica-frances/env.local.ejemplo .env.local
# Editar .env.local y poner la clave en OPENAI_API_KEY

docker compose up -d --build
```

`docker-compose.override.yml` añade `openmaic.yml` automáticamente. Sin él, la app usa el proveedor por defecto y la generación falla con «API key required for provider: anthropic». El comando largo con `-f docker-compose.yml -f practica-frances/compose.frances.yml` sigue funcionando igual.

Abrir **http://localhost:3000**.

**Idioma de las clases.** `docker-compose.override.yml` también define `OPENMAIC_LEARNER_PROFILE`, un perfil fijo del alumno que se añade a cada generación: explicaciones, diálogos y respuestas en español; el francés solo para lo que hay que practicar, con traducción. Para cambiarlo, se edita ese texto y se reconstruye. Las clases creadas antes conservan su idioma: hay que crearlas de nuevo.

Para pararlo: `docker compose down`. Las clases guardadas se conservan; `down -v` las borra.

## Arranque sin Docker (desarrollo)

```bash
cp practica-frances/env.local.ejemplo .env.local   # y poner la clave
pnpm install
pnpm db:up
OPENMAIC_CONFIG=practica-frances/openmaic.yml pnpm dev
```

## Primer uso

1. **Idioma de la interfaz.** En el menú de la cuenta (barra lateral), elegir **Español**. La preferencia queda guardada en el navegador.
2. **Comprobar voz y micrófono.** En los ajustes de modelos, en las pestañas de texto a voz y reconocimiento de voz, pulsar el botón de prueba. El navegador pedirá permiso para usar el micrófono la primera vez.
3. **Crear una clase.** El idioma de la clase se deduce de la petición, así que conviene decirlo de forma explícita. Ejemplo:

   > Crea una clase de francés nivel A1 sobre presentarse y saludar. Los diálogos y ejemplos en francés, las explicaciones de gramática en español. Incluye un diálogo para practicar en voz alta y preguntas para responder hablando.

4. **Practicar hablando.** En el aula, usar el micrófono para responder en francés a las preguntas del profesor y de los compañeros virtuales.

## Cambiar de proveedor

Si prefiero otro proveedor (por ejemplo Azure, que tiene voces nativas de Francia como `fr-FR-DeniseNeural`, o un servidor local), se declara en `providers` y se cambia el `slot` correspondiente. Los presets y opciones están en `packages/docs/content/docs/configuration.mdx`.

Si el servidor no arranca, el mensaje indica la línea exacta de `openmaic.yml` con el problema (por ejemplo, `OPENAI_API_KEY` sin definir).

## Si la compilación falla por memoria

La compilación de la app (`pnpm build`, línea 88 del `Dockerfile`) necesita unos 4 GB solo para Node. Si Docker se queda corto, falla con `JavaScript heap out of memory` o con `ResourceExhausted: cannot allocate memory`.

1. Docker Desktop → Settings → Resources → Memory: subir a **8 GB** o más y pulsar **Apply & restart**.
2. Parar lo que esté en marcha y compilar de nuevo:

   ```bash
   docker compose down
   docker compose up -d --build
   ```

## Mantener el fork actualizado

Esta carpeta y `docker-compose.override.yml` no modifican archivos del proyecto original (aparte de la línea de memoria del `Dockerfile`), así que traer los cambios de `THU-MAIC/OpenMAIC` (botón **Sync fork** en GitHub) no genera conflictos.
