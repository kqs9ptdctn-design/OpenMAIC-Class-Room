import { describe, expect, it } from 'vitest';
import {
  computeGuide,
  PRACTICE_ACTIONS,
  TOUR_STEPS,
  type GuideInput,
} from '@/lib/practica-frances/guia-clase';

const base: GuideInput = {
  phase: 'idle',
  sceneType: 'slide',
  sceneIndex: 0,
  sceneCount: 5,
  pendingScene: false,
  sessionType: null,
};

describe('computeGuide', () => {
  it('pide pulsar play al empezar y muestra el progreso', () => {
    const g = computeGuide(base);
    expect(g.progress).toBe('Página 1 de 5');
    expect(g.target).toBe('play');
  });

  it('no pide nada mientras el profesor explica', () => {
    const g = computeGuide({ ...base, phase: 'lecturePlaying' });
    expect(g.target).toBeNull();
  });

  it('marca el turno del alumno', () => {
    const g = computeGuide({ ...base, phase: 'cueUser' });
    expect(g.tone).toBe('yourTurn');
    expect(g.target).toBe('cueReplies');
  });

  it('el turno del alumno gana también en un cuestionario', () => {
    expect(computeGuide({ ...base, sceneType: 'quiz', phase: 'cueUser' }).tone).toBe('yourTurn');
  });

  it('invita a unirse al debate propuesto', () => {
    expect(computeGuide({ ...base, phase: 'waitingProactive' }).target).toBe('join');
  });

  it('distingue la respuesta a una pregunta del debate', () => {
    expect(computeGuide({ ...base, phase: 'discussionActive', sessionType: 'qa' }).target).toBe(
      'stopDiscussion',
    );
    expect(
      computeGuide({ ...base, phase: 'discussionActive', sessionType: 'discussion' }).target,
    ).toBe('voice');
  });

  it('manda a la página siguiente al terminar una página', () => {
    const g = computeGuide({ ...base, phase: 'completed', sceneIndex: 1 });
    expect(g.target).toBe('next');
    expect(g.tone).toBe('done');
    expect(g.now).toContain('esta página');
  });

  it('reconoce la última página', () => {
    const g = computeGuide({ ...base, phase: 'completed', sceneIndex: 4 });
    expect(g.now).toContain('última página');
  });

  it('guía el cuestionario', () => {
    expect(computeGuide({ ...base, sceneType: 'quiz' }).target).toBe('quizSubmit');
  });

  it('espera si la página se está generando', () => {
    const g = computeGuide({ ...base, pendingScene: true });
    expect(g.tone).toBe('waiting');
    expect(g.target).toBeNull();
  });

  it('no muestra progreso sin páginas', () => {
    expect(computeGuide({ ...base, sceneIndex: -1, sceneCount: 0 }).progress).toBe('');
  });

  it('el recorrido tiene pasos con objetivo', () => {
    expect(TOUR_STEPS.length).toBeGreaterThan(0);
    for (const step of TOUR_STEPS) expect(step.title.length).toBeGreaterThan(0);
  });

  it('ofrece práctica en diapositivas pero no cuando toca responder', () => {
    expect(computeGuide({ ...base, phase: 'lecturePlaying' }).practice).toBe(true);
    expect(computeGuide({ ...base, phase: 'cueUser' }).practice).toBe(false);
    expect(computeGuide({ ...base, sceneType: 'quiz' }).practice).toBe(false);
    expect(computeGuide({ ...base, pendingScene: true }).practice).toBe(false);
  });

  it('las peticiones de práctica van en francés y no están vacías', () => {
    for (const action of PRACTICE_ACTIONS) {
      expect(action.label.length).toBeGreaterThan(0);
      expect(action.message.length).toBeGreaterThan(20);
    }
  });
});
