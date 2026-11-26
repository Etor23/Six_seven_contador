# Plan 00 — Visión general: Contador 67 en línea

> Estado: **propuesta** (2026-11-26). Nada de esto está implementado. Este plan es el índice de los demás y junta las decisiones que hay que aprobar antes de escribir código.
>
> Plataforma elegida: **Vercel + Supabase**, las dos en plan gratuito (proyecto escolar). Ver Plan 09.

## 1. Qué se quiere lograr
Dos personas, cada una con su propia laptop y webcam, compiten en línea para ver quién hace más six sevens en **60 segundos**.

- **Cuentas:** te registras con un nombre de usuario.
- **Amigos:** buscas usuarios, mandas solicitudes de amistad, las aceptas o rechazas.
- **Batalla entre amigos:** a un amigo le mandas una solicitud de batalla; cuando la acepta, empieza la batalla.
- **Batalla aleatoria:** entras a una cola de espera; cuando llega otra persona, se emparejan.
- **Partida:** cuenta regresiva 3… 2… 1…, 60 s, gana quien tenga más; si empatan, es empate. Victorias, derrotas y empates se suman al perfil, en los dos tipos de batalla.
- **Abandono:** si uno se va, la partida sigue para el otro hasta los 60 s.

## 2. Idea central de la arquitectura
**El conteo se queda en la laptop de cada jugador. El servidor solo es el árbitro.**

```
 Laptop A                         Vercel                              Laptop B
┌────────────────────┐   HTTP   ┌──────────────────────────┐   HTTP  ┌────────────────────┐
│ Cámara → MediaPipe │─────────▶│ Página (build de Vite)   │◀────────│ Cámara → MediaPipe │
│ → core (conteo 6-7)│          │ API /api/* (Functions):  │         │ → core (conteo 6-7)│
│ → UI de batalla    │          │ cuentas, amigos, cola,   │         │ → UI de batalla    │
└────────────────────┘          │ invitaciones, árbitro    │         └────────────────────┘
        │  ▲                    └────────────┬─────────────┘                 │  ▲
        │  │                                 │ SQL + avisos                  │  │
        │  │                    ┌────────────▼─────────────┐                 │  │
        │  └── avisos, rival ───│ Supabase                 │─── avisos, rival┘  │
        └──── conteo en vivo ──▶│ Postgres · Auth ·        │◀── conteo en vivo ─┘
                                │ Realtime (WebSocket)     │
                                └──────────────────────────┘
```

- **El video nunca sale de la laptop.** Solo viaja un número: el conteo.
- **Vercel** sirve la página y la **API** (funciones sin servidor). La API es el árbitro: crea partidas, fija la hora de inicio y fin, valida conteos, decide el ganador y suma al perfil.
- **Supabase** da la base de datos (Postgres), las cuentas (Auth) y el **tiempo real** (WebSocket administrado): presencia, avisos (te mandaron solicitud, te retaron, encontramos rival) y el conteo del rival en vivo.
- **No hay un servidor propio siempre encendido.** Las funciones de Vercel no guardan memoria entre peticiones ni sostienen WebSockets largos (se cortan a los 5 min en el plan gratuito). Por eso **todo el estado vive en Postgres** (cola, invitaciones, partidas) y el tiempo real lo pone Supabase.
- **Sin temporizadores en el servidor:** cada partida guarda sus plazos (`ready_deadline`, `starts_at`, `ends_at`). Cada vez que llega una petición sobre la partida, la API primero revisa qué plazos ya pasaron (Plan 04).
- La lógica actual de `src/core/` (elegibilidad, ciclo 6-7) **no cambia**. Solo se le agrega una "ventana de partida" que decide cuándo se cuenta.

