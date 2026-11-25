import type { CycleEvent, CycleStep, Phase } from '../core/cycleCounter';
import { KEYPOINT_NAMES } from '../core/types';
import type { KeypointName, Person } from '../core/types';
import { formatFps } from './renderer';
import type { Renderer } from './renderer';

export interface DebugData {
  model: string;
  width: number;
  height: number;
  nominalFps: number | undefined;
  processedFps: number | null;
  inferenceMaxMs: number | null;
  persons: readonly Person[];
  /** Counting step of the player in this frame; null without a player. */
  step: CycleStep | null;
  /** Last thing the counter did, kept so it stays readable for a moment. */
  lastEvent: { event: CycleEvent; secondsAgo: number } | null;
}

const PHASE_LABEL: Record<Phase, string> = {
  A: 'A (mano izquierda arriba)',
  B: 'B (mano derecha arriba)',
};

const EVENT_LABEL: Record<CycleEvent, string> = {
  enter: 'empieza un ciclo',
  switch: 'primer cambio del ciclo',
  count: '+1 six seven',
  restart: 'demasiado lento: ciclo nuevo',
  rejectedElbow: 'rechazado: codo de la mano de arriba',
  rejectedBand: 'rechazado: muñeca fuera de la franja',
  rejectedTooFast: 'rechazado: cambio demasiado rápido',
};

export function drawDebugPanel(renderer: Renderer, data: DebugData): void {
  const maxMs = data.inferenceMaxMs === null ? '--' : data.inferenceMaxMs.toFixed(1);
  const lines = [
    `Modelo: ${data.model} (GPU)`,
    `Video: ${data.width}x${data.height}, nominal ${formatFps(data.nominalFps ?? null)}`,
    `Cuadros procesados: ${formatFps(data.processedFps)}`,
    `Inferencia máxima: ${maxMs} ms`,
    `Personas detectadas: ${data.persons.length}`,
    ...data.persons.map((person, i) => {
      const worst = leastVisible(person);
      const visibility = person.keypoints[worst].visibility.toFixed(2);
      return `  #${i + 1}: visibilidad mínima ${visibility} (${worst})`;
    }),
    ...playerLines(data),
  ];
  renderer.drawTextBox(lines, { x: 12, y: 96, size: 18, color: '#9fe8ff' });
}

function playerLines({ step, lastEvent }: DebugData): string[] {
  if (!step) return ['Jugador: nadie'];
  const { state, d, zone, elbows } = step;
  const signed = (n: number): string => (n >= 0 ? '+' : '') + n.toFixed(2);
  return [
    'Jugador (el más cercano):',
    `  d: ${d === null ? '--' : signed(d)}   zona: ${zone ?? 'muerta'}`,
    `  fase: ${state.phase ? PHASE_LABEL[state.phase] : '--'}   cambios: ${state.validSwitches}/2`,
    `  codo izquierdo: ${Math.round(elbows.left)}°   codo derecho: ${Math.round(elbows.right)}°`,
    `  último evento: ${
      lastEvent ? `${EVENT_LABEL[lastEvent.event]} (hace ${lastEvent.secondsAgo.toFixed(1)} s)` : '--'
    }`,
  ];
}

function leastVisible({ keypoints }: Person): KeypointName {
  return KEYPOINT_NAMES.reduce((worst, name) =>
    keypoints[name].visibility < keypoints[worst].visibility ? name : worst,
  );
}
