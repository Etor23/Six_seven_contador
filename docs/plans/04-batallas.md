# Plan 04 — Funcionamiento de las batallas

> Estado: **propuesta**. Depende de: Plan 01 (cuentas) y Plan 03 (API + tiempo real). Fase propuesta: 6. El Plan 05 decide **cómo** se crea una partida; este plan decide **qué pasa** desde que existe hasta que termina.

## Objetivo
Una partida entre dos jugadores: los dos confirman que están listos, ven la misma cuenta regresiva 3-2-1, tienen 60 s para hacer six sevens, ven el conteo del rival en vivo, y el servidor declara ganador o empate y lo suma a los perfiles.

## Dónde se programa
| Archivo | Qué hace |
|---|---|
| `shared/gameRules.ts` | Tiempos de la partida, compartidos por cliente y servidor (tabla de abajo) |
| `shared/matchMachine.ts` | **Lógica pura**: `stepMatch(state, event, now) → { state, effects }` |
| `shared/scoreValidator.ts` | **Puro**: acepta o recorta cada conteo que llega (Plan 08) |
| `shared/matchResult.ts` | **Puro**: ganador o empate (también con conteo congelado por abandono); cambios de estadísticas |
| `supabase/migrations/0004_matches.sql` | Tabla `matches` |
| `server/services/matchService.ts` | Bloquea la fila → `stepMatch` → guarda → ejecuta los efectos (avisos, estadísticas) |
| `server/routes/matches.ts` | Rutas de la partida |

## Reglas del juego (`shared/gameRules.ts`)
| Constante | Valor | Para qué |
|---|---|---|
| `MATCH_DURATION_MS` | 60 000 | Duración de la partida |
| `COUNTDOWN_MS` | 3 000 | El 3… 2… 1… |
| `COUNTDOWN_LEAD_MS` | 1 500 | Margen para que el aviso llegue a los dos (pasa por Supabase) antes del 3 |
| `READY_TIMEOUT_MS` | 20 000 | Tiempo para que los dos confirmen que están listos |
| `LIVE_SCORE_INTERVAL_MS` | 500 | Conteo en vivo por Supabase Realtime (solo para mostrar) |
| `SCORE_REPORT_INTERVAL_MS` | 1 000 | Conteo oficial a la API (también sirve de "sigo aquí") |
| `FINAL_SCORE_GRACE_MS` | 3 000 | Espera tras el final para recibir el conteo final de los dos |
| `ABANDON_AFTER_MS` | 10 000 | Sin ningún reporte por este tiempo durante la partida = abandono (su conteo se congela, D23) |

## Sin servidor encendido: plazos en vez de temporizadores
Vercel no deja un proceso corriendo con temporizadores. Por eso **la partida guarda sus plazos** en la base de datos y la API los revisa **cada vez que llega cualquier petición** sobre esa partida:

1. Abre una transacción y bloquea la fila: `SELECT … FROM matches WHERE id = $1 FOR UPDATE`. Así dos peticiones simultáneas (los dos jugadores a la vez) no se pisan.
2. Aplica `stepMatch(state, { type: 'tick' }, now)`: si ya pasó `ready_deadline`, `starts_at` o `ends_at`, cambia de estado.
3. Aplica el evento de la petición (`ready`, `score`, `final`, `leave`).
4. Guarda y ejecuta los efectos (avisos por Supabase, estadísticas) **después** de confirmar la transacción.

Los clientes llaman a la API justo en los momentos clave (al vencer un plazo, a los 60 s, cada segundo con el conteo), así que la partida avanza sola mientras alguien esté conectado. Si los dos desaparecen, la partida queda colgada en la base de datos y se cierra la próxima vez que cualquiera de los dos abra la app (`GET /api/me` aplica el `tick`).

`stepMatch` no sabe nada de Postgres ni de Vercel: recibe estado, evento y hora, y devuelve estado y efectos. Toda la partida se prueba con eventos inventados.

## Estados de la partida
```
           partida creada (Plan 05)
                │
                ▼
         ┌──────────────┐  alguien no confirma antes de ready_deadline / se va
         │ WAITING_READY│──────────────────────────────────────▶ CANCELLED (no cuenta)
         └──────────────┘
                │ los dos mandan "listo"
                ▼
         ┌──────────────┐  alguien se va
         │  COUNTDOWN   │──────────────────────────────────────▶ CANCELLED (no cuenta)
         └──────────────┘
                │ now ≥ starts_at
                ▼
         ┌──────────────┐  uno pulsa Salir / sin reportes por 10 s:
         │   PLAYING    │  su conteo se congela, el otro recibe el aviso
         └──────────────┘  y SIGUE jugando (la partida no termina)
                │ now ≥ ends_at
                ▼
         ┌──────────────┐
         │  COLLECTING  │  espera el conteo final de los dos, máximo 3 s
         └──────────────┘
                │ llegan los dos finales, o now ≥ ends_at + 3 s
                ▼
             FINISHED (time) → estadísticas + aviso match.ended
```

