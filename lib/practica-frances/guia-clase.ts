/**
 * Guía de la clase: traduce el estado de reproducción del aula a una
 * instrucción corta («qué pasa ahora» y «qué hago después») y al control que
 * hay que pulsar.
 *
 * Es una función pura sobre `PlaybackView.phase` y el tipo de página, para que
 * la barra de guía no tenga que repetir la lógica del aula ni tocarla.
 */

import type { PlaybackPhase } from '@/lib/playback/derived-state';

export type GuideSceneType = 'slide' | 'quiz' | 'interactive' | 'pbl';

/** Controles del aula que la guía sabe señalar. */
export type GuideTarget =
  | 'play'
  | 'next'
  | 'voice'
  | 'text'
  | 'cueReplies'
  | 'join'
  | 'stopDiscussion'
  | 'quizStart'
  | 'quizSubmit'
  | 'canvas';

export type GuideTone = 'info' | 'yourTurn' | 'waiting' | 'done';

export interface GuideInput {
  phase: PlaybackPhase;
  sceneType: GuideSceneType | null;
  /** Índice de la página actual, desde 0. -1 si no hay página. */
  sceneIndex: number;
  sceneCount: number;
  /** La página actual aún se está generando. */
  pendingScene: boolean;
  /** Tipo de sesión en vivo: 'qa' (tu pregunta) o 'discussion' (debate). */
  sessionType: string | null;
}

export interface GuideStep {
  /** «Página 3 de 8». Vacío si no hay páginas. */
  progress: string;
  /** Qué está pasando ahora. */
  now: string;
  /** Qué tiene que hacer el alumno, o null si no tiene que hacer nada. */
  next: string | null;
  /** Control que hay que pulsar, si lo hay. */
  target: GuideTarget | null;
  tone: GuideTone;
  /** Si se ofrecen los botones de práctica (ver `PRACTICE_ACTIONS`). */
  practice: boolean;
}

export function computeGuide(input: GuideInput): GuideStep {
  const { phase, sceneType, sceneIndex, sceneCount, pendingScene, sessionType } = input;
  const hasPage = sceneIndex >= 0 && sceneCount > 0;
  const isLast = hasPage && sceneIndex >= sceneCount - 1;
  const progress = hasPage ? `Página ${sceneIndex + 1} de ${sceneCount}` : '';

  const step = (
    now: string,
    next: string | null,
    target: GuideTarget | null,
    tone: GuideTone = 'info',
  ): GuideStep => ({
    progress,
    now,
    next,
    target,
    tone,
    // Practicar tiene sentido en una página explicada, no mientras la app
    // espera otra respuesta ni en un cuestionario o una actividad.
    practice:
      tone !== 'yourTurn' &&
      tone !== 'waiting' &&
      (sceneType === 'slide' || sceneType === null) &&
      hasPage,
  });

  if (pendingScene) {
    return step(
      'Esta página todavía se está preparando.',
      'Espera unos segundos; empezará sola cuando esté lista.',
      null,
      'waiting',
    );
  }

  // Las fases en las que el alumno tiene que actuar van primero: valen en
  // cualquier tipo de página.
  if (phase === 'cueUser') {
    return step(
      'Te toca hablar: el profesor espera tu respuesta.',
      'Responde en francés: pulsa el micrófono y habla, escribe tu respuesta o elige una de las respuestas sugeridas.',
      'cueReplies',
      'yourTurn',
    );
  }
  if (phase === 'waitingProactive') {
    return step(
      'El profesor propone un debate sobre este tema.',
      'Pulsa «Unirme» para participar o «Omitir» para seguir con la clase.',
      'join',
      'yourTurn',
    );
  }
  if (phase === 'discussionActive') {
    if (sessionType === 'qa') {
      return step(
        'El profesor está respondiendo a tu pregunta.',
        'Escucha. Puedes volver a preguntar con el micrófono o escribiendo. Para volver a la clase, pulsa «Detener».',
        'stopDiscussion',
      );
    }
    return step(
      'Debate en curso: el profesor y los compañeros están hablando.',
      'Interviene cuando quieras con el micrófono o escribiendo. Para volver a la clase, pulsa «Detener».',
      'voice',
    );
  }
  if (phase === 'discussionPaused') {
    return step(
      'El debate está en pausa.',
      'Pulsa ▶ en la burbuja para continuar o escribe algo para seguir hablando.',
      'voice',
    );
  }

  if (sceneType === 'quiz') {
    return step(
      'Cuestionario: comprueba lo que aprendiste.',
      'Pulsa «Iniciar cuestionario», responde todas las preguntas y pulsa «Enviar respuestas». Después pasa a la página siguiente.',
      'quizSubmit',
    );
  }
  if (sceneType === 'interactive' || sceneType === 'pbl') {
    return step(
      'Actividad práctica: trabaja con lo que ves en pantalla.',
      isLast
        ? 'Sigue las instrucciones de la actividad. Es la última página de la clase.'
        : 'Sigue las instrucciones de la actividad y, cuando acabes, pulsa ⏭ para ir a la página siguiente.',
      isLast ? 'canvas' : 'next',
    );
  }

  switch (phase) {
    case 'idle':
      return step(
        'La clase está lista para empezar.',
        'Pulsa ▶ para que el profesor empiece a explicar.',
        'play',
      );
    case 'lecturePlaying':
      return step(
        'El profesor está explicando. Escucha y mira la diapositiva.',
        'No tienes que pulsar nada. Si tienes una duda, pulsa el micrófono o escribe para preguntar.',
        null,
      );
    case 'lecturePaused':
      return step('La clase está en pausa.', 'Pulsa ▶ para continuar.', 'play');
    case 'completed':
      return isLast
        ? step(
            'Terminaste la última página de la clase.',
            'Practica con «Hazme una pregunta» o pulsa ⏭ para ver el resumen final.',
            'next',
            'done',
          )
        : step(
            'Terminaste esta página.',
            'Antes de seguir, practica: pulsa «Hazme una pregunta» y responde en francés. Luego pulsa ⏭ para ir a la página siguiente.',
            'next',
            'done',
          );
    default:
      return step('Clase en curso.', null, null);
  }
}

