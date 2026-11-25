# Roadmap — Contador 67

Trabaja **una fase a la vez**. Una fase termina cuando cumple todos sus criterios de aceptación, con `npm run typecheck` y `npm test` en verde.

## Fase 0 — Prueba técnica de cámara y detector
**Objetivo:** confirmar que el hardware y la cámara aguantan antes de escribir lógica.
- Proyecto Vite + TypeScript strict + Vitest y los scripts de `CLAUDE.md`.
- Modelos y WASM de MediaPipe en `public/mediapipe/`.
- Cámara en espejo, esqueletos de todas las personas detectadas, línea central.
- Medidores de fps de la cámara y de la inferencia, siempre visibles.
- Tecla `D` para el debug y tecla `R` para grabar o descargar el JSON de puntos.

**Criterios de aceptación**
- [ ] Con 2 personas a 2–3 m, ambos esqueletos se ven estables. **Pendiente:** no hubo una segunda persona disponible; el dueño aprobó seguir y hacer esta prueba antes de la Fase 3.
- [x] Los fps de la inferencia son ≥ 30 con el modelo `full`. Si no, cambiar a `lite` y anotar el resultado.
  - Resultado: `full` da 40–60 fps con 1 persona y la cámara real, y ~38 fps simulando 2–3 personas. Hay caídas cuando la ventana del navegador queda en segundo plano o con el plan de energía "Equilibrado"; ocurren igual con `lite`.
- [x] Los fps de la cámara se miden y se muestran, y aparece el aviso si bajan de 25.
- [x] Funciona sin conexión a internet.
- [x] Se puede grabar y descargar un JSON válido.

**Al terminar:** grabar varias sesiones reales (1 persona lenta, rápida y muy rápida; brazos rectos; estiramientos) y guardarlas en `tests/fixtures/`. Hecho: 7 sesiones, a ~1.3 m de la cámara por falta de espacio.

## Fase 1 — Conteo de 1 persona
- `geometry`, `cycleCounter` y `config`.
- Contador de una sola persona en pantalla, con el valor de `d` y la fase en el debug.

**Criterios de aceptación**
- [x] Todas las pruebas sintéticas del conteo pasan (ver ARCHITECTURE §9).
- [x] Con los fixtures reales, el conteo queda dentro de ±1 de lo contado a mano en series de 20 ciclos a velocidad normal.
  - Resultado: lenta, normal 1, normal 2 y rápida dan exactamente 20. La muy rápida da 30 contra 26 contados a mano; la señal muestra 30 ciclos regulares, así que el conteo a mano está pendiente de revisar.
- [x] Brazos rectos y estiramientos dan 0.

## Fase 2 — Elegibilidad y zona de juego
- `dedupe` (fusión de poses duplicadas, D14), `eligibility` (con margen de cuadros) y `playZone`.
- El debug muestra el motivo de no elegibilidad.

**Criterios de aceptación**
- [x] ~~Una persona de espaldas o de perfil no cuenta.~~ Cambiado por decisión del dueño: girada de tres cuartos sí cuenta (D16); de espaldas cuenta casi nada, como máximo 2 en la grabación de prueba (D17).
- [x] Si a una persona se le salen las caderas o la cara de cuadro, no cuenta. Grabaciones: sale-cadera 21 de 22, sale-cara 20 de 20, sale-medio-ciclo 7.
- [ ] Una persona al fondo se ignora. Cubierto con pruebas sintéticas; **pendiente** de confirmar con una segunda persona real.
- [x] Perder la elegibilidad a mitad del ciclo descarta el ciclo parcial y conserva el contador (pruebas sintéticas y sale-medio-ciclo).

## Fase 3 — Dos jugadores por lado
- `sideAssignment`. Dos contadores independientes con su etiqueta "Jugador 1" o "Jugador 2".

**Criterios de aceptación**
- [ ] Cada jugador cuenta solo sus propios six sevens.
- [ ] 2 personas en el mismo lado no generan dos jugadores.

## Fase 4 — Estados del juego y temporizadores
- `gameState` completo: `WAITING`, `COUNTDOWN`, `PLAYING`, `PLAYER_MISSING`, `BLOCKED` y la regla única de anomalías de 5 s.
- Mensajes en pantalla según SPEC §6.

**Criterios de aceptación**
- [ ] Todas las pruebas de estados de ARCHITECTURE §9 pasan.
- [ ] Prueba manual: un jugador sale 3 s y regresa → se continúa. Sale 6 s → la ronda se reinicia.
- [ ] Prueba manual: entra una tercera persona → mensaje "Solo se permiten 2 jugadores" y contadores congelados.

## Después (no implementar todavía)
- Modo competencia: ronda con tiempo límite, ganador, pantalla de resultados.
- Sonido y animaciones.
- Leaderboard local.
- Reidentificación facial para evitar que alguien herede un contador (requiere manejar datos biométricos).
- Soporte para webcam de 60 fps y calibración automática de umbrales.
