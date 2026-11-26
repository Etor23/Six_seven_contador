# Registro de decisiones — Contador 67

Cada decisión incluye el porqué y qué haría falta para reabrirla.

## D1. Web (TypeScript + Vite) en lugar de Python de escritorio
- **Decisión:** app web que corre localmente en el navegador.
- **Por qué:** el objetivo final es un juego de competencia que debe correr en cualquier laptop sin instalar nada y con buena interfaz y sonido. Con Python habría que reescribirlo después. Además, el hardware de desarrollo no tiene NVIDIA (ver D2).
- **Se reabre si:** MediaPipe en navegador no logra seguir bien a la persona y su gesto.

## D2. MediaPipe Pose Landmarker en lugar de YOLO-pose (Ultralytics)
- **Decisión:** MediaPipe Tasks Vision, Pose Landmarker.
- **Por qué:**
  - La laptop (Ryzen 7 7735U + Radeon integrada) no tiene CUDA. YOLO correría solo en CPU (~15–20 fps). MediaPipe usa la GPU integrada desde el navegador.
  - Ultralytics es **AGPL-3.0**, un riesgo si el juego se usa en eventos o se publica. MediaPipe es Apache 2.0.
  - Da 33 puntos del cuerpo, cada uno con su visibilidad, que es justo lo que necesita el filtro de cara y torso.
  - La ventaja de YOLO (personas encimadas, seguidor integrado) no aplica: hay una sola persona (D18).
- **Se reabre si:** MediaPipe pierde puntos de forma sistemática.

## D3. Identidad por lado de la pantalla, no por ID de seguimiento
> **Anulada por D18** (una sola persona).

- **Decisión:** Jugador 1 = mitad izquierda, Jugador 2 = mitad derecha, con una línea central visible.
- **Por qué:** los IDs de seguimiento se intercambian cuando las personas se acercan o se cruzan, y eso causaría que se roben conteos. Con solo 2 jugadores, el lado es más robusto y no necesita seguidor.
- **Costo aceptado:** si alguien entra al lado de un jugador que salió antes del reinicio de 5 s, hereda el contador.

## D4. Un six seven = ciclo completo (A → B → A)
- **Decisión:** 2 cambios válidos de fase suman 1. No se cuenta cada cambio de manos.
- **Por qué:** lo decidió el dueño del proyecto. Además, coincide con cómo se cuenta una repetición en la mayoría de los juegos 67 existentes.

## D5. Elegibilidad = cara + torso completo (incluye caderas) + brazos
- **Por qué:** los jugadores están de pie a unos metros, así que las caderas son visibles. Exigirlas hace el filtro más estricto y justo. Exigir nariz y ojos descarta a quien está de perfil o de espaldas.
- **Se reabre si:** el escenario cambia a jugadores sentados.

## D6. Zona de juego por tamaño mínimo
> **Anulada por D18**: no habrá personas detrás y el detector busca una sola pose. Se quitó `playZone`.

- **Por qué:** sin este filtro, cualquier persona al fondo dispararía la regla de "más de 2 personas" y bloquearía el juego todo el tiempo.

## D7. Una sola regla de anomalías con un solo reloj de 5 s
> **Anulada por D18.** La reemplaza el reinicio automático de D19, que conserva la idea de los 5 s.

- **Decisión:**
  - `PLAYER_MISSING` y `BLOCKED` congelan ambos contadores.
  - Si se resuelven antes de 5 s, se continúa.
  - A los 5 s se reinicia la ronda completa (ambos contadores en 0).
  - El reloj no se reinicia al pasar de una anomalía a la otra.
- **Por qué:**
  - Congelar evita que el jugador presente gane ventaja.
  - Reiniciar la ronda completa es lo justo en una competencia (lo decidió el dueño).
  - Un solo reloj evita que una situación mixta (una tercera persona que tapa a un jugador) se alargue para siempre.

## D8. Cuenta regresiva 3-2-1 antes de contar
> **Anulada por D18 y D19:** con una sola persona no hace falta emparejar el arranque; se cuenta en cuanto la persona es elegible.

- **Por qué:** sin ella, el primero que aparece en cámara empieza a sumar antes que el otro. Cuesta poco y prepara la versión de competencia.

## D9. Sin framework de UI (sin React)
- **Por qué:** el núcleo es un ciclo que dibuja en canvas cuadro por cuadro, y React no aporta nada ahí. Se puede agregar después para menús o un leaderboard.

## D10. Grabar puntos del cuerpo, no video, para calibrar y probar
- **Por qué:** es reproducible y ligero, permite ajustar umbrales en segundos y se convierte en pruebas automáticas. Además, no guarda imágenes de personas.

