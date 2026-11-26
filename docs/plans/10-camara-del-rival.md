# Plan 10 — Ver al rival durante la batalla (pendiente, opcional)

> Estado: **pendiente**. El dueño lo quiere como agregado si no es muy complicado. Va **después de la Fase 9**: el juego funciona completo sin esto.

## ¿Se puede?
**Sí, y sin cambiar la arquitectura.** Dificultad: **media**. Hay dos formas; la primera es mucho más barata.

| | A. Esqueleto del rival | B. Video del rival |
|---|---|---|
| Qué se ve | La figura de puntos y líneas del rival, moviéndose | La cámara real del rival |
| Qué viaja | Los 11 puntos que ya calcula MediaPipe (pocos bytes) | Video comprimido, ~200–300 kbps |
| Tecnología | El canal `match:<id>` de Supabase que ya existe | WebRTC (conexión directa entre las dos laptops) |
| Privacidad | No sale ninguna imagen de la persona | Sale video (directo al rival, no se guarda) |
| Costo en la laptop | Casi nada | Codificar video mientras corre MediaPipe: hay que medirlo en la Ryzen 7735U |
| Riesgo | Gasta mensajes de Supabase (abajo) | En algunas redes (escuela, datos móviles) la conexión directa falla y hace falta un servidor TURN |
| Trabajo | ~2–3 días | ~1–2 semanas |

**Propuesta:** hacer primero **A**. Si se queda corto, hacer **B** encima.

## A. Esqueleto del rival
- Cada cliente manda por `match:<id>` sus 11 puntos **normalizados** (0–1, ya en espejo) **5 veces por segundo**, junto con el conteo en vivo (Plan 06).
- El otro los dibuja en un recuadro arriba a la derecha (`render/opponentView.ts`), con el mismo dibujo de esqueleto que ya existe, interpolando entre muestras para que se vea fluido.
- Límite de Supabase gratis: 100 mensajes por segundo en total. A 5 por segundo por jugador son 10 por partida → unas **10 partidas a la vez**. Para un proyecto escolar alcanza; si no, bajar a 3 por segundo.
- Bonus: los mismos puntos sirven después para que la API **recuente** el conteo (la opción fuerte del Plan 08).

## B. Video del rival (WebRTC)
- **Conexión directa** entre las dos laptops con `RTCPeerConnection`. El video no pasa por Vercel ni por Supabase.
- **Señalización** (el "apretón de manos" inicial: oferta, respuesta y candidatos ICE) por el canal `match:<id>` que ya existe. No hace falta otro servidor.
- **STUN** gratis (por ejemplo, los públicos de Google) para que las laptops se encuentren a través del router. Funciona en la mayoría de las casas.
- **TURN** para redes que bloquean la conexión directa (redes de escuela, algunos datos móviles). Aquí el video sí pasa por un servidor ajeno. Hay proveedores con nivel gratuito y cuota mensual; elegir uno y verificar su cuota al implementarlo. Sin TURN, en esas redes simplemente no se ve el video.
- **Calidad baja a propósito:** 320×180 a 15 fps. La cámara de 1280×720 sigue siendo la que usa MediaPipe; al rival se le manda una copia reducida (`applyConstraints` sobre un clon de la pista o un canvas). Prioridad: que **no bajen los fps de la inferencia**.
- **Opcional y apagado por defecto:** un interruptor "Mostrar mi cámara a mi rival" en la revisión de cámara. Cada quien decide por sí mismo.
- **Si falla, no pasa nada:** si en 5 s no conecta, se oculta el recuadro (o se muestra el esqueleto de la opción A). La partida, el conteo y el resultado no dependen del video.

## Dónde se programaría
| Archivo | Qué hace |
|---|---|
| `src/core/poseCodec.ts` | **Puro**: empaquetar y desempaquetar los 11 puntos normalizados (A) |
| `src/render/opponentView.ts` | Recuadro del rival: esqueleto (A) o `<video>` (B) |
| `src/net/peer.ts` | WebRTC: oferta/respuesta por el canal de la partida, STUN/TURN, reintento (B) |
| `src/ui/screens/cameraCheck.ts` | Interruptor "Mostrar mi cámara a mi rival" (B) |
| `shared/protocol.ts` | Mensajes `pose` (A) y `rtc.offer` / `rtc.answer` / `rtc.ice` (B) |

## Criterios de aceptación (cuando se haga)
- [ ] A: veo el esqueleto del rival moverse con menos de medio segundo de retraso.
- [ ] B: en dos casas distintas, veo el video del rival durante la partida.
- [ ] Con el recuadro del rival activo, los fps de inferencia no bajan más de 2 respecto a Práctica.
- [ ] Si el video no conecta, la partida sigue igual.
- [ ] Con el interruptor apagado, mi cámara no se manda.
