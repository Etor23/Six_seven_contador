# Roadmap — Contador 67

Trabaja **una fase a la vez**. Una fase termina cuando cumple todos sus criterios de aceptación, con `npm run typecheck` y `npm test` en verde.

> **2026-11-26:** el proyecto pasó de 2 jugadores a **una sola persona** (D18). Las Fases 3 y 4 originales (dos jugadores por lado; estados del juego) quedan anuladas y las reemplaza la nueva Fase 3. Los criterios que dependían de una segunda persona quedan anulados.

## Fase 0 — Prueba técnica de cámara y detector ✅
**Objetivo:** confirmar que el hardware y la cámara aguantan antes de escribir lógica.
- Proyecto Vite + TypeScript strict + Vitest y los scripts de `CLAUDE.md`.
- Modelos y WASM de MediaPipe en `public/mediapipe/`.
- Cámara en espejo, esqueletos, medidores de fps de la cámara y de la inferencia siempre visibles.
- Tecla `D` para el debug y tecla `R` para grabar o descargar el JSON de puntos.

**Criterios de aceptación**
- ~~Con 2 personas a 2–3 m, ambos esqueletos se ven estables.~~ Anulado por D18.
- [x] Los fps de la inferencia son ≥ 30 con el modelo `full`.
  - Resultado: con `numPoses: 3`, 40–60 fps con la cámara real y ~38 simulando 2–3 personas. Con `numPoses: 1` (D18), ~55 fps. Hay caídas cuando la ventana del navegador queda en segundo plano o con el plan de energía "Equilibrado"; ocurren igual con `lite`.
- [x] Los fps de la cámara se miden y se muestran, y aparece el aviso si bajan de 25.
- [x] Funciona sin conexión a internet.
- [x] Se puede grabar y descargar un JSON válido.

## Fase 1 — Conteo de 1 persona ✅
- `geometry`, `cycleCounter` y `config`.
- Contador en pantalla, con el valor de `d` y la fase en el debug.

**Criterios de aceptación**
- [x] Todas las pruebas sintéticas del conteo pasan (ver ARCHITECTURE §9).
- [x] Con los fixtures reales, el conteo queda dentro de ±1 de lo contado a mano en series de 20 ciclos a velocidad normal.
  - Resultado: normal 1, normal 2 y rápida dan 20; lenta da 19. La muy rápida da 30 contra 26 contados a mano; la señal muestra 30 ciclos regulares, así que el conteo a mano está pendiente de revisar.
- [x] Brazos rectos y estiramientos dan 0.

## Fase 2 — Elegibilidad ✅
- `dedupe` (D14) y `eligibility` (con margen de cuadros).
- El debug muestra el motivo de no elegibilidad.

**Criterios de aceptación**
- [x] ~~Una persona de espaldas o de perfil no cuenta.~~ Cambiado por decisión del dueño: girada de tres cuartos sí cuenta (D16); de espaldas cuenta casi nada (D17).
- [x] Si a la persona se le salen las caderas o la cara de cuadro, no cuenta. Grabaciones: sale-cadera 21 de 22, sale-cara 20 de 20, sale-medio-ciclo 7.
- ~~Una persona al fondo se ignora.~~ Anulado por D18 (no habrá personas detrás).
- [x] Perder la elegibilidad a mitad del ciclo descarta el ciclo parcial y conserva el contador.

## Fase 3 — Una persona: reinicio y mensajes
- `numPoses: 1`, sin línea central (D18).
- `session`: reinicio automático a los 5 s sin nadie y manual con la barra espaciadora (D19).
- Mensajes guía según SPEC §6.

**Criterios de aceptación**
- [x] Pruebas de `session` y de mensajes en verde: 4.8 s sin nadie conserva la cuenta; 5 s la pone en 0 una sola vez; la siguiente persona empieza en 0; una persona no elegible no dispara el reinicio; la barra espaciadora pone 0 y se sigue contando.
- [ ] Prueba manual: salir 3 s y regresar conserva la cuenta; salir 6 s la pone en 0.
- [ ] Prueba manual: la barra espaciadora pone el contador en 0.
- [ ] Prueba manual: sin nadie aparece "Colócate frente a la cámara"; al acercarse hasta perder la cadera aparece "Aléjate un poco: no se ve tu cadera".
- [ ] Regrabar `espalda` con `numPoses: 1` para conocer los conteos falsos reales (D17).

## Después (no implementar todavía)
- Tiempo límite, pantalla de resultados.
- Sonido y animaciones.
- Leaderboard local.
- Soporte para webcam de 60 fps y calibración automática de umbrales.