## D11. Modelos y WASM servidos localmente
- **Por qué:** el juego debe funcionar sin internet en un evento.

## D12. Sin suavizado de la señal
- **Por qué:** a 30 fps, cualquier filtro de promedio retrasa y aplana los picos del movimiento rápido. Del ruido se encarga el margen de tolerancia de los umbrales.

## D13. Solo la mano de arriba necesita el codo doblado
- **Decisión:** el filtro de codo se aplica al brazo cuya mano queda arriba en la fase nueva. El brazo de abajo puede estar recto.
- **Por qué:** en las grabaciones reales de la Fase 0, durante el gesto la mano de arriba tiene el codo en ~50–60°, pero la de abajo queda casi recta (~165–175°). Exigir ambos codos doblados contaba 0 de 20 en la serie lenta. Con brazos rectos, la mano de arriba queda en ~175°, así que el filtro sigue descartándolos. Lo aprobó el dueño.
- **Se reabre si:** aparecen falsos positivos con un brazo doblado y el otro recto.

## D14. Fusión de poses duplicadas
- **Decisión:** dos poses cuyo punto medio entre hombros está a menos de `DUPLICATE_MAX_DISTANCE × ancho de hombros` son la misma persona; se conserva la de mayor visibilidad mínima.
- **Desde D18:** en vivo el detector busca una sola pose y no hay duplicados. La fusión se conserva porque las grabaciones de prueba se hicieron buscando 3 poses y traen poses fantasma; sin ella, `espalda` sube de 2 a 3 conteos falsos.
- **Por qué:** con una sola persona, MediaPipe entregó a veces 2 o 3 poses encimadas, sobre todo al acercarse a la cámara, pero también de pie y con buena visibilidad, hasta 0.7 s seguidos. Sin fusionarlas, un jugador duplicado dispararía "falta jugador" o el bloqueo por más de 2 personas. Lo aprobó el dueño.
- **Se reabre si:** se vuelve a buscar más de una pose.

## D15. Telemetría de MediaPipe bloqueada
- **Decisión:** `index.html` declara la CSP `connect-src 'self'`.
- **Por qué:** `@mediapipe/tasks-vision` 1.2.x envía métricas de uso a `odml.pa.googleapis.com` y no tiene opción para apagarlo. El proyecto corre local y sin cuentas; la CSP impide cualquier conexión fuera del propio servidor. MediaPipe tolera el fallo y deja de intentarlo.
- **Se reabre si:** hace falta conectarse a otro origen (por ejemplo, un leaderboard en línea).

## D16. Una persona girada de tres cuartos sí cuenta
- **Decisión:** no hay filtro de orientación para personas giradas. Quien hace el gesto girado ~30–50° cuenta.
- **Por qué:** en la grabación de perfil (medio giro) MediaPipe dio visibilidad ~1.0 a nariz y ojos, así que el requisito de cara no la descartó. En 2D no hubo un umbral seguro: la proporción hombros/torso de esa grabación (~0.62–0.70) se traslapa con la de frente (≥ 0.67), y el mejor umbral dejaba 2 conteos y podía rechazar a alguien de frente. El dueño prefirió aceptar los giros parciales.
- **Se reabre si:** hace falta excluir giros. La opción estudiada es usar la profundidad (z) de MediaPipe, que mide el giro directamente, pero cambia el formato de grabación.

## D17. De espaldas se aceptan conteos falsos ocasionales
- **Decisión:** no se agrega una regla de orientación para espaldas. La grabación de prueba de espaldas contó 2–3 en 23 s, según cómo se elige la pose entre las 3 que trae; la prueba acepta hasta 3. Falta regrabarla con `numPoses: 1` para conocer el número real.
- **Por qué:** lo decidió el dueño: jugar de espaldas no es un caso real. La alternativa estudiada, que sería la que se aplicaría si se reabre, es marcar como no elegible a quien tenga los hombros invertidos en pantalla (hombro izquierdo a la derecha). En los datos separa limpio: de frente nunca pasa y de espaldas pasa en el 90% de los cuadros.
- **Se reabre si:** los conteos de espaldas aparecen en juego real.

## D18. Una sola persona
- **Decisión (2026-11-26):** la app detecta y cuenta a **una sola persona**, con su contador arriba de la cabeza. `numPoses: 1`. Se quitan la línea central, la identidad por lado, el bloqueo por más de 2 personas, los estados de ronda y el filtro de gente al fondo.
- **Por qué:** lo decidió el dueño. No habrá personas detrás de la cámara.
- **Efectos:** la inferencia sube de ~38 a ~55 fps y desaparecen las poses duplicadas en vivo. Quedan anuladas D3, D6, D7 y D8, y las Fases 3 y 4 originales.
- **Se reabre si:** vuelve el modo de 2 jugadores. El historial de git conserva el diseño anterior.

