# Plan 05 — Cómo empieza una batalla: solicitud a un amigo y batalla aleatoria

> Estado: **propuesta**. Depende de: Plan 03 (API + tiempo real) y Plan 04 (partida). La cola es la Fase 7; las invitaciones, la Fase 8 (necesitan Plan 02).

Hay dos formas de crear una partida. Las dos terminan en `createMatch(player1, player2, mode)` del Plan 04, dentro de la misma transacción.

## Reglas comunes
Un usuario solo puede estar en **una** de estas situaciones a la vez:
`libre` · `en cola` · `con invitación enviada` · `en partida`.

- No puedes invitar ni entrar a la cola si estás en partida.
- Si estás en cola y aceptas una invitación de un amigo, **sales de la cola**.
- Si entras a una partida, se cancelan tus invitaciones pendientes (enviadas y recibidas).
- Antes de invitar o entrar a la cola, la cámara debe estar lista (pantalla de revisión de cámara, Plan 07).

La regla vive en `shared/userActivity.ts` (**puro**). La API la revisa con datos de la base de datos (¿tiene partida activa? ¿fila en la cola? ¿invitación pendiente?), no con la presencia, que solo sirve para pintar la UI.

## A. Solicitud de batalla a un amigo

### Dónde se programa
| Archivo | Qué hace |
|---|---|
| `shared/inviteRules.ts` | **Puro**: crear, aceptar, rechazar, cancelar, caducar |
| `supabase/migrations/0005_invites.sql` | Tabla `battle_invites` |
| `server/services/inviteService.ts` | Transacción + avisos |
| `server/routes/invites.ts` | Rutas |
| `src/ui/components/inviteModal.ts` | Ventana de invitación recibida / enviada |

### Tabla
```
battle_invites
  id            uuid PK
  from_user_id  uuid FK profiles
  to_user_id    uuid FK profiles
  status        text  -- 'pending' | 'accepted' | 'declined' | 'cancelled' | 'expired'
  expires_at    timestamptz   -- creada + 30 s
  match_id      uuid null     -- la partida creada al aceptar
  created_at    timestamptz
  -- índice único parcial: una sola invitación 'pending' enviada por usuario
```
Una invitación con `expires_at` vencido se trata como `expired` aunque nadie la haya actualizado (plazo, igual que en el Plan 04).

### Flujo
```
 A (invita)                     API (Vercel)                     B (amigo)
    │ POST /api/invites {B}        │                                 │
    │─────────────────────────────▶│ ¿amigos? ¿B libre? ¿A libre?    │
    │   201 { invite }             │  aviso battle.inviteReceived    │
    │◀─────────────────────────────│────────────────────────────────▶│ ventana: Aceptar / Rechazar (30 s)
    │                              │  POST /api/invites/:id/accept   │
    │                              │◀────────────────────────────────│
    │   aviso match.found          │  201 { match }                  │
    │◀─────────────────────────────│────────────────────────────────▶│
    │                     (sigue el Plan 04: listo → 3-2-1 → 60 s)   │
```

### API
| Método y ruta | Qué hace |
|---|---|
| `POST /api/invites` `{ toUserId }` | Retar a un amigo |
| `GET /api/invites` | Mis invitaciones pendientes (recibidas y la enviada). Se usa al abrir la app y al reconectar |
| `POST /api/invites/:id/accept` | Aceptar → crea la partida |
| `POST /api/invites/:id/decline` | Rechazar |
| `DELETE /api/invites/:id` | Cancelar la que yo mandé |

### Reglas
- Solo a **amigos** que estén **libres** (sin partida activa). La UI además desactiva "Retar" si el amigo no está en línea según la presencia.
- **Caduca a los 30 s** (`INVITE_TTL_MS`). Los dos clientes ven la barra de tiempo; al vencer, el que invitó llama `GET /api/invites` y la API la marca `expired` y avisa al otro.
- Una sola invitación enviada a la vez. Puedes recibir varias; la ventana muestra la más reciente y las demás quedan en una lista.
- A puede **cancelar** antes de que B responda. B puede **rechazar**; A ve "Pepe_67 no aceptó la batalla".
- Si A y B se invitan al mismo tiempo, la segunda petición encuentra la invitación contraria pendiente y **la acepta**: empieza la partida.
- Aceptar se hace en una transacción con la invitación bloqueada (`FOR UPDATE`): aceptar dos veces o aceptar una cancelada no crea dos partidas.
- Límite: 5 invitaciones por minuto por usuario (Plan 08).