## 3. Stack
| Pieza | Elección | Por qué |
|---|---|---|
| Cliente | El mismo Vite + TypeScript strict, sin framework (D9) | Ya existe. Pantallas con DOM y un router pequeño (Plan 07) |
| Hosting de la página | **Vercel** (Hobby, gratis) | Lo pediste; HTTPS incluido (la cámara lo exige fuera de `localhost`) |
| API | **Vercel Functions** (Node + TypeScript) con **Hono** en una sola función `api/index.ts` | Una función con router evita muchos arranques en frío y límites de cantidad de funciones |
| Base de datos | **Supabase Postgres** (gratis) + **Drizzle ORM** | Relacional; transacciones y bloqueos de fila para que dos peticiones no rompan una partida |
| Cuentas | **Supabase Auth** (usuario + contraseña) | Guarda contraseñas y sesiones de forma segura sin que lo programemos nosotros |
| Tiempo real | **Supabase Realtime**: canales privados, Presence y Broadcast | WebSocket administrado y gratis (200 conexiones simultáneas) |
| Validación | **Zod** en `shared/` | Cada petición se valida; los mismos esquemas dan los tipos al cliente |
| Pruebas | **Vitest** | Ya es el de este proyecto |

## 4. Estructura de carpetas propuesta
```
Six_seven_contador/
├─ src/                    # cliente (lo actual + lo nuevo)
│  ├─ core/                # lógica pura (ya existe) + match.ts, scoreReporter.ts
│  ├─ net/                 # NUEVO: api.ts (HTTP), auth.ts, realtime.ts, presence.ts (Supabase), clock.ts
│  ├─ app/                 # NUEVO: store.ts, gameLoop.ts, cameraService.ts, battleController.ts
│  ├─ ui/                  # NUEVO: router, pantallas DOM, componentes, textos en español
│  ├─ render/              # canvas (ya existe) + battleHud.ts
│  └─ ...                  # camera/, detection/, recording/ sin cambios
├─ shared/                 # NUEVO: lógica pura compartida (sin DOM, sin red, sin base de datos)
│  ├─ protocol.ts          # esquemas Zod de la API y de los avisos en tiempo real
│  ├─ gameRules.ts         # MATCH_DURATION_MS, COUNTDOWN_MS, …
│  ├─ username.ts          # reglas del nombre de usuario
│  ├─ friendRules.ts       # Plan 02
│  ├─ matchMachine.ts      # Plan 04: stepMatch(state, event, now)
│  ├─ scoreValidator.ts    # Plan 08
│  ├─ matchResult.ts       # Plan 04
│  ├─ queueRules.ts        # Plan 05
│  ├─ inviteRules.ts       # Plan 05
│  ├─ userActivity.ts      # Plan 05: libre / en cola / invitando / en partida
│  └─ clockSync.ts         # Plan 03
├─ server/                 # NUEVO: código de la API (no son rutas)
│  ├─ app.ts               # Hono: rutas /api/*
│  ├─ routes/              # auth, users, friends, invites, queue, matches, time
│  ├─ services/            # cargar → paso puro de shared/ → guardar → avisar
│  ├─ db/                  # esquema Drizzle, conexión, repositorios
│  ├─ auth/verify.ts       # valida el token de Supabase de cada petición
│  ├─ realtime/notify.ts   # manda avisos por Supabase Realtime
│  └─ config.ts            # límites del servidor
├─ api/
│  └─ index.ts             # la única Vercel Function: exporta server/app.ts
├─ supabase/
│  └─ migrations/          # SQL: tablas, índices, reglas de acceso (RLS)
├─ vercel.json             # rewrites de /api/* y cabeceras (CSP)
└─ tests/                  # + tests/shared, tests/server
```
Las reglas de `CLAUDE.md` se extienden: todo lo que decide (partida, cola, invitaciones, amistades) es **puro**, vive en `shared/`, recibe el tiempo como parámetro y lleva pruebas. `server/services/` solo carga datos, llama a esa lógica, guarda y avisa.

