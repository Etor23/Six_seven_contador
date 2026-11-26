# Plan 07 — Diseño de interfaces

> Estado: **propuesta**. Se construye por partes en cada fase (ver Plan 00 §6).

## Objetivo
Todas las pantallas del juego en línea, cómo se navega entre ellas, qué muestra cada una en cada estado, y cómo conviven con el canvas del contador.

## Enfoque técnico
- **Sin framework** (D9). Cada pantalla es un módulo con `mount(root, ctx)` y `unmount()` que crea su DOM.
- **Router por hash** (`#/inicio`, `#/amigos`…) en `src/ui/router.ts`. No necesita configurar nada en Vercel y el botón Atrás funciona.
- **Estado de la app** en `src/app/store.ts`: un objeto con `subscribe`. Contiene usuario, amigos, solicitudes, presencia, invitaciones, cola, partida actual y estado de la conexión. Lo llenan `src/net/*` (API y avisos); las pantallas se suscriben y se redibujan.
- **Dos capas visuales:** DOM para menús y el **canvas** que ya existe para la cámara. En la batalla el canvas ocupa la pantalla y el marcador se dibuja en él (`battleHud.ts`, Plan 06).
- **Todos los textos** en `src/ui/strings.ts`, en español. Ahí se traducen los códigos de error de la API.
- Estilos en `src/ui/styles.css` con variables de color. Pensado para laptop (Chrome y Edge de escritorio). Móviles fuera de alcance.

```
src/ui/
├─ router.ts
├─ strings.ts
├─ styles.css
├─ components/      # button, input, userRow, toast, modal, inviteModal, connectionBanner, badge
└─ screens/         # welcome, register, login, home, search, friends, profile,
                    # cameraCheck, queue, battle, results, practice
```

## Mapa de pantallas
```
                 ┌──────────┐
   sin sesión ──▶│Bienvenida│──▶ Registro / Iniciar sesión ──┐
                 └──────────┘                                 │
                      │ Practicar sin cuenta                  ▼
                      ▼                                  ┌────────┐
                  Práctica ◀─────────────────────────────│ Inicio │
                                                         └────────┘
                  ┌──────────────┬──────────────┬────────────┴─────┬──────────────┐
                  ▼              ▼              ▼                  ▼              ▼
               Amigos         Buscar         Perfil        Batalla aleatoria   Retar amigo
                  │                                                │              │
                  └── Retar ─────────────────┐                     ▼              ▼
                                             ▼              Revisión de cámara (las dos rutas)
                                    Esperando respuesta            │
                                             │                     ▼
                                             │                Buscando rival (cola)
                                             └─────────┬──────────┘
                                                       ▼
                                                    Batalla  (listo → 3-2-1 → 60 s)
                                                       ▼
                                                   Resultados ──▶ Revancha / Otra aleatoria / Inicio
```

## Pantallas
### 1. Bienvenida (`#/`)
- Logo "Contador 67" y una frase: "Reta a tus amigos a ver quién hace más six sevens en 60 segundos".
- Botones: **Crear cuenta**, **Iniciar sesión**, **Practicar sin cuenta**.

### 2. Registro (`#/registro`) e Iniciar sesión (`#/entrar`)
- Campos: nombre de usuario y contraseña (y repetirla en registro).
- Validación en vivo con `shared/username.ts`: "Usa de 3 a 20 letras, números o _".
- Errores junto al campo: "Ese nombre ya está ocupado", "Usuario o contraseña incorrectos".
- Aviso visible en registro: "Guarda tu contraseña: no se puede recuperar".
- Botón desactivado mientras se envía.

### 3. Inicio (`#/inicio`)
- Arriba: tu nombre y **Ganadas · Perdidas · Empates**. Indicador de conexión.
- Botón grande: **Batalla aleatoria**.
- **Amigos en línea** con botón **Retar** cada uno.
- Accesos: Amigos (con insignia de solicitudes nuevas), Buscar, Perfil, Práctica, Cerrar sesión.

### 4. Buscar (`#/buscar`)
- Busca al escribir (espera 300 ms tras la última tecla, mínimo 2 letras).
- Resultados con `userRow`: nombre, victorias y el botón según la relación (Plan 02): Agregar / Solicitud enviada / Aceptar · Rechazar / Amigos.
- Estados: "Escribe al menos 2 letras", "Nadie con ese nombre", cargando.

### 5. Amigos (`#/amigos`)
- Pestañas: **Amigos** · **Solicitudes** (recibidas y enviadas).
- Amigos: punto verde (en línea), gris (fuera de línea), "En partida" / "Buscando rival". **Retar** solo si está en línea y libre. Menú con **Eliminar** (pide confirmación).
- Recibidas: **Aceptar** / **Rechazar**. Enviadas: **Cancelar**.
- Vacío: "Todavía no tienes amigos. Búscalos por su nombre."

### 6. Perfil (`#/perfil/:usuario`)
- Nombre, fecha de registro, ganadas / perdidas / empates, porcentaje de victorias.
- Historial (solo el propio): rival, marcador, resultado, tipo (amigo / aleatoria), fecha.

