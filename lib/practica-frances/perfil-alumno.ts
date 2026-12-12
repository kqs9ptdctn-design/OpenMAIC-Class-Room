/**
 * Perfil fijo del alumno, leído de la variable de entorno
 * `OPENMAIC_LEARNER_PROFILE` y unido al perfil que envía el navegador.
 *
 * La generación usa el perfil para decidir el idioma del curso
 * (`languageDirective`), que después siguen las diapositivas, los diálogos y
 * el chat del aula. Así el idioma de enseñanza queda guardado en la
 * configuración del servidor en vez de depender de cómo esté escrita cada
 * petición o del perfil de cada navegador.
 */

export const LEARNER_PROFILE_ENV = 'OPENMAIC_LEARNER_PROFILE';

export function withServerLearnerProfile(
  profile: { nickname?: string; bio?: string } | undefined,
  maxChars: number,
  env: Record<string, string | undefined> = process.env,
): { nickname?: string; bio?: string } | undefined {
  const fixed = env[LEARNER_PROFILE_ENV]?.trim();
  if (!fixed) return profile;
  const own = profile?.bio?.trim();
  const bio = (own ? `${fixed}\n${own}` : fixed).slice(0, maxChars);
  return { ...(profile ?? {}), bio };
}
