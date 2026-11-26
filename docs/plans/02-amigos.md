# Plan 02 — Amigos

> Estado: **propuesta**. Depende de: Plan 01 (cuentas) y Plan 03 (avisos en vivo y "en línea"). Fase propuesta: 8.

## Objetivo
Buscar a otros usuarios por nombre, mandarles una solicitud de amistad, aceptarla o rechazarla, ver la lista de amigos con quién está en línea, y eliminar amigos.

## Dónde se programa
| Archivo | Qué hace |
|---|---|
| `shared/friendRules.ts` | **Lógica pura**: qué acción se permite según la relación actual (tabla de abajo) |
| `supabase/migrations/0002_friends.sql` | Tablas `friend_requests` y `friendships` |
| `server/db/friendsRepo.ts` | Consultas de solicitudes y amistades |
| `server/services/friendService.ts` | Carga la relación → `friendRules` → guarda → avisa |
| `server/routes/friends.ts`, `server/routes/users.ts` | Rutas de amigos y búsqueda |
| `src/ui/screens/friends.ts`, `search.ts` | Pantallas (Plan 07) |
| `src/ui/components/userRow.ts` | Fila de usuario con el botón que corresponda |

## Relación entre dos usuarios
Desde el punto de vista del usuario que mira:

| `relation` | Significa | Botón que se muestra |
|---|---|---|
| `none` | Sin relación | **Agregar** |
| `outgoing` | Yo le mandé solicitud, pendiente | **Solicitud enviada** (con opción Cancelar) |
| `incoming` | Él me mandó solicitud, pendiente | **Aceptar** / **Rechazar** |
| `friends` | Somos amigos | **Retar** (si está en línea) / Eliminar |
| `self` | Soy yo | — |

## Reglas
- Solo puede haber **una solicitud pendiente** entre dos personas, en cualquier dirección.
- Si A le manda solicitud a B y B ya le había mandado una a A, **se aceptan automáticamente**.
- Rechazar no avisa a quien la mandó; su solicitud simplemente desaparece. Puede volver a mandarla **después de 24 h**.
- Límites: máximo 200 amigos y 50 solicitudes pendientes enviadas.
- Eliminar a un amigo borra la amistad para los dos, sin aviso.
- No te puedes mandar solicitud a ti mismo.

`friendRules.ts` recibe la relación actual, la acción y la hora, y devuelve el resultado o el error. Es pura y lleva pruebas de toda la tabla.

## Tablas
```
friend_requests
  id            uuid PK default gen_random_uuid()
  from_user_id  uuid FK profiles
  to_user_id    uuid FK profiles
  status        text  -- 'pending' | 'accepted' | 'rejected' | 'cancelled'
  created_at    timestamptz
  responded_at  timestamptz null
  -- índice único parcial: un solo 'pending' por par, sin importar la dirección:
  -- UNIQUE (least(from,to), greatest(from,to)) WHERE status = 'pending'

friendships
  user_low_id   uuid FK profiles   -- el id menor
  user_high_id  uuid FK profiles   -- el id mayor
  created_at    timestamptz
  PK (user_low_id, user_high_id)
```
Una sola fila por par de amigos, con el id menor primero. Aceptar = en una transacción: marcar la solicitud `accepted` e insertar en `friendships`. El índice único evita duplicados aunque lleguen dos peticiones al mismo tiempo.

## API
| Método y ruta | Qué hace |
|---|---|
| `GET /api/users/search?q=pe` | Hasta 20 usuarios cuyo nombre **empieza** con `q` (mínimo 2 caracteres), con su `relation`. Excluye al usuario actual |
| `GET /api/friends` | Mis amigos: `{ id, username, wins }` |
| `GET /api/friends/requests` | `{ incoming: [...], outgoing: [...] }` |
| `POST /api/friends/requests` `{ username }` | Mandar solicitud |
| `POST /api/friends/requests/:id/accept` | Aceptar |
| `POST /api/friends/requests/:id/reject` | Rechazar |
| `DELETE /api/friends/requests/:id` | Cancelar una que yo mandé |
| `DELETE /api/friends/:userId` | Eliminar amigo |

Quién está **en línea** o **en partida** no sale de esta API, sino de la presencia de Supabase Realtime (Plan 03).

## Avisos en vivo (Plan 03)
La API manda estos avisos al canal privado del usuario (`user:<id>`):

| Aviso | Cuándo | Qué hace la UI |
|---|---|---|
| `friend.requestReceived { request }` | Alguien me manda solicitud | Insignia en "Amigos" + aviso corto |
| `friend.requestAccepted { friend }` | Aceptaron la mía | Aparece en mi lista + aviso |
| `friend.removed { userId }` | Me eliminaron | Desaparece de mi lista |

Si el usuario no está conectado, no pasa nada: al abrir la app, `GET /api/friends/requests` le trae todo.

## Pasos
1. Migración `0002_friends.sql` + esquema Drizzle.
2. `friendRules.ts` + pruebas.
3. Repositorio, servicio y rutas + pruebas (incluye solicitudes cruzadas y la espera de 24 h).
4. Búsqueda por prefijo con su `relation`.
5. Avisos en vivo.
6. Pantallas de amigos y búsqueda (Plan 07).

## Criterios de aceptación
- [ ] Busco "pe" y aparece `Pepe_67` con el botón Agregar.
- [ ] Le mando solicitud; a él le aparece en vivo, sin recargar.
- [ ] Acepta; los dos nos vemos en la lista con el punto verde de en línea.
- [ ] Si los dos nos mandamos solicitud al mismo tiempo, quedamos como amigos sin duplicados.
- [ ] Rechazo una solicitud; quien la mandó no puede volver a mandarla antes de 24 h.
- [ ] Cierro la pestaña y mi amigo me ve fuera de línea en pocos segundos.

## Pruebas
- Unitarias: toda la tabla de `friendRules` (cada relación × cada acción).
- De la API: flujo completo con dos usuarios, carreras (aceptar dos veces, aceptar una solicitud cancelada), límites.
