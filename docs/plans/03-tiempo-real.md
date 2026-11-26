# Plan 03 — Conexión en línea (API + tiempo real)

> Estado: **propuesta**. Depende de: Plan 01 (sesión). Fase propuesta: 5. Lo usan los planes 02, 04, 05 y 06.

## Objetivo
Que el cliente hable con el servidor de dos formas:
1. **API HTTP** (`/api/*` en Vercel) para **todo lo que cambia algo**: mandar solicitudes, retar, entrar a la cola, decir "listo", reportar el conteo. La API valida y decide.
2. **Supabase Realtime** (un WebSocket administrado por Supabase) para **enterarse al instante**: avisos, quién está en línea y el conteo del rival en vivo.

Además, un **reloj sincronizado** para que la cuenta regresiva salga igual en las dos laptops.

## Por qué así (y no un WebSocket propio)
Las funciones de Vercel no guardan memoria entre peticiones y, en el plan gratuito, un WebSocket propio se corta a los 5 minutos y cada conexión puede caer en una instancia distinta. Supabase Realtime resuelve justo eso: mantiene las conexiones, reparte los mensajes y da presencia, gratis hasta 200 conexiones simultáneas.

**Regla de oro:** los avisos en tiempo real son solo **avisos**. La verdad está en la base de datos y se consulta por la API. Si un aviso se pierde (por ejemplo, el wifi se cayó un segundo), el cliente vuelve a pedir el estado y no se rompe nada.

## Dónde se programa
| Archivo | Qué hace |
|---|---|
| `shared/protocol.ts` | Esquemas Zod de la API **y** de cada aviso en tiempo real (unión por `type`) |
| `shared/clockSync.ts` | **Puro**: elige la mejor muestra y calcula el desfase |
| `server/routes/time.ts` | `GET /api/time` → `{ serverTime }` |
| `server/realtime/notify.ts` | La API manda avisos a `user:<id>` y `match:<id>` (con la clave de servicio, por HTTP) |
| `supabase/migrations/0003_realtime.sql` | Reglas de acceso a los canales (abajo) |
| `src/net/realtime.ts` | Cliente: se une a los canales, valida cada aviso con Zod, lo pasa al `store` |
| `src/net/presence.ts` | Cliente: anuncia mi estado y calcula qué amigos están en línea |
| `src/net/clock.ts` | Cliente: mide el desfase y da la "hora del servidor" |
| `src/net/api.ts` | Cliente HTTP: token, tiempo de espera, reintento de lo que se puede repetir |

## Canales de Supabase Realtime
Todos son **privados**: solo entra quien tiene sesión, y las reglas de `0003_realtime.sql` (RLS sobre `realtime.messages`) deciden quién puede escuchar o escribir en cada uno.

| Canal | Quién entra | Para qué | Quién escribe |
|---|---|---|---|
| `user:<userId>` | Solo ese usuario | Avisos personales | **Solo la API** |
| `lobby` | Cualquier usuario con sesión | **Presence**: quién está en línea y si está libre, en cola o en partida | Cada cliente su propio estado |
| `match:<matchId>` | Solo los dos jugadores | Conteo en vivo del rival y si sigue conectado | Cada jugador su conteo; la API los avisos de la partida |

Todo viaja por **un solo WebSocket** por pestaña; los canales se multiplexan dentro.

## Avisos (tipos)
**En `user:<userId>`** (los manda la API)
| type | Datos | Plan |
|---|---|---|
| `friend.requestReceived` / `requestAccepted` / `removed` | ver Plan 02 | 02 |
| `battle.inviteReceived` / `inviteCancelled` / `inviteDeclined` / `inviteExpired` | `invite` | 05 |
| `match.found` | `matchId, mode, opponent, readyDeadline` | 04 |
| `match.countdown` | `matchId, startsAt, endsAt` (hora del servidor) | 04 |
| `match.opponentLeft` | `matchId, frozenScore` | 04 (D23: el rival abandonó; la partida sigue) |
| `match.ended` | `matchId, result, yourScore, opponentScore, reason, stats` | 04 |
| `match.cancelled` | `matchId, reason` | 04 |

