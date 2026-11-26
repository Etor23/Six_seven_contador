import type { CycleEvent, CycleStep, Phase } from '../core/cycleCounter';
import type { EligibilityState, IneligibleReason } from '../core/eligibility';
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
  eligibility: EligibilityState;
  /** Time left before the automatic reset, or null when it is not pending. */
  autoResetInMs: number | null;
  /** Counting step of the player in this frame; null when not counting. */
  step: CycleStep | null;
  /** Last thing the counter did, kept so it stays readable for a moment. */
  lastEvent: { event: CycleEvent; secondsAgo: number } | null;
}

const PHASE_LABEL: Record<Phase, string> = {
  A: 'A (mano izquierda arriba)',
  B: 'B (mano derecha arriba)',
};

const REASON_LABEL: Record<IneligibleReason, string> = {
  absent: 'no hay nadie frente a la cámara',
  face: 'no se ve la cara',
  shoulders: 'no se ven los hombros',
  hips: 'no se ve la cadera',
  arms: 'no se ven codos o muñecas',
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

function playerLines({ step, lastEvent, eligibility, autoResetInMs }: DebugData): string[] {
  const { eligible, reason } = eligibility;
  const status = eligible
    ? reason
      ? `sí (margen: ${REASON_LABEL[reason]})`
      : 'sí'
    : `no: ${reason ? REASON_LABEL[reason] : 'esperando cuadros seguidos'}`;
  const header = [`Jugador, elegible: ${status}`];
  if (autoResetInMs !== null) {
    header.push(`  contador a 0 en ${(autoResetInMs / 1000).toFixed(1)} s si nadie regresa`);
  }
  if (!step) return header;
  const { state, d, zone, elbows } = step;
  const signed = (n: number): string => (n >= 0 ? '+' : '') + n.toFixed(2);
  return [
    ...header,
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
