# Arquitectura — Contador 67

## 1. Capas
```
Cámara (getUserMedia)
   │  cuadro de video + timestamp
   ▼
[detection]  Adaptador MediaPipe Pose Landmarker
   │  Person[]  (formato propio, ya en coordenadas de pantalla en espejo)
   ▼
[core]       Lógica pura (sin DOM, sin MediaPipe)
   │   dedupe → eligibility → playZone → sideAssignment → cycleCounter (x2) → gameState
   │  GameSnapshot
   ▼
[render]     Canvas 2D: video, esqueletos, línea central, contadores, mensajes, debug
```
La lógica de `core` **no sabe** de dónde vienen los datos: lo mismo pueden ser de la cámara en vivo que de un JSON grabado. Eso permite probar todo sin cámara y cambiar de detector en el futuro (por ejemplo, a YOLO) tocando solo el adaptador.

## 2. Estructura de carpetas propuesta
```
contador-67/
├─ CLAUDE.md
├─ docs/
├─ public/
│  └─ mediapipe/            # pose_landmarker_full.task (+ lite) y archivos WASM, servidos localmente
├─ src/
│  ├─ main.ts               # arranque: cámara, detector, loop
│  ├─ config.ts             # TODOS los umbrales y tiempos
│  ├─ camera/
│  │  ├─ camera.ts          # getUserMedia, loop con requestVideoFrameCallback
│  │  ├─ meters.ts          # medidores de fps y de duración (ventana deslizante)
│  │  └─ frameTimestamp.ts  # timestamp del cuadro (captureTime), siempre creciente
│  ├─ detection/
│  │  ├─ poseDetector.ts    # crea el PoseLandmarker, llama detectForVideo
│  │  └─ toPersons.ts       # convierte el resultado de MediaPipe a Person[] (espejo incluido)
│  ├─ core/
│  │  ├─ types.ts           # Person, Keypoint, PlayerState, GameSnapshot, etc.
│  │  ├─ geometry.ts        # ancho de hombros, ángulo de codo, punto medio
│  │  ├─ primaryPerson.ts   # solo Fases 1–2: la persona elegible más cercana; lo reemplaza sideAssignment
│  │  ├─ dedupe.ts          # fusión de poses duplicadas (D14)
│  │  ├─ eligibility.ts     # requisito de cara y torso + histéresis de cuadros
│  │  ├─ player.ts          # estado de un jugador: elegibilidad + ciclo (stepPlayer)
│  │  ├─ playZone.ts        # filtro por tamaño mínimo
│  │  ├─ sideAssignment.ts  # Jugador 1 = izquierda, Jugador 2 = derecha
│  │  ├─ cycleCounter.ts    # máquina de estados del 6-7 por jugador
│  │  └─ gameState.ts       # WAITING/COUNTDOWN/PLAYING/PLAYER_MISSING/BLOCKED + reloj de anomalía
│  ├─ render/
│  │  ├─ renderer.ts
│  │  └─ debugPanel.ts
│  └─ recording/
│     ├─ recorder.ts        # grabar Person[] por cuadro
│     └─ download.ts        # descargar el JSON
├─ scripts/
│  └─ copy-mediapipe-wasm.mjs  # copia el WASM de node_modules a public/ (antes de dev y build)
└─ tests/
   ├─ core/*.test.ts        # + synthetic.ts (generador de movimiento) y replay.ts (carga fixtures)
   └─ fixtures/*.json       # sesiones reales: <nombre>_<conteo a mano>.json
```

## 3. Modelo de datos (formato propio)
**Keypoint**
| Campo | Tipo | Nota |
|---|---|---|
| `x`, `y` | number | Coordenadas **en píxeles de la pantalla mostrada (en espejo)**. y crece hacia abajo |
| `visibility` | number | 0–1, sale de MediaPipe |

