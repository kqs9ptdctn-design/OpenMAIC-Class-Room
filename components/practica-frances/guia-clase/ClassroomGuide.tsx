'use client';

/**
 * Barra de guía de la clase (práctica de francés).
 *
 * Se monta encima de la lección y dice, en todo momento, en qué página está el
 * alumno, qué está pasando y qué tiene que pulsar después. «Muéstrame» rodea
 * con un anillo el control real del aula; cuando le toca hablar, el anillo se
 * queda fijo. La primera vez que se abre una clase arranca un recorrido corto
 * que se puede saltar y repetir con «?».
 *
 * No cambia el estado del aula: solo lee `PlaybackView.phase` y busca los
 * controles en el DOM por sus etiquetas, así que no hay que tocar el código
 * del upstream más allá de montar este componente.
 */

import { HelpCircle, Hand, Eye, EyeOff, MessageCircle, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '@/lib/hooks/use-i18n';
import { cn } from '@/lib/utils/cn';
import type { PlaybackPhase } from '@/lib/playback/derived-state';
import {
  computeGuide,
  GUIDE_HIDDEN_KEY,
  PRACTICE_ACTIONS,
  TOUR_SEEN_KEY,
  TOUR_STEPS,
  type GuideSceneType,
  type GuideTarget,
} from '@/lib/practica-frances/guia-clase';

type Rect = { x: number; y: number; w: number; h: number };
type AnyTarget = GuideTarget | 'guide' | 'practice';

const RING_PAD = 6;
const SHOW_ME_MS = 5000;

function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function writeFlag(key: string, value: boolean) {
  try {
    if (value) localStorage.setItem(key, '1');
    else localStorage.removeItem(key);
  } catch {
    // almacenamiento no disponible
  }
}

function cssString(value: string) {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

function visible(el: Element | null | undefined): el is Element {
  if (!el) return false;
  const box = el.getBoundingClientRect();
  return box.width > 0 && box.height > 0;
}

function byText(text: string): Element | null {
  for (const button of document.querySelectorAll('button')) {
    if (button.textContent?.trim() === text && visible(button)) return button;
  }
  return null;
}

function first(selectors: string[]): Element | null {
  for (const selector of selectors) {
    for (const el of document.querySelectorAll(selector)) {
      if (visible(el)) return el;
    }
  }
  return null;
}

function useTargetFinder() {
  const { t } = useI18n();
  return useCallback(
    (target: AnyTarget): Element | null => {
      const voice = `button[aria-label=${cssString(t('roundtable.voiceInput'))}]`;
      const voiceOff = `button[aria-label=${cssString(t('roundtable.voiceInputDisabled'))}]`;
      const text = `button[aria-label=${cssString(t('roundtable.textInput'))}]`;
      switch (target) {
        case 'guide':
          return first(['[data-guia-clase]']);
        case 'practice':
          return first(['[data-guia-practica]']);
        case 'canvas':
          return first(['[data-testid="classroom-canvas-region"]']);
        case 'play':
          return first(['button[aria-label="Play"]', 'button[aria-label="Pause"]']);
        case 'next':
          return first(['button[aria-label="Next scene"]']);
        case 'voice':
          return first([voice, voiceOff, text]);
        case 'text':
          return first([text, voice]);
        case 'cueReplies':
          return first(['[data-testid="cue-user-panel"]', voice, text]);
        case 'join':
          return byText(t('proactiveCard.join'));
        case 'stopDiscussion':
          return first([
            `button[title=${cssString(t('roundtable.stopDiscussion'))}]`,
            `button[title=${cssString(t('chat.endQA'))}]`,
          ]);
        case 'quizStart':
          return byText(t('quiz.startQuiz'));
        case 'quizSubmit':
          return byText(t('quiz.submitAnswers')) ?? byText(t('quiz.startQuiz'));
        default:
          return null;
      }
    },
    [t],
  );
}

/** Sigue la caja de un control en cada frame mientras `target` esté activo. */
function useTrackedRect(target: AnyTarget | null, find: (t: AnyTarget) => Element | null) {
  const [tracked, setTracked] = useState<{ target: AnyTarget; rect: Rect | null } | null>(null);
  useEffect(() => {
    if (!target) return;
    let frame = 0;
    let last = '';
    const tick = () => {
      const el = find(target);
      const box = el?.getBoundingClientRect();
      const rect = box
        ? {
            x: box.left - RING_PAD,
            y: box.top - RING_PAD,
            w: box.width + RING_PAD * 2,
            h: box.height + RING_PAD * 2,
          }
        : null;
      const key = rect ? `${rect.x}|${rect.y}|${rect.w}|${rect.h}` : 'none';
      if (key !== last) {
        last = key;
        setTracked({ target, rect });
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, find]);
  return target && tracked?.target === target ? tracked.rect : null;
}

function Ring({ rect, strong }: { rect: Rect; strong?: boolean }) {
  return (
    <div
      aria-hidden
      className={cn(
        'pointer-events-none fixed z-[9998] rounded-xl border-[3px] transition-all duration-200 motion-reduce:transition-none',
        strong
          ? 'border-amber-400 shadow-[0_0_0_4px_rgba(251,191,36,0.35)] animate-pulse'
          : 'border-purple-500 shadow-[0_0_0_4px_rgba(168,85,247,0.3)] animate-pulse',
      )}
      style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}
    />
  );
}

export interface ClassroomGuideProps {
  phase: PlaybackPhase;
  sceneType: GuideSceneType | null;
  sceneIndex: number;
  sceneCount: number;
  pendingScene: boolean;
  sessionType: string | null;
  /** Envía un mensaje al profesor como si el alumno lo hubiera escrito. */
  onPractice?: (message: string) => void;
}

export function ClassroomGuide(props: ClassroomGuideProps) {
  const find = useTargetFinder();
  const guide = useMemo(
    () => computeGuide(props),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      props.phase,
      props.sceneType,
      props.sceneIndex,
      props.sceneCount,
      props.pendingScene,
      props.sessionType,
    ],
  );

  const [mounted, setMounted] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [tourIndex, setTourIndex] = useState<number | null>(null);
  const [showMeUntil, setShowMeUntil] = useState(0);
  const [sentAt, setSentAt] = useState(0);

  useEffect(() => {
    setMounted(true);
    setHidden(readFlag(GUIDE_HIDDEN_KEY));
    if (!readFlag(TOUR_SEEN_KEY)) setTourIndex(0);
  }, []);

  // «Muéstrame» se apaga solo; un cambio de paso también lo apaga.
  useEffect(() => {
    if (!showMeUntil) return;
    const id = window.setTimeout(() => setShowMeUntil(0), Math.max(0, showMeUntil - Date.now()));
    return () => window.clearTimeout(id);
  }, [showMeUntil]);
  useEffect(() => setShowMeUntil(0), [guide.target, guide.now]);

  // Evita enviar dos peticiones seguidas por un doble clic.
  useEffect(() => {
    if (!sentAt) return;
    const id = window.setTimeout(() => setSentAt(0), 3000);
    return () => window.clearTimeout(id);
  }, [sentAt]);

  const endTour = useCallback(() => {
    writeFlag(TOUR_SEEN_KEY, true);
    setTourIndex(null);
  }, []);

  const tourStep = tourIndex !== null ? TOUR_STEPS[tourIndex] : null;
  const yourTurn = guide.tone === 'yourTurn';
  const ringTarget: AnyTarget | null = tourStep
    ? tourStep.target
    : !hidden && guide.target && (showMeUntil > 0 || yourTurn)
      ? guide.target
      : null;
  const ringRect = useTrackedRect(ringTarget, find);

  // Teclado del recorrido: ←/→ para moverse, Esc para saltar.
  useEffect(() => {
    if (tourIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') endTour();
      else if (e.key === 'ArrowRight')
        setTourIndex((i) => (i === null || i >= TOUR_STEPS.length - 1 ? i : i + 1));
      else if (e.key === 'ArrowLeft') setTourIndex((i) => (i === null || i <= 0 ? i : i - 1));
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [tourIndex, endTour]);

  if (!mounted) return null;

  const toggleHidden = () => {
    writeFlag(GUIDE_HIDDEN_KEY, !hidden);
    setHidden(!hidden);
  };

  const bar = hidden ? (
    <div data-guia-clase className="shrink-0 flex justify-end px-3 py-1">
      <button
        type="button"
        onClick={toggleHidden}
        className="flex items-center gap-1 rounded-full px-2.5 py-1 text-xs text-gray-500 hover:bg-gray-200/60 dark:text-gray-400 dark:hover:bg-white/10"
      >
        <Eye className="h-3.5 w-3.5" /> Mostrar guía
      </button>
    </div>
  ) : (
    <div
      data-guia-clase
      role="status"
      aria-live="polite"
      className={cn(
        'shrink-0 mx-3 mt-2 mb-1 flex flex-col gap-2 rounded-xl border px-3 py-2 text-sm transition-colors',
        yourTurn
          ? 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-500/60 dark:bg-amber-900/30 dark:text-amber-50'
          : guide.tone === 'done'
            ? 'border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-700/60 dark:bg-emerald-900/20 dark:text-emerald-50'
            : 'border-purple-100 bg-white/80 text-gray-800 dark:border-gray-700 dark:bg-gray-800/80 dark:text-gray-100',
      )}
    >
      <div className="flex items-center gap-3">
        {guide.progress ? (
          <span className="shrink-0 rounded-full bg-purple-600 px-2.5 py-0.5 text-xs font-semibold text-white">
            {guide.progress}
          </span>
        ) : null}
        {yourTurn ? <Hand className="h-4 w-4 shrink-0 text-amber-600" aria-hidden /> : null}
        <div className="min-w-0 flex-1 leading-snug">
          <span className="font-semibold">{guide.now}</span>
          {guide.next ? (
            <span className="ml-1.5 text-gray-600 dark:text-gray-300">
              <span className="font-medium">Ahora:</span> {guide.next}
            </span>
          ) : null}
        </div>
        {guide.target ? (
          <button
            type="button"
            onClick={() => setShowMeUntil(Date.now() + SHOW_ME_MS)}
            className="shrink-0 rounded-full bg-purple-600 px-3 py-1 text-xs font-medium text-white hover:bg-purple-700"
          >
            Muéstrame
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => setTourIndex(0)}
          title="Repetir el recorrido"
          aria-label="Repetir el recorrido"
          className="shrink-0 rounded-full p-1 text-gray-500 hover:bg-gray-200/60 dark:text-gray-400 dark:hover:bg-white/10"
        >
          <HelpCircle className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={toggleHidden}
          title="Ocultar guía"
          aria-label="Ocultar guía"
          className="shrink-0 rounded-full p-1 text-gray-500 hover:bg-gray-200/60 dark:text-gray-400 dark:hover:bg-white/10"
        >
          <EyeOff className="h-4 w-4" />
        </button>
      </div>
      {guide.practice && props.onPractice ? (
        <div data-guia-practica className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 flex items-center gap-1 text-xs font-medium text-gray-500 dark:text-gray-400">
            <MessageCircle className="h-3.5 w-3.5" aria-hidden /> Practicar:
          </span>
          {PRACTICE_ACTIONS.map((action) => (
            <button
              key={action.id}
              type="button"
              disabled={sentAt > 0}
              onClick={() => {
                setSentAt(Date.now());
                props.onPractice?.(action.message);
              }}
              className="rounded-full border border-purple-200 bg-purple-50 px-2.5 py-0.5 text-xs font-medium text-purple-700 hover:bg-purple-100 disabled:opacity-50 dark:border-purple-700/60 dark:bg-purple-900/30 dark:text-purple-200 dark:hover:bg-purple-900/50"
            >
              {action.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );

  return (
    <>
      {bar}
      {createPortal(
        <>
          {ringRect ? <Ring rect={ringRect} strong={!tourStep && yourTurn} /> : null}
          {tourStep && tourIndex !== null ? (
            <TourCard
              index={tourIndex}
              rect={ringRect}
              onBack={() => setTourIndex(Math.max(0, tourIndex - 1))}
              onNext={() =>
                tourIndex >= TOUR_STEPS.length - 1 ? endTour() : setTourIndex(tourIndex + 1)
              }
              onSkip={endTour}
            />
          ) : null}
        </>,
        document.body,
      )}
    </>
  );
}

const CARD_W = 320;
const CARD_H = 190;

function TourCard({
  index,
  rect,
  onBack,
  onNext,
  onSkip,
}: {
  index: number;
  rect: Rect | null;
  onBack: () => void;
  onNext: () => void;
  onSkip: () => void;
}) {
  const step = TOUR_STEPS[index];
  const last = index === TOUR_STEPS.length - 1;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let left = (vw - CARD_W) / 2;
  let top = (vh - CARD_H) / 2;
  if (rect) {
    left = Math.min(Math.max(12, rect.x + rect.w / 2 - CARD_W / 2), vw - CARD_W - 12);
    const below = rect.y + rect.h + 12;
    const above = rect.y - CARD_H - 12;
    // Un objetivo enorme (la lección) deja la tarjeta en su centro.
    top =
      rect.h > vh * 0.5
        ? rect.y + rect.h / 2 - CARD_H / 2
        : below + CARD_H <= vh
          ? below
          : Math.max(12, above);
  }

  return (
    <>
      <div className="fixed inset-0 z-[9997] bg-black/30" aria-hidden onClick={onSkip} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={step.title}
        className="fixed z-[9999] rounded-2xl border border-purple-200 bg-white p-4 text-gray-800 shadow-2xl dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
        style={{ left, top, width: CARD_W }}
      >
        <div className="mb-1 flex items-center justify-between">
          <span className="text-xs font-medium text-purple-600 dark:text-purple-400">
            Paso {index + 1} de {TOUR_STEPS.length}
          </span>
          <button
            type="button"
            onClick={onSkip}
            aria-label="Saltar el recorrido"
            className="rounded-full p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="text-base font-semibold">{step.title}</p>
        <p className="mt-1 text-sm leading-snug text-gray-600 dark:text-gray-300">{step.body}</p>
        <div className="mt-3 flex items-center justify-between">
          <button
            type="button"
            onClick={onSkip}
            className="text-xs text-gray-500 hover:underline dark:text-gray-400"
          >
            Saltar
          </button>
          <div className="flex gap-2">
            {index > 0 ? (
              <button
                type="button"
                onClick={onBack}
                className="rounded-full px-3 py-1 text-xs font-medium text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/10"
              >
                Atrás
              </button>
            ) : null}
            <button
              type="button"
              autoFocus
              onClick={onNext}
              className="rounded-full bg-purple-600 px-3 py-1 text-xs font-medium text-white hover:bg-purple-700"
            >
              {last ? 'Empezar' : 'Siguiente'}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
