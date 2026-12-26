import { useCallback, useEffect, useRef, useState } from 'react';
import { AuthScreen } from './components/AuthScreen';
import { CactusMascot } from './components/CactusMascot';
import { Layout } from './components/Layout';
import {
  OnboardingTour,
  readHideTutorialPreference,
  writeHideTutorialPreference,
} from './components/OnboardingTour';
import { SettingsModal } from './components/SettingsModal';
import { SubjectModal } from './components/SubjectModal';
import { WhiteboardView } from './components/WhiteboardView';
import { useAuth } from './context/AuthContext';
import { useCalendarEvents } from './hooks/useCalendarEvents';
import { useExamData } from './hooks/useExamData';
import { useGlassLevel } from './hooks/useGlassLevel';
import { useNotebooks } from './hooks/useNotebooks';
import { useOnlineSync } from './hooks/useOnlineSync';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useSchedule } from './hooks/useSchedule';
import { useTheme } from './hooks/useTheme';
import { CalendarPage } from './pages/CalendarPage';
import { DashboardPage } from './pages/DashboardPage';
import { NotesPage } from './pages/NotesPage';
import { SchedulePage } from './pages/SchedulePage';
import { SprintSessionPage } from './pages/SprintSessionPage';
import { StatsPage } from './pages/StatsPage';
import { SubjectDetailPage } from './pages/SubjectDetailPage';
import type { NavTab, Subject } from './types/exam';
import {
  readPomodoroSoundEnabled,
  writePomodoroSoundEnabled,
} from './utils/pomodoroSound';
import { preloadGoogleDriveClient } from './utils/googleDriveSync';

type ActiveRoute =
  | { view: 'dashboard' }
  | { view: 'calendar'; focusDate?: string }
  | { view: 'schedule' }
  | { view: 'stats' }
  | { view: 'notes' }
  | { view: 'whiteboard'; notebookId: string }
  | { view: 'subject-detail'; subjectId: string }
  | { view: 'sprint'; subjectId: string; topicId: string };

type SubjectModalState =
  | { open: false }
  | { open: true; mode: 'create'; initialDate?: string }
  | { open: true; mode: 'edit'; subject: Subject };

const PATTERN_STORAGE_KEY = 'sprint_examen_bg_pattern';

