# Recordly Local

**Grabador y editor de pantalla para Windows, sin cuenta y sin nube — basado en Recordly 2.0.**

Recordly Local es un fork de [Recordly](https://github.com/webadderallorg/Recordly) (AGPL-3.0) orientado a un caso concreto: **grabar y editar en tu propio PC, en Windows, sin registrarte, sin subir nada y sin depender de servicios externos.**

> Estado actual: **v2.0.0** (sincronizado con Recordly 2.0) · Windows 10/11 x64

---

## Novedades de Recordly 2.0 integradas en local

- **Captura nativa de Windows 2.0**: captura de **área seleccionada**, captura real de ventanas con menús/pop-ups, radio de esquina inteligente, hilo dedicado y ruta rápida NV12, además de cursores de redimensionado sincronizados.
- **Editor y línea de tiempo 2.0**: **máscara de pixelado** para ocultar datos sensibles, atajo de **zoom en vivo** durante la grabación (`Ctrl+Alt+Z`), selección por arrastre de zooms, borrado masivo, duplicado de elementos, recorte al playhead, importación de clips externos, recorte exacto en píxeles, niveles por pista de audio de origen y selector de resolución de vista previa.
- **Subtítulos animados locales con Parakeet v3**: transcripción 100 % offline con posicionamiento de subtítulos.
- **Cursor, cámara y fondos 2.0**: opción de puntero fijo, memoria de vista previa flotante de webcam, **fondo del escritorio**, nuevos selectores de color/degradado/cristal y presets de escena.
- **Exportación mejorada**: estimación de tamaño antes de exportar, optimización de GIF, mejoras de fiabilidad en MP4/GPU/NVENC con respaldo por software.
- **Proyectos portables y robustez**: revinculado automático de grabaciones movidas, guardado atómico resiliente en Windows y versión **portátil `.zip`** además del instalador `.exe`.

## Qué cambia respecto del proyecto original

### 100 % local, sin cuenta ni nube

| Eliminado | Motivo |
|---|---|
| Onboarding, sign-in y cuentas | No se requiere sesión ni Supabase |
| Sección "Shared", publicación por enlace y paywalls/billing | Todo funciona desbloqueado y 100 % en local |
| Envío remoto de feedback y anuncios externos | Cero telemetría ni tráfico saliente |
| Videos pesados de onboarding (`~31 MB`) | Instalador más ligero |

### Funciones exclusivas de Recordly Local

- **Atajos globales** (opcionales): iniciar/detener (`Ctrl+Alt+R`) y pausar/reanudar (`Ctrl+Alt+P`) sin enfocar la app.
- **FPS de captura configurables** (`30` o `60 fps`) y **proxy 1080p automático** para previsualizar vídeos 4K sin tirones (la exportación siempre usa el original).
- **Auto-stop** por minutos (sin contar pausas) y **aviso de poco espacio en disco**.
- **Gestión de almacenamiento**: espacio usado por grabaciones y limpieza segura a la **Papelera de reciclaje** con confirmación.
- **Teleprompter** integrado en ventana aparte, con velocidad y tamaño configurables.
- **Atajos de editor configurables**: deshacer, rehacer, inicio/fin y zoom de línea de tiempo.
- **Fondos optimizados en WebP** (máx. 2560 px) con migración automática desde proyectos antiguos.

---

## Requisitos

- Windows 10 u 11, 64 bits.
- No hace falta cuenta ni conexión a internet para grabar y editar.

## Instalación

1. Descarga el instalador o el paquete portátil desde **[Releases](../../releases)**:
   - Instalador: `Recordly-Local-2.0.0-windows-x64.exe`
   - Portátil (extraer y ejecutar): `Recordly-Local-2.0.0-windows-x64.zip`
2. Windows SmartScreen puede avisar que el archivo no está firmado: *Más información → Ejecutar de todas formas*. Este fork no tiene certificado de firma de código.

## Uso rápido

1. Abre **Recordly Local**; la barra de grabación aparece abajo.
2. Elige **pantalla completa**, **ventana** o **área**.
3. Pulsa **Grabar** (o `Ctrl+Alt+R` si activaste los atajos globales). Durante la grabación puedes marcar zooms en vivo con `Ctrl+Alt+Z`.
4. Pulsa **Detener** → se abre el editor para recortar, añadir zooms, pixelar zonas, generar subtítulos offline con Parakeet v3 y exportar.

Los videos se guardan en la carpeta de grabaciones que elijas en Ajustes.

## Compilar desde el código

```bash
npm ci --ignore-scripts
node node_modules/electron/install.js
node node_modules/esbuild/install.js
npm run install:ffmpeg
npm run rebuild:native
npm run build:platform-native-helpers
npm run build:win
```

Requiere **Node 24+**, **Visual Studio Build Tools** (MSVC + CMake + Ninja) y Python 3.11.

## Limitaciones conocidas

- **Sin nube ni cuentas**: no hay publicación por enlace ni biblioteca compartida.
- **Sin firma de código**: SmartScreen avisará la primera vez.
- **Exportación**: no se puede reanudar si cierras la app a mitad.

## Créditos y licencia

Este proyecto es un fork de **[Recordly](https://github.com/webadderallorg/Recordly)**, creado por sus autores originales. Todo el mérito del diseño y de la base del editor es suyo.

Se distribuye bajo **AGPL-3.0**, igual que el proyecto original. Las modificaciones de este fork son públicas en este repositorio, tal como exige la licencia. Consulta [LICENSE.md](LICENSE.md).

Los cambios respecto del original están documentados en [docs/WINDOWS_BACKLOG.md](docs/WINDOWS_BACKLOG.md).
