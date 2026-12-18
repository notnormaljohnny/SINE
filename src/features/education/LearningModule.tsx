import { useEffect, useRef, useState } from 'react';
import { lessons } from './lessonCatalog';
import {
  lessonStatus,
  progressCount,
  isLessonInProgress,
  type useLearningProgress,
  type LessonId,
  type LessonProgress,
} from './learningProgress';
import InteractiveLesson from './course/InteractiveLesson';
import { courseGroups } from './course/firstLesson';
import { curriculum } from './course/curriculum';

export default function LearningModule({
  active,
  learning,
  activeId,
  onOpen,
  onList,
}: {
  active: boolean;
  learning: ReturnType<typeof useLearningProgress>;
  activeId: LessonId | undefined;
  onOpen: (id: LessonId) => void;
  onList: () => void;
}) {
  const { progress, available, save, resetProgress } = learning;
  const [reset, setReset] = useState<'closed' | 'confirm' | 'failed'>('closed');
  const heading = useRef<HTMLHeadingElement>(null);
  const lesson = lessons.find(({ id }) => id === activeId);
  const entry = lesson ? (progress.lessons[lesson.id] ?? {}) : {};
  const count = progressCount(progress);
  const last = lessons.find(({ id }) => id === progress.lastLesson);
  const resume =
    last && isLessonInProgress(progress.lessons[last.id])
      ? last
      : lessons.find(({ id }) => isLessonInProgress(progress.lessons[id]));

  useEffect(() => {
    if (active && !lesson) heading.current?.focus();
  }, [active, lesson]);

  function open(id: LessonId) {
    setReset('closed');
    onOpen(id);
  }

  function storeLesson(id: LessonId, next: LessonProgress) {
    save({
      ...progress,
      lastLesson: id,
      lessons: { ...progress.lessons, [id]: next },
    });
  }

  const next = lesson && lessons[lessons.indexOf(lesson) + 1];

  return (
    <section
      className={'education-module education-module--course'}
      aria-labelledby="education-title"
    >
      <h1
        className={lesson ? 'course-sr-only' : undefined}
        id="education-title"
        tabIndex={-1}
        ref={!lesson ? heading : undefined}
      >
        Výuka
      </h1>
      {!available && (
        <p role="status">
          Ukládání pokroku je nedostupné. Pokrok je k dispozici během této
          relace.
        </p>
      )}
      {!lesson ? (
        <>
          <p>
            Osm lekcí tě provede od kmitání struny k rozboru a úpravě zvuku.
            Lekce můžeš otevřít v libovolném pořadí.
          </p>
          <label>
            Hotovo {count} z {lessons.length} lekcí ·{' '}
            {(100 * count) / lessons.length} %
            <progress value={count} max={lessons.length} />
          </label>
          {resume && (
            <p>
              <button type="button" onClick={() => open(resume.id)}>
                Pokračovat v lekci · {resume.title}
              </button>
            </p>
          )}
          <div className="course-path">
            {courseGroups.map(({ title, ids }) => (
              <section key={title}>
                <h2>{title}</h2>
                <ol
                  className="education-lessons"
                  start={lessons.findIndex(({ id }) => id === ids[0]) + 1}
                >
                  {ids.map((id) => {
                    const { title, goal } = lessons.find(
                      (item) => item.id === id,
                    )!;
                    const entry = progress.lessons[id];
                    const current = resume?.id === id;
                    return (
                      <li key={id} data-resume={current}>
                        <button type="button" onClick={() => open(id)}>
                          {title}
                        </button>
                        <p>{goal}</p>
                        <p>
                          {lessonStatus(entry)}
                          {current && entry?.lastScore !== undefined
                            ? ' · Rozpracované opakování'
                            : ''}
                        </p>
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))}
          </div>
          {reset !== 'closed' ? (
            <div className="education-reset">
              <p>
                Smažou se stavy lekcí, rozpracované kvízy, výsledky a celkový
                pokrok. Nahrávky zůstanou dostupné.
              </p>
              {reset === 'failed' && (
                <p role="alert">
                  Uložený výukový pokrok se nepodařilo vymazat. Pokrok zůstal
                  zachován. Reset můžeš zkusit znovu.
                </p>
              )}
              <div className="recorder-controls">
                <button
                  type="button"
                  onClick={() => {
                    if (!resetProgress()) {
                      setReset('failed');
                      return;
                    }
                    setReset('closed');
                    heading.current?.focus();
                  }}
                >
                  Potvrdit smazání pokroku
                </button>
                <button
                  type="button"
                  autoFocus
                  onClick={() => {
                    setReset('closed');
                    heading.current?.focus();
                  }}
                >
                  Zrušit reset
                </button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setReset('confirm')}>
              Resetovat výukový pokrok
            </button>
          )}
        </>
      ) : (
        <InteractiveLesson
          key={lesson.id}
          lesson={lesson}
          steps={curriculum[lesson.id]}
          entry={entry}
          active={active}
          onChange={(value) => storeLesson(lesson.id, value)}
          onList={onList}
          onNext={next ? () => open(next.id) : undefined}
        />
      )}
    </section>
  );
}
