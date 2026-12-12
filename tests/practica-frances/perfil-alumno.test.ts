import { describe, expect, it } from 'vitest';
import { withServerLearnerProfile } from '@/lib/practica-frances/perfil-alumno';

describe('withServerLearnerProfile', () => {
  it('no cambia nada sin la variable', () => {
    expect(withServerLearnerProfile({ nickname: 'R' }, 100, {})).toEqual({ nickname: 'R' });
    expect(withServerLearnerProfile(undefined, 100, {})).toBeUndefined();
  });

  it('añade el perfil fijo cuando el navegador no manda ninguno', () => {
    const env = { OPENMAIC_LEARNER_PROFILE: 'Teach in Spanish.' };
    expect(withServerLearnerProfile(undefined, 100, env)).toEqual({ bio: 'Teach in Spanish.' });
  });

  it('pone el perfil fijo delante del del navegador y respeta el límite', () => {
    const env = { OPENMAIC_LEARNER_PROFILE: 'Teach in Spanish.' };
    expect(withServerLearnerProfile({ nickname: 'R', bio: 'Me gusta viajar' }, 100, env)).toEqual({
      nickname: 'R',
      bio: 'Teach in Spanish.\nMe gusta viajar',
    });
    expect(withServerLearnerProfile({ bio: 'xxxxxxxx' }, 10, env)?.bio).toHaveLength(10);
  });
});