## Tabla `matches`
```
matches
  id                uuid PK
  mode              text   -- 'friend' | 'random'
  status            text   -- 'waiting_ready' | 'countdown' | 'playing' | 'collecting' | 'finished' | 'cancelled'
  player1_id        uuid FK profiles
  player2_id        uuid FK profiles
  player1_ready     bool
  player2_ready     bool
  player1_score     int    -- último conteo aceptado
  player2_score     int
  player1_seq       int    -- último seq aceptado
  player2_seq       int
  player1_seen_at   timestamptz  -- último reporte (para detectar abandono)
  player2_seen_at   timestamptz
  player1_final     bool
  player2_final     bool
  player1_left_at   timestamptz null  -- abandonó: desde aquí su conteo queda congelado
  player2_left_at   timestamptz null
  ready_deadline    timestamptz
  starts_at         timestamptz null
  ends_at           timestamptz null
  result            text null  -- 'player1' | 'player2' | 'draw'
  end_reason        text null  -- 'time' | 'opponent_left' | 'ready_timeout' | 'cancelled_before_start' | 'both_left'
  flagged           bool default false  -- se recortó algún conteo (Plan 08)
  created_at        timestamptz
  finished_at       timestamptz null
```
Índice único parcial: un usuario solo puede estar en **una partida no terminada** a la vez.

## API de la partida
| Método y ruta | Cuerpo | Qué hace |
|---|---|---|
| `GET /api/matches/:id` | — | Estado actual (también aplica `tick`). Sirve para volver tras recargar |
| `POST /api/matches/:id/ready` | — | "Estoy listo" |
| `POST /api/matches/:id/score` | `{ count, seq }` | Conteo oficial, cada 1 s durante la partida |
| `POST /api/matches/:id/final` | `{ count }` | Conteo final al terminar los 60 s |
| `POST /api/matches/:id/leave` | — | Salir (antes de empezar = cancelar; jugando = abandono: se congela mi conteo y el rival sigue) |

## Paso a paso
1. **Partida creada** (por invitación o por cola, Plan 05). La API manda a los dos `match.found { matchId, mode, opponent: { username, wins }, readyDeadline }` por `user:<id>`.
2. **Listo.** El cliente abre la cámara (o la reutiliza), entra al canal `match:<id>` y manda `ready` cuando: cámara y detector cargaron **y** la persona fue elegible al menos una vez. Así nadie arranca sin estar frente a la cámara.
3. **Cuenta regresiva.** Al llegar el segundo `ready`: `starts_at = now + COUNTDOWN_LEAD_MS + COUNTDOWN_MS` y `ends_at = starts_at + MATCH_DURATION_MS`. Aviso `match.countdown` a los dos. Cada cliente dibuja el 3-2-1 con su reloj sincronizado (Plan 03), así las pantallas coinciden aunque el aviso llegue a uno un poco antes. La respuesta HTTP de `ready` también trae `starts_at`, por si el aviso tarda.
4. **Jugando.** El cliente cuenta solo dentro de `[starts_at, ends_at]` (Plan 06):
   - Cada 500 ms, si cambió, manda su conteo por `match:<id>` → el rival lo ve en vivo.
   - Cada 1 s manda `POST /score` → la API lo valida (`scoreValidator`) y lo guarda. Es el conteo **oficial** y la señal de que sigue conectado.
5. **Fin.** En `ends_at` el cliente congela su conteo y manda `POST /final`. La API espera hasta 3 s los dos finales; si uno no llega, usa su último conteo aceptado. El cliente que termina de esperar vuelve a llamar a `GET /api/matches/:id` a los 3 s para forzar el cierre.
6. **Resultado.** `matchResult.ts` decide: mayor conteo gana; iguales es **empate**. En **la misma transacción** se cierra la partida y se actualizan `wins/losses/draws`. Aviso `match.ended` a cada uno con su punto de vista (`win` / `loss` / `draw`, `yourScore`, `opponentScore`, `stats`).

## Conteo válido
- Solo cuentan los `score` y `final` que llegan en `PLAYING` o `COLLECTING`, con `seq` creciente.
- El conteo **nunca baja**.
- Subidas imposibles se recortan (`scoreValidator`, Plan 08).
- El resultado usa los conteos **guardados por la API**, no los del canal en vivo (esos se pueden falsificar más fácil y solo se muestran).

