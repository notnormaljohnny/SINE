import { TAU, sampleWave, type Wave } from '../physics/waveModel';
import type { Prediction } from './firstLesson';

export const initialStringAmplitude = 45;
const zeroTolerance = 0.005;

export function stringPosition(
  amplitude: number,
  phase: number,
  position: number,
) {
  if (position <= 0 || position >= 1) return 0;
  return (
    (amplitude / 100) * Math.sin(Math.PI * position) * Math.cos(TAU * phase)
  );
}

export function checkEquilibrium(amplitude: number, phase: number) {
  if (amplitude === 0)
    return {
      passed: false,
      text: 'Ponech struně nenulovou amplitudu. Úkolem je najít okamžik, kdy kmitající bod právě míjí rovnováhu.',
    };
  const passed =
    Math.abs(stringPosition(amplitude, phase, 0.5)) <= zeroTolerance;
  return {
    passed,
    text: passed
      ? 'Bod právě míjí rovnováhu. Výchylka je téměř nulová, ale nenulová amplituda dovoluje bodu pokračovat v pohybu.'
      : 'Bod je ještě mimo rovnováhu. Posouvej okamžik kmitu, dokud se nedostane k přerušované čáře.',
  };
}

export function checkAmplitude(amplitude: number, increased: boolean) {
  if (!increased)
    return {
      passed: false,
      text: 'Nejprve zvětši amplitudu nad výchozích 45 % a porovnej obě krajní polohy.',
    };
  const passed = amplitude === 0 && stringPosition(amplitude, 0, 0.5) === 0;
  return {
    passed,
    text: passed
      ? 'Při nulové amplitudě je výchylka nulová v každém okamžiku. Bod v tomto modelu zůstává v rovnováze.'
      : 'Krajní polohy se při zvětšení vzdálily od rovnováhy. Teď nastav amplitudu na 0 % a ověř výsledek.',
  };
}

export function checkVacuum(
  wave: Wave,
  compared: boolean,
  prediction?: Prediction,
) {
  if (!prediction)
    return { passed: false, text: 'Vyber nejprve svou předpověď.' };
  const passed =
    compared && wave.amplitude > 0 && sampleWave(wave, 0, 0) === null;
  if (!passed)
    return {
      passed,
      text: 'Porovnej vzduch a vakuum. Pro ověření nech vybrané vakuum a zkus pohnout membránou.',
    };
  return {
    passed,
    text:
      prediction === 'source-only'
        ? 'Předpověď se potvrdila. Membrána stále může kmitat, ale ve vakuu chybí látka, která by poruchu předala dál.'
        : 'Pokus ukázal jiný výsledek než tvoje předpověď. Membrána ve vakuu stále kmitá. Mechanický zvuk se bez látky nešíří.',
  };
}
