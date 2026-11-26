# Especificación funcional — Contador 67

Fuente de verdad del comportamiento. Los valores numéricos concretos están en `ARCHITECTURE.md` → "Parámetros iniciales" y se calibran con datos reales.

## 1. Escenario de uso
- **Una sola persona** de pie frente a la cámara (D18). No hay otras personas detrás.
- Distancia: la que permita ver de la cabeza a la cadera con los brazos en movimiento. Las grabaciones de prueba se hicieron a ~1.3 m.
- La laptop se coloca aproximadamente a la **altura del pecho** y con luz frontal abundante.
- La imagen se muestra **en espejo** (como un espejo real).

## 2. La persona
- El detector busca **una sola pose** (`numPoses: 1`). Esa es la persona que cuenta.
- Si llegan varias poses (las grabaciones hechas antes de D18 buscaban 3), primero se **fusionan los duplicados**: dos poses cuyo punto medio entre hombros está a menos de `DUPLICATE_MAX_DISTANCE × ancho de hombros` son la misma persona y se conserva la de mayor visibilidad mínima (D14). Luego se toma la más grande.

## 3. Elegibilidad (cara y torso visibles)
La persona es **elegible** si todos estos puntos tienen visibilidad ≥ `MIN_VISIBILITY`:
- **Cara:** nariz, ojo izquierdo y ojo derecho.
- **Torso:** ambos hombros y ambas caderas.
- **Brazos:** ambos codos y ambas muñecas, porque se necesitan para contar.

Orientación: MediaPipe suele dar visibilidad alta a la cara aunque la persona esté girada o de espaldas, así que el requisito de cara **no** garantiza que la persona esté de frente.
- Una persona **girada de tres cuartos** (~30–50°) que hace el gesto **sí cuenta** (D16).
- **De espaldas** se aceptan conteos falsos ocasionales: en la grabación de prueba, 2–3 en 23 s (D17).

Estabilidad (para evitar parpadeos):
- La persona **se vuelve elegible** cuando cumple los requisitos `ELIGIBILITY_ENTER_FRAMES` cuadros seguidos.
- **Deja de ser elegible** cuando los incumple `ELIGIBILITY_EXIT_FRAMES` cuadros seguidos.
- Los cuadros dentro de ese margen de salida (todavía elegible, pero sin cumplir los requisitos) se ignoran para el conteo.
- Solo se cuenta mientras la persona es elegible. No hay cuenta regresiva: empieza a contar en cuanto es elegible (D19).

## 4. Conteo del six seven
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
Al perder la elegibilidad se descarta el ciclo parcial en curso. El contador acumulado **no** se toca.

## 5. Reinicio del contador (D19)
- **Automático:** si **no hay nadie** frente a la cámara durante `ABSENT_RESET_MS` (5 s) seguidos, el contador vuelve a 0. Así la siguiente persona empieza de cero.
  - Si la persona regresa antes de 5 s, conserva su cuenta.
  - Una persona que está pero no es elegible (por ejemplo, se le salió la cadera) **no** cuenta como ausente: no hay reinicio.
- **Manual:** la **barra espaciadora** pone el contador en 0 en cualquier momento. La persona sigue elegible y puede seguir contando sin esperar.

## 6. Interfaz
- Video en espejo a pantalla completa.
- Sobre la persona: su esqueleto (verde si cuenta, naranja si no es elegible) y su **contador grande arriba de la cabeza**.
- **Mensajes guía** (abajo al centro):
  - Sin nadie: "Colócate frente a la cámara" (sin contador).
  - Persona no elegible: el contador queda visible y el mensaje dice qué corregir: cara, hombros, cadera, o brazos y manos.
  - Mientras cuenta, o durante los márgenes de cuadros: sin mensaje.
- **Panel debug** (tecla `D`):
  - fps de la cámara (cuadros reales que llegan) y fps de la inferencia.
  - Valor de `d`, fase actual, ángulos de codo, último evento del conteo, motivo de no elegibilidad y tiempo restante para el reinicio automático.
- **Grabación de puntos** (tecla `R`): graba las personas normalizadas de cada cuadro y descarga un JSON al detenerla. Sirve para calibrar y para las pruebas (ver ARCHITECTURE).
- Aviso visible si los fps de la cámara caen por debajo de 25: "Poca luz o cámara lenta: el conteo puede fallar".

## 7. Fuera de alcance por ahora
Gestos estáticos, reconocimiento facial, más de una persona, tiempo límite, ganador, sonido, leaderboard, móviles.