**En `match:<matchId>`**
| type | Datos | Quién |
|---|---|---|
| `score` | `userId, count` | Cada jugador, cada 500 ms si cambió (solo para mostrar; el oficial va por la API, Plan 04) |
| Presence | `userId` | Cada jugador; si el rival sale de la presencia, la UI muestra "Tu rival se está reconectando…". El abandono definitivo lo decide la API a los 10 s (`match.opponentLeft`) |

**Presence en `lobby`**: cada cliente anuncia `{ userId, status: 'idle' | 'queue' | 'match' }`. El cliente filtra a sus amigos para pintar el punto verde y activar "Retar".

## Reloj sincronizado (clave para el 3-2-1)
El reloj de cada laptop puede estar adelantado o atrasado varios segundos. Por eso la API manda la hora de inicio **en su reloj**, y cada cliente la traduce al suyo.

1. Al iniciar sesión y otra vez al encontrar partida, el cliente llama 6 veces a `GET /api/time` con `clientTime = performance.timeOrigin + performance.now()`. La primera se descarta (puede tardar por el arranque en frío de la función).
2. Por cada respuesta: `rtt = ahora − clientTime` y `offset = serverTime − (clientTime + rtt / 2)`.
3. Se usa la muestra con **menor `rtt`**.
4. Hora del servidor en el cliente = `performance.timeOrigin + performance.now() + offset`.

Se usa `performance` y no `Date.now()` porque no salta si Windows ajusta la hora, y porque el timestamp de los cuadros de la cámara (`requestVideoFrameCallback`) ya está en esa línea de tiempo. Las funciones de Vercel tienen su reloj sincronizado, así que da igual qué instancia conteste. Error esperado: unas decenas de milisegundos.

## Reconexión
- `supabase-js` reconecta el WebSocket solo.
- **Al reconectar**, el cliente vuelve a pedir el estado por la API: `GET /api/me` (partida activa), invitaciones y solicitudes. Así recupera cualquier aviso que se haya perdido.
- Mientras no hay conexión, la UI muestra "Reconectando…" y desactiva los botones que la necesitan.
- **Una pestaña por usuario:** si la presencia de `lobby` muestra mi `userId` desde otra pestaña más nueva, esta muestra "Abriste el juego en otra pestaña" y se desconecta. La API además rechaza entrar a dos partidas o dos colas a la vez.

## Límites del plan gratuito de Supabase (a revisar en su página antes de empezar)
| Límite | Valor | Qué significa aquí |
|---|---|---|
| Conexiones simultáneas | 200 | ~200 personas con la app abierta a la vez |
| Mensajes por segundo | 100 | Con el conteo cada 500 ms, unas 25 partidas a la vez. De sobra para un proyecto escolar |
| Pausa por inactividad | 1 semana sin uso | Antes de una presentación, abrir el panel de Supabase y reactivarlo |

## Pasos
1. `shared/protocol.ts` con los avisos + pruebas de que aceptan/rechazan lo correcto.
2. `0003_realtime.sql` con las reglas de los canales.
3. `server/realtime/notify.ts` + `GET /api/time`.
4. `shared/clockSync.ts` + pruebas; `src/net/clock.ts`.
5. `src/net/realtime.ts` y `presence.ts`; indicador "Reconectando…".
6. Recuperar estado al reconectar.

## Criterios de aceptación
- [ ] Sin sesión no se puede entrar a ningún canal.
- [ ] Con mi sesión no puedo escuchar `user:<id de otro>` ni `match:<id>` de una partida ajena.
- [ ] Desde la consola del navegador no puedo publicar en `user:<id>` (solo la API).
- [ ] Con el reloj de Windows adelantado 1 minuto en una laptop, el desfase calculado sale correcto (±50 ms).
- [ ] Apago el wifi 5 s: al volver, la app se pone al día sola (si me llegó un reto mientras tanto, lo veo).
- [ ] Mis amigos me ven en línea al entrar y fuera de línea pocos segundos después de cerrar la pestaña.

## Pruebas
- Unitarias: `clockSync` (muestras con distinto `rtt`, relojes desfasados, primera muestra lenta), esquemas del protocolo, filtro de presencia a amigos.
- Manual con dos navegadores: reglas de acceso a canales (intentar escuchar canales ajenos).
