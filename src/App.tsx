import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import Decomposition from './features/analyzer/Decomposition';
import { usePreviewPlayback } from './features/analyzer/usePreviewPlayback';
import LearningModule from './features/education/LearningModule';
import {
  lessons,
  type Experiment,
  type WavePresetId,
} from './features/education/lessonCatalog';
import SoundPhysics from './features/education/physics/SoundPhysics';
import Recorder from './features/recorder/Recorder';
import { useRecorder } from './features/recorder/useRecorder';
import Synthesis from './features/synthesizer/Synthesis';
import { recordingStorage, type RecordingStorage } from './storage/recordings';

import {
  progressCount,
  isLessonInProgress,
  useLearningProgress,
  type LessonId,
} from './features/education/learningProgress';
import { firstLessonId } from './features/education/course/firstLesson';
import { startSteps } from './features/education/course/stepProgress';
import Navigation, { type Section } from './shell/Navigation';
import Overview, { tools, type Tool } from './shell/Overview';
import Settings from './shell/Settings';
import { ThemeContext, useAppearance } from './shell/theme';

export default function App({
  storage = recordingStorage,
}: {
  storage?: RecordingStorage;
}) {
  const recorder = useRecorder(storage);
  const preview = usePreviewPlayback();
  const appearance = useAppearance();
  const learning = useLearningProgress();
  const [section, setSection] = useState<Section>('overview');
  const [selected, setSelected] = useState<Tool>('physics');
  const [openedLearning, setOpenedLearning] = useState(false);
  const [lessonId, setLessonId] = useState<LessonId>();
  const [quiz, setQuiz] = useState(false);
  const [experimentReturn, setExperimentReturn] = useState<string>();
  const [focusId, setFocusId] = useState<string>();
  const [presetRequest, setPresetRequest] = useState<{
    id: WavePresetId;
    revision: number;
  }>();
  const [openedSynthesis, setOpenedSynthesis] = useState(false);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const pcm = 'pcm' in recorder.state ? recorder.state.pcm : undefined;

  const recordingInProgress = [
    'requesting-permission',
    'initializing',
    'recording',
    'processing',
  ].includes(recorder.state.status);
  const inLearning = section === 'learning';
  const inLab = section === 'lab';
  const { progress } = learning;
  const completed = progressCount(progress);
  const last = lessons.find(({ id }) => id === progress.lastLesson);
  const ongoing =
    last && isLessonInProgress(progress.lessons[last.id])
      ? last
      : lessons.find(({ id }) => isLessonInProgress(progress.lessons[id]));
  const unfinished = lessons.find(
    ({ id }) => progress.lessons[id]?.lastScore === undefined,
  );
  const next = ongoing ?? unfinished;

  useEffect(() => {
    if (!focusId) return;
    document.getElementById(focusId)?.focus();
    setFocusId(undefined);
  }, [focusId]);

  function openExperiment({ target }: Experiment, returnId: string) {
    setExperimentReturn(returnId);
    if (target.tool === 'synthesis') {
      setPresetRequest((previous) => ({
        id: target.preset,
        revision: (previous?.revision ?? 0) + 1,
      }));
    }
    const destination = target.tool === 'equalizer' ? 'recorder' : target.tool;
    select(destination);
    setFocusId(
      target.tool === 'equalizer' && pcm ? 'spectrum-title' : destination,
    );
  }

  function returnToLesson() {
    showSection('learning');
    setFocusId(experimentReturn);
    setExperimentReturn(undefined);
  }

  function stopTool() {
    preview.stop();
    recorder.pause();
    if (recordingInProgress) recorder.reset();
  }

  function showSection(next: Section) {
    if (next === section) return;
    if (inLab) stopTool();
    if (next === 'learning') {
      setOpenedLearning(true);
      setExperimentReturn(undefined);
    }
    if (next === 'overview' || next === 'settings') setFocusId(`${next}-title`);
    if (next === 'lab') setFocusId('lab-title');
    setSection(next);
  }

  function select(tool: Tool) {
    if (inLab && tool === selected) return;
    if (inLab) stopTool();
    if (tool === 'synthesis') setOpenedSynthesis(true);
    setSelected(tool);
    setSection('lab');
  }

  function openLesson(id: LessonId) {
    const entry = progress.lessons[id] ?? {};
    const attempt = Boolean(entry.attempt);
    setLessonId(id);
    setQuiz(attempt);
    learning.save({
      ...progress,
      lastLesson: id,
      lessons: {
        ...progress.lessons,
        [id]:
          id === firstLessonId && !entry.steps
            ? { ...entry, steps: startSteps(attempt) }
            : entry,
      },
    });
  }

  function showLessonList() {
    setLessonId(undefined);
    setQuiz(false);
  }

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const next = {
      ArrowLeft: (index + tools.length - 1) % tools.length,
      ArrowRight: (index + 1) % tools.length,
      Home: 0,
      End: tools.length - 1,
    };
    if (!Object.hasOwn(next, event.key)) return;
    event.preventDefault();
    const target = next[event.key as keyof typeof next];
    select(tools[target][0]);
    buttons.current[target]?.focus();
  }

  return (
    <ThemeContext.Provider value={appearance.theme}>
      <div className="shell">
        <Navigation selected={section} onSelect={showSection} />
        <main className="workspace">
          <div className="workspace-inner">
            {section === 'overview' && (
              <Overview
                completed={completed}
                total={lessons.length}
                last={last?.title}
                next={next?.id}
                resuming={Boolean(ongoing)}
                onLearn={(id) => {
                  showSection('learning');
                  if (id) openLesson(id);
                  else showLessonList();
                }}
                onTool={(tool) => {
                  select(tool);
                  setFocusId(tool);
                }}
              />
            )}
            {section === 'settings' && <Settings {...appearance} />}
            {openedLearning && (
              <div hidden={!inLearning}>
                <LearningModule
                  active={inLearning}
                  learning={learning}
                  activeId={lessonId}
                  quiz={quiz}
                  setQuiz={setQuiz}
                  onOpen={openLesson}
                  onList={showLessonList}
                  onExperiment={openExperiment}
                />
              </div>
            )}
            <section hidden={!inLab} aria-labelledby="lab-title">
              <h1 id="lab-title" tabIndex={-1}>
                Laboratoř
              </h1>
              {experimentReturn && inLab && (
                <div className="education-return">
                  <button
                    type="button"
                    disabled={recordingInProgress}
                    onClick={returnToLesson}
                  >
                    Zpět k lekci
                  </button>
                  {recordingInProgress && (
                    <span> Nejdřív ukonči nebo zruš nahrávání.</span>
                  )}
                </div>
              )}
              <div
                className="intro-nav lab-tabs"
                role="tablist"
                aria-label="Laboratorní nástroje"
              >
                {tools.map(([id, title], index) => (
                  <button
                    key={id}
                    ref={(node) => {
                      buttons.current[index] = node;
                    }}
                    type="button"
                    role="tab"
                    id={`tab-${id}`}
                    aria-selected={selected === id}
                    aria-controls={id}
                    tabIndex={selected === id ? 0 : -1}
                    onClick={() => select(id)}
                    onKeyDown={(event) => navigate(event, index)}
                  >
                    {title}
                  </button>
                ))}
              </div>
              <div
                id="physics"
                role="tabpanel"
                aria-labelledby="tab-physics"
                hidden={selected !== 'physics'}
                tabIndex={-1}
              >
                <SoundPhysics active={inLab && selected === 'physics'} />
              </div>
              <div
                id="recorder"
                role="tabpanel"
                aria-labelledby="tab-recorder"
                hidden={selected !== 'recorder'}
                tabIndex={-1}
              >
                <Recorder recorder={recorder} />
              </div>
              <div
                id="fourier"
                role="tabpanel"
                aria-labelledby="tab-fourier"
                hidden={selected !== 'fourier'}
                tabIndex={-1}
              >
                <div className="recorder">
                  {pcm ? (
                    <Decomposition pcm={pcm} preview={preview} />
                  ) : (
                    <>
                      <h2>Fourierův rozklad</h2>
                      <p>
                        {recorder.storageState === 'loading'
                          ? 'Načítám uloženou nahrávku…'
                          : 'Nejprve nahraj zvuk, který chceš rozložit na jeho frekvence.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          select('recorder');
                          buttons.current[
                            tools.findIndex(([id]) => id === 'recorder')
                          ]?.focus();
                        }}
                      >
                        Přejít na nahrávání
                      </button>
                    </>
                  )}
                </div>
              </div>
              <div
                id="synthesis"
                role="tabpanel"
                aria-labelledby="tab-synthesis"
                hidden={selected !== 'synthesis'}
                tabIndex={-1}
              >
                {openedSynthesis && (
                  <Synthesis
                    key={presetRequest?.revision ?? 0}
                    initialPreset={presetRequest?.id}
                    preview={preview}
                  />
                )}
              </div>
            </section>
          </div>
        </main>
      </div>
    </ThemeContext.Provider>
  );
}