**Person**
| Campo | Tipo |
|---|---|
| `keypoints` | registro con nombres: `nose`, `leftEye`, `rightEye`, `leftShoulder`, `rightShoulder`, `leftElbow`, `rightElbow`, `leftWrist`, `rightWrist`, `leftHip`, `rightHip` |

**Frame** (lo que entra a `core` y lo que se graba)
| Campo | Tipo |
|---|---|
| `t` | number. Timestamp en ms del cuadro, que viene de `requestVideoFrameCallback` |
| `persons` | Person[] |

**PlayerState** (uno por lado), en `core/player.ts`: `{ cycle, eligibility }`
| Campo | Descripción |
|---|---|
| `cycle.count` | Six sevens acumulados en la ronda |
| `cycle.phase` | `'A' \| 'B' \| null`: última fase válida |
| `cycle.validSwitches` | Cambios válidos dentro del ciclo actual (0 o 1) |
| `cycle.lastSwitchT` | Timestamp del último cambio válido (o de la entrada a la primera fase) |
| `eligibility.eligible` | Si ya pasó el margen de cuadros |
| `eligibility.eligibleStreak` / `ineligibleStreak` | Contadores de cuadros para la histéresis |
| `eligibility.reason` | Motivo de no elegibilidad del cuadro actual (`absent`, `face`, `shoulders`, `hips`, `arms`); el debug lo muestra en español |

**GameSnapshot**: lo que lee el renderer. Incluye el estado del juego, los dos `PlayerState`, los segundos restantes de la anomalía o de la cuenta regresiva, y el mensaje a mostrar.

## 4. Índices de MediaPipe Pose (33 puntos) que se usan
| Nombre propio | Índice MediaPipe |
|---|---|
| nose | 0 |
| leftEye | 2 |
| rightEye | 5 |
| leftShoulder | 11 |
| rightShoulder | 12 |
| leftElbow | 13 |
| rightElbow | 14 |
| leftWrist | 15 |
| rightWrist | 16 |
| leftHip | 23 |
| rightHip | 24 |

"Left" y "right" son los **del cuerpo de la persona**, no los de la imagen. Para el conteo da igual cuál es A y cuál B, porque el ciclo es simétrico.

## 5. Espejo: una sola conversión, en un solo lugar
- MediaPipe procesa el cuadro **sin espejo** y devuelve x normalizada en [0,1].
- `toPersons.ts` convierte a pantalla: `x_pantalla = (1 − x) × anchoCanvas` y `y_pantalla = y × altoCanvas`.
- A partir de ahí **todo** (asignación por lado, dibujo, pruebas) usa coordenadas de pantalla. El video se dibuja con `scale(-1, 1)`.
- No vuelvas a aplicar el espejo en ningún otro lugar. Es la fuente de error más probable.

## 6. Loop por cuadro
1. Se usa `video.requestVideoFrameCallback` para procesar **cada cuadro nuevo una sola vez**. Se cuentan los callbacks por segundo para obtener los fps reales de la cámara.
2. Se llama a `poseLandmarker.detectForVideo(video, t)` con un `t` que siempre aumenta. Se mide cuánto tarda para obtener los fps de la inferencia.
3. `toPersons` → `Frame`.
4. `core.step(snapshotAnterior, frame) → snapshotNuevo` (función pura).
5. Si la grabación está activa, se agrega el `Frame` al buffer.
6. El renderer dibuja el video, el snapshot y, si está activo, el panel debug.

Cámara: `getUserMedia({ video: { width: 1280, height: 720, frameRate: { ideal: 60 } } })`. Esta webcam dará 30, pero si algún día se conecta una cámara de 60 fps, se aprovecha sin tocar nada.

## 7. Configuración de MediaPipe
| Opción | Valor |
|---|---|
| Modelo | `pose_landmarker_full.task`. Si los fps de inferencia quedan debajo de 30 con 3 personas, cambiar a `lite` |
| `delegate` | `GPU` |
| `runningMode` | `VIDEO` |
| `numPoses` | `3` (hace falta ver a la 3.ª persona para bloquear) |
| `minPoseDetectionConfidence` | 0.5 |
| `minPosePresenceConfidence` | 0.5 |
| `minTrackingConfidence` | 0.5 |
| `outputSegmentationMasks` | `false` |