### 7. Revisión de cámara (`#/camara`)
- Antes de entrar a la cola o de mandar/aceptar un reto, si la cámara no se revisó en esta visita.
- Canvas con el video, el esqueleto y los mensajes guía que ya existen.
- Lista: Cámara ✔ · Detector ✔ · "Te vemos de la cabeza a la cadera" ✔ · fps de la cámara.
- **Continuar** se activa cuando todo está bien. Si los fps son bajos: "Poca luz: busca más luz de frente".
- La primera vez tarda unos segundos en descargar el modelo (~10 MB): "Cargando el detector…".

### 8. Buscando rival (`#/cola`)
- Animación de espera, "Buscando rival…", tiempo esperando, **Cancelar**.
- Tras 2 minutos: "Hay pocos jugadores ahora. ¿Invitar a un amigo?".

### 9. Invitaciones (ventanas sobre cualquier pantalla en línea)
- **Recibida:** "Pepe_67 te reta a una batalla" con barra de 30 s, **Aceptar** / **Rechazar**. Aceptar pasa por la revisión de cámara si hace falta.
- **Enviada:** "Esperando a Pepe_67…" con barra de 30 s y **Cancelar**. Al rechazar o caducar: aviso breve.
- Durante una partida no se muestran (la API tampoco deja invitar a alguien en partida).

### 10. Batalla (`#/batalla/:id`)
Canvas a pantalla completa con la cámara en espejo. Encima:
- **Arriba a la izquierda:** "Tú" y tu conteo. **Arriba a la derecha:** el rival y su conteo en vivo. El que va ganando, resaltado.
- **Arriba al centro:** temporizador `0:60` → `0:00`; en rojo los últimos 10 s.
- **Tu contador grande sobre tu cabeza**, como hoy.
- **Estados:**
  - Esperando listo: "Colócate frente a la cámara" / "Esperando a Pepe_67…".
  - Cuenta regresiva: **3**, **2**, **1** enormes al centro, luego **¡YA!** medio segundo.
  - Jugando: mensajes guía abajo si no eres elegible.
  - Fin: **¡Tiempo!** mientras llega el resultado.
- Avisos: "Reconectando…" (tú), "Tu rival se está reconectando…" (él, menos de 10 s).
- **Rival abandonó** (D23): aviso pequeño arriba, sin tapar el juego: "Pepe_67 abandonó la partida". Su marcador queda fijo con la etiqueta "abandonó" y abajo: "Supera sus 12 para ganar". El temporizador y tu conteo siguen.
- Botón discreto **Salir**, con confirmación: "Si sales ahora, tu conteo se queda en 12 y tu rival sigue jugando".
- Si saliste o perdiste la conexión más de 10 s: "Abandonaste la partida. Tu conteo quedó en 12. Esperando el resultado…".

### 11. Resultados (`#/resultado/:id`)
- **¡Ganaste!** / **Perdiste** / **¡Empate!**, marcador grande `23 – 19`. Si hubo abandono, una línea: "Pepe_67 abandonó a los 25 s".
- Estadísticas nuevas del perfil, con el +1 resaltado.
- Botones: **Revancha** (solo entre amigos) · **Otra batalla aleatoria** · **Inicio**.

### 12. Práctica (`#/practica`)
- El modo actual de una persona, sin cambios, más un botón para volver. Funciona sin cuenta.

## Componentes transversales
- `connectionBanner`: "Sin conexión. Reconectando…" en todas las pantallas en línea.
- `toast`: avisos cortos (solicitud recibida, amigo aceptado, reto rechazado).
- `modal`: confirmaciones (eliminar amigo, salir de la partida).
- Accesibilidad básica: botones con texto, foco visible, contraste suficiente. Atajos de teclado solo en batalla y Práctica.

## Pasos (por fase)
| Fase | Pantallas |
|---|---|
| 4 | router, store, strings, estilos, Bienvenida, Registro, Entrar, Inicio (básico), Perfil, Práctica |
| 5 | `connectionBanner`, punto de en línea |
| 6 | Revisión de cámara, Batalla, Resultados |
| 7 | Batalla aleatoria, Buscando rival |
| 8 | Buscar, Amigos, ventanas de invitación, Retar, Revancha |

## Criterios de aceptación
- [ ] Se llega a cada pantalla solo con clics, y Atrás del navegador funciona.
- [ ] Una invitación recibida aparece en cualquier pantalla en línea.
- [ ] En la batalla, marcador, temporizador y 3-2-1 se leen bien a 2 m de la laptop.
- [ ] Sin conexión, los botones que la necesitan se desactivan y se ve el aviso.
- [ ] Ningún texto visible está en inglés.

## Pruebas
- La lógica de la UI (qué botón mostrar según la relación, qué texto según el error, formato del temporizador) son funciones puras con pruebas en `tests/ui/`, como hoy `guide.test.ts`.
- Recorrido manual con dos navegadores (uno normal y uno en incógnito, con cuentas distintas) antes de cerrar cada fase.