## Desconexiones y abandono (D23)
**Regla:** si un jugador abandona a media partida, **la partida sigue para el otro** hasta los 60 s. El que abandonó se queda con el conteo que tenía al irse. Al final se comparan los conteos como siempre.

| Cuándo | Qué pasa |
|---|---|
| Antes de empezar (`WAITING_READY`, `COUNTDOWN`) | Pulsa Salir o vence el plazo de listo → **cancelada**; no cuenta para nadie. En aleatoria, el que sí estaba listo vuelve al frente de la cola (Plan 05) |
| Durante `PLAYING`, se cae el internet menos de 10 s | No es abandono. El rival ve "Tu rival se está reconectando…". Su cámara **sigue contando**; al volver manda su conteo y sigue. El reloj **no** se detiene |
| Durante `PLAYING`, 10 s sin ningún `POST /score` | **Abandono:** se guarda `left_at` y su conteo queda **congelado** en el último aceptado. El otro recibe el aviso `match.opponentLeft { frozenScore }` y **sigue jugando** |
| Botón "Salir" durante `PLAYING` | Abandono inmediato, igual que arriba. No puede volver a esa partida |
| Vuelve después de abandonar | La API rechaza sus conteos; su pantalla muestra "Abandonaste la partida" y espera el resultado |
| Los dos abandonan | La partida termina en ese momento y se **cancela**; no cuenta para nadie |
| Durante `COLLECTING` | Se usa el último conteo aceptado; termina normal |

**Resultado con abandono** (`matchResult.ts`): **quien abandona nunca gana**. Se compara el conteo final del que se quedó con el conteo congelado del que se fue:
- El que se quedó hizo **más** → gana el que se quedó.
- Hizo **lo mismo o menos** → **empate**.

Ejemplo: A lleva 12 y cierra la pestaña a los 25 s. B lleva 9, ve "Pepe_67 abandonó la partida (se quedó en 12)" y sigue. Si B termina con 13 o más, gana B; con 12 o menos, empate.

## Estadísticas
| Resultado | Ganador | Perdedor |
|---|---|---|
| Conteos distintos, sin abandono | `wins + 1` | `losses + 1` |
| Abandono y el que se quedó lo superó | `wins + 1` (el que se quedó) | `losses + 1` (el que se fue) |
| Empate (incluye abandono sin superarlo) | `draws + 1` | `draws + 1` |
| Cancelada | — | — |

Aplica a **los dos modos**, amigos y aleatoria (D22).

## Revancha (solo entre amigos)
Tras `match.ended`, "Revancha" manda una invitación nueva al mismo rival (Plan 05).

## Pasos
1. `shared/gameRules.ts`.
2. `shared/matchMachine.ts` con todos los estados + pruebas de cada transición y cada plazo.
3. `shared/matchResult.ts` + pruebas.
4. Migración `0004_matches.sql` + esquema Drizzle.
5. `matchService.ts` (transacción con `FOR UPDATE`, efectos después del commit) + rutas.
6. **Partida forzada en desarrollo:** `POST /api/dev/match` (solo en el proyecto de desarrollo) crea una partida entre dos usuarios de prueba, para probar todo antes del Plan 05.
7. Volver a la partida tras recargar (`GET /api/me` → `activeMatch`).

## Criterios de aceptación
- [ ] En dos laptops, el 3-2-1 y el "¡YA!" salen al mismo tiempo a simple vista.
- [ ] El conteo del rival se actualiza en mi pantalla con menos de 1 s de retraso.
- [ ] A los 60 s los dos ven el mismo resultado y el mismo marcador.
- [ ] 15 contra 15 es empate y los dos suman un empate.
- [ ] Recargo la página a los 20 s de partida: vuelvo a la misma partida con mi conteo.
- [ ] Cierro la pestaña a los 30 s con 12: a los ~10 s mi rival ve el aviso de abandono, sigue jugando hasta los 60 s y gana si termina con más de 12; con 12 o menos, empate.
- [ ] Pulso Salir con 12 y vuelvo a abrir la app: no puedo seguir sumando en esa partida.
- [ ] Una batalla entre amigos suma al perfil igual que una aleatoria.
- [ ] Un six seven hecho después del final no cambia el resultado.
- [ ] Los dos mandan "listo" en el mismo instante: la partida arranca una sola vez.

## Pruebas
- Unitarias de `matchMachine`: cada transición, plazos vencidos con `tick`, eventos fuera de orden, eventos de una partida terminada, `seq` repetido.
- Unitarias de `matchResult` y de los cambios de estadísticas.
- De la API: una partida completa con dos usuarios simulados y conteos programados; dos `ready` simultáneos (Plan 09).