function readInitialPatternEnabled(): boolean {
  try {
    return localStorage.getItem(PATTERN_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function App() {
  const { theme, toggleTheme } = useTheme();
  const { glassLevel, setGlassLevel } = useGlassLevel();
  const { user, loading: authLoading, isGuest, isPasswordRecovery } = useAuth();

  const isAuthenticated = Boolean(user);
  const isWorkspaceEnabled =
    !authLoading && !isPasswordRecovery && (isAuthenticated || isGuest);
  const activeUserId = user?.id ?? null;

  const {
    subjects,
    sprintLogs,
    isLoading,
    refresh: refreshExamData,
    createSubject,
    loadSampleSubjects,
    updateSubject,
    deleteSubject,
    setSubjectArchived,
    addTopic,
    updateTopicStatus,
    updateTopicSprintsCount,
    deleteTopic,
    recordSprint,
  } = useExamData({ userId: activeUserId, enabled: isWorkspaceEnabled });

  const {
    events: calendarEvents,
    refresh: refreshCalendarEvents,
    createEvent,
    updateEvent,
    deleteEvent,
  } = useCalendarEvents({ userId: activeUserId, enabled: isWorkspaceEnabled });

  const {
    notebooks,
    isLoading: isNotesLoading,
    refresh: refreshNotebooks,
    createNotebook,
    renameNotebook,
    changeNotebookColor,
    saveBoard,
    attachDriveFileId,
    deleteNotebook,
  } = useNotebooks({ userId: activeUserId, enabled: isWorkspaceEnabled });

  const {
    blocks: scheduleBlocks,
    isLoading: isScheduleLoading,
    refresh: refreshSchedule,
    createBlock: createScheduleBlock,
    updateBlock: updateScheduleBlock,
    deleteBlock: deleteScheduleBlock,
  } = useSchedule({ userId: activeUserId, enabled: isWorkspaceEnabled });

  const pwaInstall = usePWAInstall();

  const handleAfterOnlineSync = useCallback(async () => {
    if (!isWorkspaceEnabled) return;
    await Promise.all([
      refreshExamData(),
      refreshCalendarEvents(),
      refreshSchedule(),
      refreshNotebooks(),
    ]);
  }, [
    isWorkspaceEnabled,
    refreshExamData,
    refreshCalendarEvents,
    refreshSchedule,
    refreshNotebooks,
  ]);

  const { syncStatus } = useOnlineSync({
    userId: activeUserId,
    onSynced: handleAfterOnlineSync,
  });

  const [route, setRoute] = useState<ActiveRoute>({ view: 'dashboard' });
  const [modalState, setModalState] = useState<SubjectModalState>({ open: false });
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isTourOpen, setIsTourOpen] = useState(false);

  useEffect(() => {
    void preloadGoogleDriveClient();
  }, []);
  const [showPattern, setShowPattern] = useState<boolean>(readInitialPatternEnabled);
  const [pomodoroSoundEnabled, setPomodoroSoundEnabled] = useState<boolean>(
    readPomodoroSoundEnabled
  );
  const [showTutorialOnStart, setShowTutorialOnStart] = useState<boolean>(
    () => !readHideTutorialPreference()
  );
  const hasAutoLaunchedTourRef = useRef(false);

  useEffect(() => {
    try {
      localStorage.setItem(PATTERN_STORAGE_KEY, String(showPattern));
    } catch {
      // Ignore storage errors
    }
  }, [showPattern]);

  useEffect(() => {
    writePomodoroSoundEnabled(pomodoroSoundEnabled);
  }, [pomodoroSoundEnabled]);

  // Reset open route & modal cleanly when switching user / guest / signing out
  useEffect(() => {
    setRoute({ view: 'dashboard' });
    setModalState({ open: false });
    setIsSettingsOpen(false);
  }, [activeUserId, isGuest]);

  // Auto-launch onboarding tour upon entering the workspace unless user opted out
  useEffect(() => {
    if (!isWorkspaceEnabled) {
      hasAutoLaunchedTourRef.current = false;
      setIsTourOpen(false);
      return;
    }

    if (!hasAutoLaunchedTourRef.current) {
      hasAutoLaunchedTourRef.current = true;
      const shouldHide = readHideTutorialPreference();
      setShowTutorialOnStart(!shouldHide);
      if (!shouldHide) {
        setIsTourOpen(true);
      }
    }
  }, [isWorkspaceEnabled]);

  const handleSelectTab = useCallback((tab: NavTab) => {
    setRoute({ view: tab });
  }, []);

  const handleSelectSubject = useCallback((subjectId: string) => {
    setRoute({ view: 'subject-detail', subjectId });
  }, []);

  const handleStartSprint = useCallback((subjectId: string, topicId: string) => {
    setRoute({ view: 'sprint', subjectId, topicId });
  }, []);

  const handleOpenCalendarDate = useCallback((isoDate?: string) => {
    setRoute({ view: 'calendar', focusDate: isoDate });
  }, []);

  if (authLoading) {
    return (
      <div className="auth-shell">
        <div className="bg-nature-pattern" aria-hidden="true" />
        <main className="auth-card">
          <div className="auth-brand-mascot" aria-hidden="true">
            <CactusMascot size={80} />
          </div>
          <h1 className="auth-title">Brotea</h1>
          <p className="auth-subtitle">Preparando tu espacio de estudio...</p>
        </main>
      </div>
    );
  }

  if (isPasswordRecovery || (!user && !isGuest)) {
    return <AuthScreen theme={theme} onToggleTheme={toggleTheme} />;
  }

  const activeTab: NavTab =
    route.view === 'calendar'
      ? 'calendar'
      : route.view === 'schedule'
      ? 'schedule'
      : route.view === 'stats'
      ? 'stats'
      : route.view === 'notes' || route.view === 'whiteboard'
      ? 'notes'
      : 'dashboard';

  const selectedSubject =
    route.view === 'subject-detail' || route.view === 'sprint'
      ? subjects.find((s) => s.id === route.subjectId) ?? null
      : null;

  const selectedNotebook =
    route.view === 'whiteboard'
      ? notebooks.find((nb) => nb.id === route.notebookId) ?? null
      : null;

  const isWhiteboardOpen = route.view === 'whiteboard' && selectedNotebook !== null;

  return (
    <Layout
      activeTab={activeTab}
      onSelectTab={handleSelectTab}
      theme={theme}
      onToggleTheme={toggleTheme}
      showPattern={showPattern}
      onOpenSettings={() => setIsSettingsOpen(true)}
      pwaInstall={pwaInstall}
      syncStatus={syncStatus}
      fullBleed={isWhiteboardOpen}
      hideMobileBottomNav={isWhiteboardOpen}
    >
      {isLoading ? (
        <div className="surface-card empty-state">
          <p className="page-subtitle">Preparando tu espacio de estudio...</p>
        </div>
      ) : route.view === 'whiteboard' && selectedNotebook ? (
        <WhiteboardView
          key={selectedNotebook.id}
          notebook={selectedNotebook}
          userId={activeUserId}
          isCloudSync={isAuthenticated}
          onBack={() => setRoute({ view: 'notes' })}
          onSaveBoard={saveBoard}
        />
      ) : route.view === 'notes' ||
        (route.view === 'whiteboard' && !selectedNotebook) ? (
        <NotesPage
          notebooks={notebooks}
          isLoading={isNotesLoading}
          userId={activeUserId}
          onOpenNotebook={(notebookId) =>
            setRoute({ view: 'whiteboard', notebookId })
          }
          onCreateNotebook={createNotebook}
          onRenameNotebook={async (id, title) => {
            await renameNotebook(id, title);
          }}
          onChangeNotebookColor={async (id, color) => {
            await changeNotebookColor(id, color);
          }}
          onDeleteNotebook={async (id) => {
            await deleteNotebook(id);
          }}
        />
      ) : route.view === 'schedule' ? (
        <SchedulePage
          blocks={scheduleBlocks}
          subjects={subjects}
          isLoading={isScheduleLoading}
          onCreateBlock={async (input) => {
            await createScheduleBlock(input);
          }}
          onUpdateBlock={async (blockId, input) => {
            await updateScheduleBlock(blockId, input);
          }}
          onDeleteBlock={async (blockId) => {
            await deleteScheduleBlock(blockId);
          }}
        />
      ) : route.view === 'calendar' ? (
        <CalendarPage
          subjects={subjects}
          events={calendarEvents}
          initialSelectedDate={route.focusDate}
          onSelectSubject={handleSelectSubject}
          onOpenNewSubjectForDate={(isoDate) =>
            setModalState({ open: true, mode: 'create', initialDate: isoDate })
          }
          onCreateEvent={async (input) => {
            await createEvent(input);
          }}
          onUpdateEvent={async (eventId, input) => {
            await updateEvent(eventId, input);
          }}
          onDeleteEvent={async (eventId) => {
            await deleteEvent(eventId);
          }}
        />
      ) : route.view === 'stats' ? (
        <StatsPage
          subjects={subjects}
          sprintLogs={sprintLogs}
          onSelectSubject={handleSelectSubject}
        />
      ) : route.view === 'sprint' && selectedSubject ? (
        <SprintSessionPage
          key={`${selectedSubject.id}-${route.topicId}`}
          subject={selectedSubject}
          sprintLogs={sprintLogs}
          initialTopicId={route.topicId}
          soundEnabled={pomodoroSoundEnabled}
          onToggleSound={() => setPomodoroSoundEnabled((prev) => !prev)}
          onExit={() =>
            setRoute({ view: 'subject-detail', subjectId: selectedSubject.id })
          }
          onRecordSprint={async (input) => {
            await recordSprint(input);
          }}
          onUpdateTopicStatus={async (subjectId, topicId, status) => {
            await updateTopicStatus(subjectId, topicId, status);
          }}
        />
      ) : route.view === 'subject-detail' && selectedSubject ? (
        <SubjectDetailPage
          subject={selectedSubject}
          sprintLogs={sprintLogs}
          onBack={() => setRoute({ view: 'dashboard' })}
          onEditSubject={() =>
            setModalState({ open: true, mode: 'edit', subject: selectedSubject })
          }
          onDeleteSubject={async (subjectId) => {
            await deleteSubject(subjectId);
          }}
          onAddTopic={async (subjectId, title) => {
            await addTopic(subjectId, title);
          }}
          onUpdateTopicStatus={async (subjectId, topicId, status) => {
            await updateTopicStatus(subjectId, topicId, status);
          }}
          onUpdateTopicSprintsCount={async (subjectId, topicId, sprintsCount) => {
            await updateTopicSprintsCount(subjectId, topicId, sprintsCount);
          }}
          onDeleteTopic={async (subjectId, topicId) => {
            await deleteTopic(subjectId, topicId);
          }}
          onStartSprint={handleStartSprint}
        />
      ) : (
        <DashboardPage
          subjects={subjects}
          sprintLogs={sprintLogs}
          calendarEvents={calendarEvents}
          onOpenNewSubject={() => setModalState({ open: true, mode: 'create' })}
          onSelectSubject={handleSelectSubject}
          onStartSprint={handleStartSprint}
          onEditSubject={(subject) =>
            setModalState({ open: true, mode: 'edit', subject })
          }
          onToggleArchiveSubject={async (subjectId, archived) => {
            await setSubjectArchived(subjectId, archived);
          }}
          onDeleteSubject={async (subjectId) => {
            await deleteSubject(subjectId);
          }}
          onOpenCalendarDate={handleOpenCalendarDate}
          onLoadSampleSubjects={
            isAuthenticated
              ? async () => {
                  await loadSampleSubjects();
                }
              : undefined
          }
        />
      )}

      {modalState.open && (
        <SubjectModal
          mode={modalState.mode}
          initialDate={
            modalState.mode === 'create' ? modalState.initialDate : undefined
          }
          initialSubject={modalState.mode === 'edit' ? modalState.subject : undefined}
          onClose={() => setModalState({ open: false })}
          onSubmit={async ({ name, examDate, blockConfig, newTopicTitles }) => {
            if (modalState.mode === 'create') {
              await createSubject({
                name,
                examDate,
                blockConfig,
                topicTitles: newTopicTitles,
              });
            } else {
              const target = modalState.subject;
              await updateSubject(target.id, {
                name,
                examDate,
                blockConfig,
              });
              for (const title of newTopicTitles) {
                await addTopic(target.id, title);
              }
            }
          }}
        />
      )}
      {isSettingsOpen && (
        <SettingsModal
          theme={theme}
          onToggleTheme={toggleTheme}
          glassLevel={glassLevel}
          onChangeGlassLevel={setGlassLevel}
          showPattern={showPattern}
          onTogglePattern={() => setShowPattern((prev) => !prev)}
          pomodoroSoundEnabled={pomodoroSoundEnabled}
          onTogglePomodoroSound={() => setPomodoroSoundEnabled((prev) => !prev)}
          showTutorialOnStart={showTutorialOnStart}
          onToggleShowTutorialOnStart={(nextShow) => {
            setShowTutorialOnStart(nextShow);
            writeHideTutorialPreference(!nextShow);
          }}
          onStartTutorialNow={() => setIsTourOpen(true)}
          pwaInstall={pwaInstall}
          onSyncDriveAsset={attachDriveFileId}
          onClose={() => setIsSettingsOpen(false)}
        />
      )}

      {isTourOpen && (
        <OnboardingTour
          onSelectTab={handleSelectTab}
          glassLevel={glassLevel}
          onChangeGlassLevel={setGlassLevel}
          onClose={() => setIsTourOpen(false)}
          onPreferenceChange={(hide) => setShowTutorialOnStart(!hide)}
        />
      )}
    </Layout>
  );
}

export default App;