## 5. Los planes
| Plan | Área | Qué cubre |
|---|---|---|
| [01](01-cuentas-y-base-de-datos.md) | Cuentas y base de datos | Registro, login, sesión, perfil, tablas |
| [02](02-amigos.md) | Amigos | Buscar, solicitudes, aceptar/rechazar, lista, eliminar |
| [03](03-tiempo-real.md) | Conexión en línea | API HTTP + Supabase Realtime, avisos, presencia, reloj sincronizado |
| [04](04-batallas.md) | Batallas | Ciclo de vida de la partida, 3-2-1, 60 s, ganador, empate, abandono, estadísticas |
| [05](05-invitaciones-y-cola.md) | Cómo empieza una batalla | Solicitud de batalla a un amigo y cola de batalla aleatoria |
| [06](06-cliente-de-juego.md) | Cliente de juego | Cómo el contador actual se conecta a la partida |
| [07](07-interfaces.md) | Interfaces | Pantallas, navegación, estados y textos |
| [08](08-seguridad-y-anti-trampa.md) | Seguridad | Autenticación, acceso a datos, límites, trampas posibles |
| [09](09-despliegue-y-pruebas.md) | Despliegue y pruebas | Vercel + Supabase gratis, entorno local, estrategia de pruebas |
| [10](10-camara-del-rival.md) | Cámara del rival (pendiente) | Qué haría falta para ver el video del rival y cuánto cuesta |

## 6. Orden de implementación (fases propuestas para el ROADMAP)
| Fase | Contenido | Planes |
|---|---|---|
| 4 | Proyectos de Vercel y Supabase + API base + registro/login + pantalla de inicio, **ya desplegado** | 01, 07 (parte), 09 |
| 5 | Supabase Realtime (avisos y presencia) + reloj sincronizado | 03 |
| 6 | Motor de partida + cliente de juego, probado con una partida forzada en desarrollo | 04, 06, 07 (batalla y resultados) |
| 7 | Batalla aleatoria (cola) | 05 (cola) |
| 8 | Amigos + solicitudes de batalla | 02, 05 (invitaciones), 07 (amigos) |
| 9 | Endurecimiento: reconexión, anti-trampa, límites | 08 |
| 10 (opcional) | Ver la cámara del rival | 10 |

Se despliega desde la Fase 4: así cada fase se prueba en dos laptops reales por internet, no solo en `localhost`.

La batalla aleatoria va **antes** que los amigos porque necesita menos piezas (cuentas + tiempo real + partida) y prueba lo más difícil (la partida) lo antes posible.

El modo actual de una persona se conserva como **"Práctica"**: funciona sin cuenta. Sin internet sigue funcionando con `npm run dev` en la laptop, como hoy.

## 7. Decisiones existentes que esto reabre
| Decisión / regla | Conflicto | Propuesta |
|---|---|---|
| `CLAUDE.md`: "Sin backend, sin base de datos, sin cuentas" | El modo en línea los necesita | ✅ **Quitada** por el dueño (era para enfocar la primera etapa en el conteo). Registrado en D20 |
| D11 / SPEC: funciona sin internet | El modo en línea requiere internet | Práctica sigue funcionando sin internet en local; en línea, no |
| D15: CSP `connect-src 'self'` | Hay que hablar con Supabase | `connect-src 'self' https://<proyecto>.supabase.co wss://<proyecto>.supabase.co`: la telemetría de MediaPipe sigue bloqueada |
| D9: sin framework de UI | Hay muchas pantallas nuevas | Seguir sin framework (Plan 07). D9 ya preveía revisarlo "para menús" |
| D19: reinicio automático a 5 s y barra espaciadora | En una batalla borrarían el conteo | Desactivarlos durante la partida (Plan 06) |
| ROADMAP "Después": tiempo límite, ganador | Ahora son el núcleo | Pasan a las fases 4–9 |
| SPEC §7: fuera de alcance "ganador", "tiempo límite" | Igual | Actualizar SPEC cuando se aprueben estos planes |

## 8. Decisiones del dueño (2026-11-26)
| Pregunta | Respuesta | Dónde quedó |
|---|---|---|
| ¿Contraseña al registrarse? | **Sí**, usuario + contraseña | D21, Plan 01 |
| ¿Las batallas entre amigos suman al perfil? | **Sí**, las dos suman | D22, Plan 04 |
| ¿Se guardan derrotas y empates? | **Sí**, las tres | D22, Plan 04 |
| ¿Se ve la cámara del rival? | Buen agregado, pero **pendiente** si es complicado | Plan 10 (opcional, después de la Fase 9) |
| ¿Qué pasa si alguien abandona? | **La partida sigue para el otro** con un aviso pequeño; el que se fue se queda con su conteo. **Quien abandona nunca gana:** si el que se quedó hace más, gana; si no, empate | D23, Plan 04 |