## 8. Parámetros iniciales (`src/config.ts`), todos por calibrar
| Parámetro | Valor inicial | Razonamiento |
|---|---|---|
| `MIN_VISIBILITY` | 0.6 | Requisito de cara y torso |
| `ELIGIBILITY_ENTER_FRAMES` | 5 | ~170 ms a 30 fps |
| `ELIGIBILITY_EXIT_FRAMES` | 10 | ~330 ms; tolera parpadeos del detector |
| `MIN_SHOULDER_WIDTH_PX` | 80 | Un jugador a 2.5 m mide ~140 px; a 6 m o más mide menos de 70 |
| `HALF_THRESHOLD` | 0.25 | En unidades de ancho de hombros. Debe quedar en ~60% del movimiento típico para no perder picos a 30 fps |
| `ELBOW_ANGLE_MIN` / `MAX` | 30° / 160° | Codo de la mano de arriba doblado; descarta brazos rectos (D13). En las grabaciones reales la mano de arriba queda en ~50–60° y la de abajo en ~165–175° |
| `DUPLICATE_MAX_DISTANCE` | 0.5 | En anchos de hombros. Los duplicados reales quedaron a menos de ~0.45; dos jugadores lado a lado quedan a más de 1 (D14). Se calibra en la Fase 2 |
| `WRIST_ABOVE_SHOULDER_MAX` | 0.75 | En unidades de ancho de hombros, arriba del hombro |
| `HALF_CYCLE_MIN_MS` | 50 | Rechaza ruido de un cuadro |
| `HALF_CYCLE_MAX_MS` | 1000 | Más lento que eso no es un 6-7 |
| `COUNTDOWN_MS` | 3000 | |
| `BLOCK_CONFIRM_MS` | 1000 | Evita bloqueos por una detección falsa de un instante |
| `ANOMALY_TIMEOUT_MS` | 5000 | Regla de los 5 s |
| `LOW_FPS_WARNING` | 25 | Aviso de poca luz o cámara lenta |

**No suavizar la señal `d` con filtros de promedio:** a 30 fps cualquier suavizado retrasa y aplana los picos. Del ruido se encarga el margen de tolerancia de los umbrales, no un filtro.

## 9. Estrategia de pruebas
- **Pruebas unitarias de `core`** con datos sintéticos: generar secuencias de `Frame` (por ejemplo, una onda senoidal en las muñecas a 1, 3 y 5 ciclos por segundo, muestreada a 30 fps) y verificar el conteo exacto.
- Casos obligatorios:
  - N ciclos a distintas velocidades dan N.
  - Brazos rectos dan 0.
  - Movimiento muy lento (más de `HALF_CYCLE_MAX_MS` por mitad) da 0.
  - Una pérdida de elegibilidad a mitad del ciclo descarta el ciclo parcial pero conserva el contador.
  - `PLAYER_MISSING` de 4.9 s continúa; de 5 s reinicia.
  - Pasar de `BLOCKED` a `PLAYER_MISSING` no reinicia el reloj.
  - 2 personas en el mismo lado se tratan como `PLAYER_MISSING`.
  - Una persona chica al fondo se ignora.
  - Más de 2 personas en la zona por menos de `BLOCK_CONFIRM_MS` no bloquea.
- **Fixtures reales:** los JSON grabados con la tecla `R` se guardan en `tests/fixtures/` como `<nombre>_<conteo>.json`, donde el conteo es el contado a mano. Las pruebas exigen ±1 (0 exacto si el esperado es 0). Así se calibran los umbrales de forma reproducible. Un fixture con el conteo en duda se salta en `tests/core/fixtures.test.ts` (lista `UNCONFIRMED`) hasta recontarlo.
- Formato de grabación: `{ version: 1, width, height, frames: Frame[] }`.