## D19. Reinicio del contador y mensajes guía
- **Decisión:**
  - El contador vuelve a 0 si **no hay nadie** frente a la cámara durante 5 s (`ABSENT_RESET_MS`). Una persona presente pero no elegible no cuenta como ausente.
  - La **barra espaciadora** pone el contador en 0 en cualquier momento; la persona sigue elegible.
  - Sin cuenta regresiva: se cuenta en cuanto la persona es elegible.
  - Mensajes guía abajo al centro: "Colócate frente a la cámara" sin nadie, y qué corregir cuando la persona no es elegible.
- **Por qué:** lo decidió el dueño. Pensado para que en un evento cada persona empiece en 0 sin tocar la laptop, y con una tecla para el operador.
- **Se reabre si:** el reinicio automático borra cuentas de alguien que solo se movió un momento.

## D20. Juego en línea con Vercel + Supabase
- **Decisión (2026-11-26):** sobre el contador se construye un juego en línea de dos jugadores, cada uno con su laptop. Vercel sirve la página y la API (árbitro); Supabase da Postgres, Auth y Realtime. Las dos en plan gratuito. Detalle en `docs/plans/`.
- **Por qué:** lo decidió el dueño; es un proyecto escolar y debe ser gratis. Vercel solo no basta: en el plan gratuito sus WebSockets se cortan a los 5 min y las funciones no comparten memoria, así que la cola, las partidas y el tiempo real no pueden vivir solo ahí. Supabase da el tiempo real administrado y la base de datos. Se descartó un servidor Node en Render porque su plan gratuito se duerme tras 15 min.
- **Efectos:** se quita la regla "sin backend, sin base de datos, sin cuentas" (era para enfocar la primera etapa en el conteo). D11 queda solo para Práctica: el modo en línea necesita internet. D15 se amplía: `connect-src` permite el propio sitio y el proyecto de Supabase; la telemetría de MediaPipe sigue bloqueada. El conteo sigue en el navegador y el video nunca sale de la laptop.
- **Se reabre si:** los límites gratuitos no alcanzan, o se quiere la cámara del rival (ver `docs/plans/10-camara-del-rival.md`).

## D21. Cuentas con nombre de usuario y contraseña
- **Decisión:** registro con usuario y contraseña (Supabase Auth, con un correo interno que nadie ve). Sin recuperación por correo.
- **Por qué:** lo decidió el dueño. Sin contraseña, cualquiera podría entrar como otra persona.

## D22. Todas las batallas suman al perfil
- **Decisión:** las batallas entre amigos y las aleatorias suman al perfil. Se guardan victorias, derrotas y empates.
- **Por qué:** lo decidió el dueño.

## D23. Abandono: la partida sigue para el que se queda
- **Decisión:** si un jugador sale o pierde la conexión más de 10 s durante la partida, su conteo se congela en el último valor aceptado. El otro jugador ve un aviso pequeño ("Tu rival abandonó") y **sigue jugando hasta el final de los 60 s**. **Quien abandona nunca gana:**
  - Si el que se quedó hizo **más** que el conteo congelado, gana.
  - Si hizo **lo mismo o menos**, es **empate**.
- **Por qué:** lo decidió el dueño. Salir nunca da ventaja: el que se va ya no puede sumar ni ganar, y el que se queda gana si supera lo que el otro dejó.
- **Se reabre si:** se quiere que abandonar cuente siempre como derrota (el que se queda ganaría aunque haga menos). Es una línea en `shared/matchResult.ts`.
- Antes del "¡YA!", salir sigue cancelando la partida sin sumar a nadie.

## Riesgos conocidos
- **Desenfoque de movimiento y cámara a 30 fps:** los jugadores muy rápidos pueden quedar contados de menos. Se mitiga con luz frontal abundante, desactivando la compensación de poca luz de Windows y, a futuro, con una webcam de 60 fps.
- **Caída a 15 fps con poca luz:** el programa siempre mide y muestra los fps reales y avisa si bajan de 25.
- **Posición de la cámara:** si la laptop queda baja apuntando hacia arriba, las alturas de las muñecas se deforman. Se recomienda colocarla a la altura del pecho.
- **Los Ryzen serie U bajan mucho de velocidad con batería:** probar siempre conectado a la corriente y en modo de máximo rendimiento.
