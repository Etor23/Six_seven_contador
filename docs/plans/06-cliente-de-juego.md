# Plan 06 — Cliente de juego: conectar el contador a la partida

> Estado: **propuesta**. Depende de: Plan 03 (reloj, API, Realtime) y Plan 04 (partida). Fase propuesta: 6.

## Objetivo
Que el contador que ya existe (cámara → MediaPipe → `core`) funcione dentro de una partida: cuente solo durante los 60 s, empiece en 0, no se reinicie solo, mande su conteo y dibuje el marcador, el temporizador y el 3-2-1.

**La lógica de conteo (`cycleCounter`, `eligibility`, `player`) no cambia.** Solo se controla *cuándo* se usa.

## Dónde se programa
| Archivo | Qué hace |
|---|---|
| `src/core/match.ts` | **Puro**: fase visible de la partida y si se cuenta este cuadro |
| `src/core/session.ts` | Cambio pequeño: opción para **desactivar el reinicio automático** (D19) |
| `src/core/scoreReporter.ts` | **Puro**: decide cuándo mandar el conteo en vivo (500 ms) y el oficial (1 s) |
| `src/app/gameLoop.ts` | El loop de cámara que hoy está en `main.ts`, convertido en algo que se arranca y se detiene |
| `src/app/cameraService.ts` | Abre la cámara y el detector **una vez** y los reutiliza entre partidas |
| `src/app/battleController.ts` | Orquesta: avisos + loop de cámara + `core` + API + render |
| `src/render/battleHud.ts` | Marcador (Tú / Rival), temporizador, 3-2-1, "¡YA!", "¡Tiempo!" |
| `src/main.ts` | Pasa a ser solo el arranque de la app (router + servicios) |

## `src/core/match.ts` (puro)
```ts
type MatchPhase =
  | { kind: 'waitingReady' }
  | { kind: 'countdown'; secondsLeft: 3 | 2 | 1 }
  | { kind: 'go' }                     // "¡YA!" el primer medio segundo
  | { kind: 'playing'; msLeft: number }
  | { kind: 'collecting' }             // terminó, esperando el resultado
  | { kind: 'ended' };

function matchPhase(window: MatchWindow | null, t: number): MatchPhase;
function shouldCount(window: MatchWindow, t: number): boolean;   // startsAt ≤ t < endsAt
```
- `MatchWindow = { startsAt, endsAt }` ya traducidos a la línea de tiempo local (`performance`) con el desfase del Plan 03. Así se comparan directo con el `t` de cada cuadro de la cámara.
- Recibe el tiempo como parámetro, como el resto de `core`. Lleva pruebas.

## Cómo se cuenta durante la partida
1. **Antes de empezar** (`waitingReady`, `countdown`): se corre `stepSession` para mostrar el esqueleto y los mensajes guía ("Aléjate un poco…"), pero el conteo **no se muestra** y se descarta.
2. **En `startsAt`**, en el primer cuadro con `t ≥ startsAt`: `resetCount(session)`. El conteo arranca en 0 para los dos al mismo tiempo. La elegibilidad se conserva: quien ya estaba bien colocado cuenta desde el primer movimiento.
3. **Durante `playing`**: `stepSession(session, person, t, { autoReset: false })`.
   - Sin reinicio automático: salir de cuadro 6 s **conserva** el conteo.
   - La barra espaciadora **no** reinicia en partida.
   - Si la persona no es elegible, no suma (igual que hoy) y el mensaje guía dice qué corregir.
4. **En `endsAt`**: el conteo se congela. Un ciclo a medias no cuenta. Se manda `POST /final`.

## Envío del conteo
| Qué | Por dónde | Cada cuánto | Para qué |
|---|---|---|---|
| Conteo en vivo | Supabase Realtime, canal `match:<id>` | 500 ms si cambió | Que el rival lo vea moverse |
| Conteo oficial | `POST /api/matches/:id/score { count, seq }` | 1 s, **aunque no cambie** | Lo que cuenta para el resultado y la señal de "sigo aquí" |
| Conteo final | `POST /api/matches/:id/final { count }` | Una vez, en `endsAt` | Cierra la partida |

