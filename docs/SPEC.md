# Especificación funcional — Contador 67

Fuente de verdad del comportamiento. Los valores numéricos concretos están en `ARCHITECTURE.md` → "Parámetros iniciales" y se calibran con datos reales.

## 1. Escenario de uso
- 2 jugadores **de pie**, uno junto al otro, a unos **2–3 m** de la cámara.
- La laptop se coloca aproximadamente a la **altura del pecho** y con luz frontal abundante.
- La imagen se muestra **en espejo** (como un espejo real) para que cada jugador se vea de su lado.

## 2. Zona de juego
Antes de todo, se **fusionan los duplicados**: a veces el detector entrega dos poses para la misma persona, casi en el mismo lugar. Si el punto medio entre hombros de dos poses está a menos de `DUPLICATE_MAX_DISTANCE × ancho de hombros` (el mayor de los dos), son la misma persona y se conserva la de mayor visibilidad mínima. Ver D14.

Solo cuentan las personas que están **dentro de la zona de juego**:
1. **Tamaño mínimo:** el ancho de hombros en píxeles debe superar `MIN_SHOULDER_WIDTH_PX`. Esto descarta a quien pasa al fondo.
2. **Elegibilidad** (sección 3).

Las personas fuera de la zona se ignoran por completo: no cuentan para el límite de 2 jugadores ni para nada más. Se pueden dibujar tenues en modo debug.

## 3. Elegibilidad (cara y torso visibles)
Una persona es **elegible** si todos estos puntos tienen visibilidad ≥ `MIN_VISIBILITY`:
- **Cara:** nariz, ojo izquierdo y ojo derecho.
- **Torso:** ambos hombros y ambas caderas.
- **Brazos:** ambos codos y ambas muñecas, porque se necesitan para contar.

Orientación: MediaPipe suele dar visibilidad alta a la cara aunque la persona esté girada o de espaldas, así que el requisito de cara **no** garantiza que la persona esté de frente.
- Una persona **girada de tres cuartos** (~30–50°) que hace el gesto **sí cuenta** (D16).
- **De espaldas** se aceptan conteos falsos ocasionales: en la grabación de prueba, 2 en 23 s (D17).

Estabilidad (para evitar parpadeos):
- Una persona **se vuelve elegible** cuando cumple los requisitos `ELIGIBILITY_ENTER_FRAMES` cuadros seguidos.
- **Deja de ser elegible** cuando los incumple `ELIGIBILITY_EXIT_FRAMES` cuadros seguidos.
- Los cuadros dentro de ese margen de salida (todavía elegible, pero sin cumplir los requisitos) se ignoran para el conteo.

## 4. Identidad de jugadores: por lado
- Se dibuja una **línea vertical al centro** de la imagen mostrada (ya en espejo).
- **Jugador 1** es la persona elegible cuyo punto medio entre hombros cae en la **mitad izquierda** de la pantalla. **Jugador 2**, en la **mitad derecha**.
- No se usan IDs de seguimiento para decidir quién es quién.
- Si hay **2 personas elegibles en el mismo lado**, al otro lado le falta su jugador y se trata como "falta jugador" (sección 6).
- Limitación aceptada: si un jugador sale y otra persona entra en su lado antes de que se reinicie la ronda, el que llega hereda el contador.

## 5. Conteo del six seven (por jugador)
### Señal
`d = (y_muñeca_derecha − y_muñeca_izquierda) / ancho_de_hombros`
(en coordenadas de imagen, donde y crece hacia abajo). Normalizar por el ancho de hombros hace que la medida no dependa de qué tan lejos esté la persona.

### Zonas, con margen de tolerancia
- **A (mano izquierda de la persona arriba):** `d > +HALF_THRESHOLD`
- **B (mano derecha de la persona arriba):** `d < −HALF_THRESHOLD`
- **Zona muerta:** entre los dos umbrales. No cambia el estado.

### Ciclo completo = 1 six seven
- Un six seven es la secuencia **A → B → A** o **B → A → B**: la posición vuelve a la fase con la que empezó el ciclo.
- Implementación: cuenta los **cambios válidos** de fase (A↔B). Cada **2 cambios válidos** suman 1 al contador.
- El conteo es **continuo**: el final de un ciclo es el inicio del siguiente. No hay que volver a la posición neutra entre uno y otro.