/**
 * Atajos de práctica: cada uno envía al profesor una petición en español, como
 * si el alumno la hubiera escrito, y abre una conversación sobre la página.
 */
export interface PracticeAction {
  id: string;
  label: string;
  message: string;
}

export const PRACTICE_ACTIONS: readonly PracticeAction[] = [
  {
    id: 'pregunta',
    label: 'Hazme una pregunta',
    message:
      'Hazme una pregunta sencilla en francés sobre esta página para practicar en voz alta. Espera mi respuesta en francés y luego corrígeme en español.',
  },
  {
    id: 'repetir',
    label: 'Frase para repetir',
    message:
      'Dame una frase corta en francés de esta página para repetirla en voz alta, con su traducción. Espera a que la repita y dime en español si la dije bien.',
  },
  {
    id: 'despacio',
    label: 'Más despacio',
    message: 'Repite la última explicación más despacio y con frases cortas.',
  },
  {
    id: 'espanol',
    label: 'Explícalo en español',
    message:
      'Explícame este punto de forma breve y sencilla en español, con un ejemplo en francés.',
  },
  {
    id: 'vocabulario',
    label: 'Vocabulario clave',
    message:
      'Dame las 5 palabras en francés más importantes de esta página, con su traducción al español y un ejemplo corto de cada una.',
  },
];

/** Pasos del recorrido inicial. */
export interface TourStep {
  target: GuideTarget | 'guide' | 'practice';
  title: string;
  body: string;
}

export const TOUR_STEPS: readonly TourStep[] = [
  {
    target: 'guide',
    title: 'Esta barra te guía',
    body: 'Aquí verás siempre en qué página estás, qué está pasando y qué tienes que pulsar después. Con «Muéstrame» se marca el botón.',
  },
  {
    target: 'canvas',
    title: 'La lección',
    body: 'Aquí aparecen las diapositivas, los cuestionarios y las actividades.',
  },
  {
    target: 'play',
    title: 'Empezar y pausar',
    body: 'Pulsa ▶ para que el profesor hable. Vuelve a pulsarlo para pausar.',
  },
  {
    target: 'voice',
    title: 'Hablar en francés',
    body: 'Pulsa el micrófono para hablar o el globo para escribir. Puedes interrumpir al profesor para preguntar. Cuando veas «Te toca hablar», responde aquí.',
  },
  {
    target: 'practice',
    title: 'Practica cuando quieras',
    body: 'Estos botones piden al profesor una pregunta, una frase para repetir, más calma o una explicación en español. Responde siempre en voz alta.',
  },
  {
    target: 'next',
    title: 'Página siguiente',
    body: 'Cuando termines una página, pulsa ⏭ para pasar a la siguiente.',
  },
];

export const TOUR_SEEN_KEY = 'practica-frances.guia-clase.recorrido-visto';
export const GUIDE_HIDDEN_KEY = 'practica-frances.guia-clase.oculta';
