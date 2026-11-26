# Plan 01 — Cuentas y base de datos

> Estado: **propuesta**. Depende de: Plan 09 (proyectos de Vercel y Supabase creados). Fase propuesta: 4.

## Objetivo
Que una persona entre a la página, se registre con un nombre de usuario y contraseña, inicie sesión y tenga un perfil con sus partidas ganadas, perdidas y empatadas.

## Dónde se programa
| Archivo | Qué hace |
|---|---|
| `shared/username.ts` | Reglas del nombre de usuario (la misma función valida en cliente y servidor) |
| `shared/protocol.ts` | Esquemas Zod de las peticiones y respuestas |
| `supabase/migrations/0001_profiles.sql` | Tabla `profiles` y reglas de acceso (RLS) |
| `server/db/schema.ts` | Las mismas tablas descritas para Drizzle (tipos y consultas) |
| `server/db/client.ts` | Conexión a Postgres por el *pooler* de Supabase |
| `server/db/profilesRepo.ts` | Consultas de perfiles |
| `server/auth/verify.ts` | Lee `Authorization: Bearer <token>` y obtiene el usuario de Supabase |
| `server/routes/auth.ts` | `register` |
| `server/routes/users.ts` | `me`, perfil público, historial |
| `src/net/auth.ts` | Cliente: registro, login, logout, sesión actual (con `@supabase/supabase-js`) |
| `src/net/api.ts` | Cliente HTTP tipado: agrega el token a cada petición |
| `src/ui/screens/welcome.ts`, `register.ts`, `login.ts`, `profile.ts` | Pantallas (Plan 07) |

## Reglas del nombre de usuario
- 3 a 20 caracteres: letras sin acento, números y `_`. Regex: `^[A-Za-z0-9_]{3,20}$`.
- **Único sin importar mayúsculas** (`Pepe` y `pepe` son el mismo). Se guarda como lo escribió y se compara en minúsculas.
- Nombres reservados y palabras prohibidas (Plan 08).
- No se puede cambiar en el MVP.

## Cómo funciona la cuenta con Supabase Auth
Supabase Auth pide un correo, pero aquí solo queremos usuario y contraseña. Se usa un **correo interno que nadie ve**: `pepe_67@users.contador67.invalid` (el dominio `.invalid` está reservado y nunca recibe correos). En Supabase se apaga la confirmación por correo.

**Registro** (pasa por nuestra API para revisar el nombre antes de crear la cuenta):
1. El cliente manda `POST /api/auth/register { username, password }`.
2. La API valida el nombre (`shared/username.ts`) y revisa que no exista en `profiles`.
3. La API crea el usuario con la **clave de servicio** de Supabase (`auth.admin.createUser`, correo interno, `email_confirm: true`) y en la misma operación inserta su fila en `profiles`. Si falla lo segundo, borra lo primero.
4. El cliente inicia sesión con `supabase.auth.signInWithPassword({ email: correoInterno(username), password })`.

**Login:** el cliente convierte el nombre a correo interno y llama a `signInWithPassword`. Usuario inexistente y contraseña mal dan el mismo error.

**Sesión:** `supabase-js` guarda la sesión en el navegador y renueva el token sola. Cada petición a `/api/*` lleva `Authorization: Bearer <access_token>`; `server/auth/verify.ts` lo valida. Como el token va en una cabecera y no en una cookie, otra página no puede hacer peticiones a nombre del usuario (sin riesgo de CSRF).

**Contraseña:** mínimo 8 caracteres (configurado en Supabase Auth). Supabase guarda solo el hash. Sin recuperación por correo en el MVP: si se olvida, la cuenta se pierde.

## Tablas
Todas en el esquema `public` de Supabase. Detalle de cada una en su plan.
```
profiles
  id              uuid  PK  FK auth.users(id) on delete cascade
  username        text  -- como lo escribió
  username_lower  text  UNIQUE
  wins            int   default 0
  losses          int   default 0
  draws           int   default 0
  created_at      timestamptz default now()

friend_requests   -- Plan 02
friendships       -- Plan 02
battle_invites    -- Plan 05
queue_entries     -- Plan 05
matches           -- Plan 04
```
- `wins/losses/draws` se actualizan **en la misma transacción** que cierra la partida (Plan 04). Así el perfil es una consulta simple y nunca queda desfasado.
- Índice `profiles(username_lower text_pattern_ops)` para buscar por prefijo (Plan 02).
- **RLS activado en todas las tablas sin políticas de escritura para el cliente**: el navegador no escribe directo en la base de datos, todo pasa por la API (Plan 08).

## API
| Método y ruta | Cuerpo | Respuesta | Errores |
|---|---|---|---|
| `POST /api/auth/register` | `{ username, password }` | `201 { user }` | `400 invalid_username`, `400 weak_password`, `409 username_taken` |
| `GET /api/me` | — | `200 { user, activeMatch }` | `401` sin sesión |
| `GET /api/users/:username` | — | `200 { username, wins, losses, draws, createdAt, relation }` | `404` |
| `GET /api/matches?before=…` | — | Mi historial, de 20 en 20 | `401` |

`user = { id, username, wins, losses, draws }`. `activeMatch` permite volver a una partida tras recargar (Plan 04). `relation` viene del Plan 02.

Errores con forma `{ error: { code, message } }`. El `code` es en inglés; el cliente lo traduce en `src/ui/strings.ts`.

## Pasos
1. Crear los proyectos de Supabase (desarrollo y producción) y de Vercel (Plan 09).
2. `api/index.ts` + `server/app.ts` (Hono) con `GET /api/health`; `vercel.json` con el *rewrite* de `/api/*`.
3. Migración `0001_profiles.sql` y su esquema Drizzle.
4. `shared/username.ts` + pruebas.
5. `server/auth/verify.ts` + ruta de registro + pruebas.
6. Cliente: `auth.ts`, `api.ts`, pantallas de bienvenida, registro, login y perfil.
7. Al cargar la app: si hay sesión, `GET /api/me` → Inicio; si no, Bienvenida.

## Criterios de aceptación
- [ ] En la URL de Vercel me registro como `Pepe_67`; otro intento con `pepe_67` da "Ese nombre ya está ocupado".
- [ ] Recargo la página y sigo con la sesión iniciada; al cerrar sesión, ya no.
- [ ] Contraseña mal y usuario inexistente dan el mismo mensaje.
- [ ] Con la clave pública de Supabase, desde la consola del navegador, no puedo modificar `profiles` (RLS).
- [ ] El perfil muestra 0 · 0 · 0 en una cuenta nueva.
- [ ] El modo Práctica sigue funcionando sin cuenta.

## Pruebas
- Unitarias: reglas de nombre (largos, caracteres, reservados, mayúsculas), conversión nombre → correo interno.
- De la API: registro, duplicado, `me` con y sin token, token caducado (Plan 09 explica cómo, sin depender de internet).