### Filtros (un cambio solo es válido si se cumplen todos)
1. **Codo doblado en la mano de arriba:** el ángulo hombro–codo–muñeca del brazo cuya mano está arriba (el de la fase nueva) está entre `ELBOW_ANGLE_MIN` y `ELBOW_ANGLE_MAX`. El brazo de abajo puede estar casi recto, porque así se hace el gesto real. Así no cuenta a alguien que se estira con los brazos rectos. Ver D13.
2. **Franja vertical:** ambas muñecas están entre la altura de la cadera (límite inferior) y la de los hombros menos `WRIST_ABOVE_SHOULDER_MAX × ancho_de_hombros` (límite superior).
3. **Tiempo de la mitad del ciclo:** el tiempo desde el cambio válido anterior está entre `HALF_CYCLE_MIN_MS` y `HALF_CYCLE_MAX_MS`. Si se pasa del máximo, el cambio no suma: se toma como el **inicio** de un ciclo nuevo.

Si un cuadro no pasa los filtros, se ignora para el conteo. Ese cuadro **no** reinicia el ciclo por sí solo; el ciclo se reinicia por tiempo (filtro 3) o al perder la elegibilidad.

### Reinicio del ciclo (no del contador)
El ciclo parcial en curso se descarta cuando:
- el jugador pierde la elegibilidad, o
- el juego entra a un estado congelado (sección 6).

El contador acumulado **no** se toca en ninguno de los dos casos.

## 6. Estados del juego
| Estado | Condición de entrada | Comportamiento | Mensaje en pantalla |
|---|---|---|---|
| `WAITING` | Inicio, o tras un reinicio, con menos de 2 jugadores válidos (uno por lado) | No cuenta | "Esperando jugadores" + qué lado falta |
| `COUNTDOWN` | 2 jugadores válidos, uno por lado | Cuenta regresiva de `COUNTDOWN_MS`. Si se rompe la condición, vuelve a `WAITING` | "3… 2… 1…" |
| `PLAYING` | Termina la cuenta regresiva | Cada jugador suma su conteo | Contadores |
| `PLAYER_MISSING` | En `PLAYING`, un lado se queda sin jugador elegible | **Congela ambos contadores** | "Falta Jugador N — reinicio en X s" |
| `BLOCKED` | Más de 2 personas en la zona de juego durante `BLOCK_CONFIRM_MS` seguidos | **Congela ambos contadores**, no cuenta | "Solo se permiten 2 jugadores" |

### Regla única de anomalías
- Una **anomalía** es estar en `PLAYER_MISSING` o en `BLOCKED`.
- Hay **un solo reloj de anomalía**. Arranca con la primera anomalía y **no** se reinicia si se pasa de una anomalía a la otra.
- Si la anomalía se resuelve antes de `ANOMALY_TIMEOUT_MS` (5 s), el juego vuelve a `PLAYING` y **los contadores siguen donde estaban**.
- Si dura `ANOMALY_TIMEOUT_MS` o más, se **reinicia la ronda**: ambos contadores en 0 y el estado pasa a `WAITING`.
- Si hay más de 2 personas en la zona durante `WAITING` o `COUNTDOWN`, se muestra el aviso de bloqueo y no se avanza. Ahí no hay contadores que reiniciar.
- Prioridad del mensaje: si se cumplen las dos condiciones a la vez, se muestra `BLOCKED`.

## 7. Interfaz (mínima por ahora)
- Video en espejo a pantalla completa, con la línea central.
- Sobre cada jugador: su esqueleto, la etiqueta "Jugador 1" o "Jugador 2" y su contador grande.
- Al centro arriba: el mensaje del estado actual.
- **Panel debug** (se activa y desactiva con una tecla, por ejemplo `D`):
  - fps de la cámara (cuadros reales que llegan) y fps de la inferencia.
  - Por jugador: valor de `d`, fase actual, ángulos de codo, motivo de no elegibilidad si aplica.
  - Personas fuera de la zona dibujadas tenues.
- **Grabación de puntos** (se activa con una tecla, por ejemplo `R`): graba las personas normalizadas de cada cuadro y descarga un JSON al detenerla. Sirve para calibrar y para las pruebas (ver ARCHITECTURE).
- Aviso visible si los fps de la cámara caen por debajo de 25: "Poca luz o cámara lenta: el conteo puede fallar".

## 8. Fuera de alcance por ahora
Gestos estáticos, reconocimiento facial, tiempo límite, ganador, sonido, leaderboard, más de 2 jugadores, móviles.