- Las peticiones HTTP no bloquean el loop de cámara: se lanzan y se olvidan; si una falla, la siguiente lleva el conteo actualizado.
- La pantalla muestra **el conteo local** de inmediato, sin esperar al servidor.
- El conteo del rival se pinta con lo último que llegó por el canal. Al terminar, el marcador se reemplaza por el **oficial** de `match.ended`.

## Si el rival abandona (D23)
- Al llegar `match.opponentLeft { frozenScore }`: aviso pequeño arriba, "Pepe_67 abandonó la partida", y su marcador queda fijo en `frozenScore` con una marca de "abandonó".
- **Nada más cambia:** el temporizador sigue, mi conteo sigue y la partida termina a los 60 s como siempre.
- Debajo del aviso, mientras no lo supere: "Supera sus 12 para ganar". Al superarlo: "¡Vas ganando!".

## Si yo abandono
- Al pulsar **Salir** (con confirmación) se llama `POST /leave`, se detiene el loop de cámara y se va a una pantalla de espera: "Abandonaste la partida. Tu conteo quedó en 12". Cuando llega `match.ended`, se muestra el resultado.

## Reconexión durante la partida
- Si se cae el internet, el loop de cámara **sigue contando** y la pantalla dice "Reconectando…".
- Al volver, el siguiente `POST /score` manda el conteo actual. La API lo acepta si es plausible (Plan 08) y si no pasaron 10 s. Si pasaron, la API ya me marcó como abandono: la pantalla pasa a "Perdiste la conexión por más de 10 s. Tu conteo quedó en 12" y espera el resultado.
- Si la página se recargó: `GET /api/me` devuelve la partida activa, se reabre la cámara y el conteo sigue desde el último que aceptó la API.

## Cambios en archivos existentes
| Archivo | Cambio |
|---|---|
| `src/core/session.ts` | `stepSession(state, person, t, options?)` con `autoReset` (por defecto `true`, así Práctica no cambia). Pruebas nuevas |
| `src/main.ts` | Lo que hoy es `run()` se mueve a `gameLoop.ts`; `main.ts` arranca router y servicios |
| `src/render/renderer.ts` | Sin cambios de lógica; `battleHud.ts` dibuja encima |
| `src/config.ts` | Reexporta `shared/gameRules.ts` para que todo siga en un solo lugar |
| Teclas `D` y `R` | Siguen funcionando en partida (debug y grabación) |

## Rendimiento (hardware objetivo)
- Un mensaje cada 500 ms por WebSocket y una petición por segundo no afectan los fps.
- Las pantallas de menú no corren el loop de cámara; solo la revisión de cámara y la batalla.
- La cámara y el detector se abren una vez y se reutilizan: abrir MediaPipe en cada partida tarda segundos.
- Los fps de la cámara y el aviso de poca luz siguen visibles en partida.

## Pasos
1. `autoReset` en `session.ts` + pruebas.
2. `match.ts` + pruebas (bordes exactos en `startsAt` y `endsAt`).
3. `scoreReporter.ts` + pruebas.
4. Sacar el loop de `main.ts` a `gameLoop.ts` y `cameraService.ts` sin cambiar el comportamiento de Práctica.
5. `battleController.ts` + `battleHud.ts`.
6. Probar con la partida forzada del Plan 04.

## Criterios de aceptación
- [ ] Práctica funciona exactamente igual que antes (todas las pruebas actuales en verde).
- [ ] Six sevens hechos durante el 3-2-1 no cuentan; el conteo empieza en 0 en el "¡YA!".
- [ ] Salir de cuadro 6 s durante la partida conserva el conteo.
- [ ] Si el rival abandona, sale el aviso, su marcador queda fijo y yo sigo contando hasta los 60 s.
- [ ] Un ciclo terminado 100 ms después del final no cuenta.
- [ ] Un fixture grabado, reproducido dentro de una ventana de partida simulada, da el mismo conteo que en Práctica.
- [ ] Los fps de inferencia en partida no bajan más de 2 respecto a Práctica.

## Pruebas
- Unitarias: `match`, `scoreReporter`, `session` con `autoReset: false`.
- Reproducir fixtures de `tests/fixtures/` dentro de una ventana de partida simulada.