## B. Batalla aleatoria (cola de espera)

### Dónde se programa
| Archivo | Qué hace |
|---|---|
| `shared/queueRules.ts` | **Puro**: dado quién espera, ¿con quién emparejo a quien llega? |
| `supabase/migrations/0006_queue.sql` | Tabla `queue_entries` |
| `server/services/queueService.ts` | Transacción con candado + creación de partida + avisos |
| `server/routes/queue.ts` | Rutas |
| `src/ui/screens/queue.ts` | Pantalla "Buscando rival…" |

### Tabla
```
queue_entries
  user_id           uuid PK FK profiles
  joined_at         timestamptz
  last_seen_at      timestamptz   -- latido del cliente
  last_opponent_id  uuid null     -- para no repetir rival
```

### API
| Método y ruta | Qué hace |
|---|---|
| `POST /api/queue/join` | Entrar. Si hay rival, responde `{ matched: match }`; si no, `{ waiting: { since } }` |
| `POST /api/queue/heartbeat` | "Sigo esperando", cada 5 s |
| `POST /api/queue/leave` | Salir (también al cerrar la pestaña, con `fetch(..., { keepalive: true })`) |

### Cómo se empareja sin servidor encendido
El emparejamiento ocurre **cuando alguien entra a la cola**:
1. `POST /api/queue/join` abre una transacción y toma un candado global de la cola (`pg_advisory_xact_lock`). Así dos personas que entran al mismo tiempo no se emparejan con la misma tercera.
2. Borra las filas sin latido en los últimos 15 s (gente que cerró la pestaña sin avisar).
3. `queueRules` elige al que lleva **más tiempo esperando** (orden de llegada), evitando repetir el último rival si hay alguien más.
4. Si hay rival: borra su fila, crea la partida `random` y avisa a los dos con `match.found`. Si no: inserta mi fila y respondo "esperando".

### Reglas
- **Orden de llegada** (FIFO). Sin emparejar por nivel en el MVP.
- **No repetir rival dos veces seguidas** si hay otra persona esperando (evita farmear victorias con un amigo).
- Si una partida aleatoria se cancela porque el otro no confirmó "listo", el que sí confirmó **vuelve a la cola** con su `joined_at` original (al frente).
- Mientras espera, el cliente muestra el tiempo y el botón **Cancelar**. Tras 2 minutos sugiere "Invita a un amigo" y sigue buscando.
- El que espera se entera del rival por el aviso `match.found`. Si el aviso se pierde, el siguiente latido responde `{ matched: match }`.

## Pasos
1. `shared/userActivity.ts` + pruebas.
2. `shared/queueRules.ts` + pruebas (FIFO, no repetir rival, filas sin latido).
3. Migración, servicio con candado, rutas y pantalla → **Fase 7 lista**.
4. `shared/inviteRules.ts` + pruebas (caducar, cancelar, rechazar, cruzadas).
5. Migración, servicio, rutas, ventana de invitación y botón Retar → **Fase 8 lista**.

## Criterios de aceptación
**Cola**
- [ ] Dos personas pulsan "Batalla aleatoria" y en menos de 2 s a las dos les sale su rival.
- [ ] Cancelar saca de la cola; cerrar la pestaña también (a más tardar en 15 s).
- [ ] Tres personas en la cola: se emparejan las dos primeras y la tercera sigue esperando.

**Invitaciones**
- [ ] Reto a un amigo; le sale la ventana; acepta y empieza la partida en los dos.
- [ ] Si no responde en 30 s, a los dos les sale que caducó.
- [ ] No puedo retar a un amigo que está en partida (botón desactivado y la API también lo rechaza).
- [ ] Si estoy en cola y acepto un reto, salgo de la cola y no me emparejan con nadie más.

## Pruebas
- Unitarias de `queueRules`, `inviteRules`, `userActivity` con tiempos inventados.
- De la API: tres usuarios entrando a la cola a la vez (el candado debe dar una sola pareja); invitación aceptada dos veces; invitaciones cruzadas.
