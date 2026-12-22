import { useCallback, useEffect, useState } from 'react';
import { examService } from '../services/examService';
import type {
  CreateSubjectInput,
  RecordSprintInput,
  SprintLog,
  Subject,
  TopicStatus,
  UpdateSubjectInput,
} from '../types/exam';

interface UseExamDataOptions {
  userId: string | null;
  enabled: boolean;
}

export function useExamData({ userId, enabled }: UseExamDataOptions) {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [sprintLogs, setSprintLogs] = useState<SprintLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!enabled) {
      setSubjects([]);
      setSprintLogs([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const [loadedSubjects, loadedLogs] = await Promise.all([
        examService.getSubjects(userId),
        examService.getSprintLogs(userId),
      ]);
      setSubjects(loadedSubjects);
      setSprintLogs(loadedLogs);
    } catch (err) {
      console.error('[useExamData] Error cargando datos:', err);
    } finally {
      setIsLoading(false);
    }
  }, [enabled, userId]);

  useEffect(() => {
    let cancelled = false;

    if (!enabled) {
      setSubjects([]);
      setSprintLogs([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    Promise.all([
      examService.getSubjects(userId),
      examService.getSprintLogs(userId),
    ])
      .then(([loadedSubjects, loadedLogs]) => {
        if (cancelled) return;
        setSubjects(loadedSubjects);
        setSprintLogs(loadedLogs);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('[useExamData] Error cargando datos:', err);
        setSubjects([]);
        setSprintLogs([]);
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, userId]);

  const createSubject = useCallback(
    async (input: CreateSubjectInput) => {
      const created = await examService.createSubject(input, userId);
      setSubjects((prev) => [...prev, created]);
      return created;
    },
    [userId]
  );

  const loadSampleSubjects = useCallback(async () => {
    if (!userId) return [];
    const created = await examService.seedSampleSubjectsForUser(userId);
    setSubjects((prev) => [...prev, ...created]);
    return created;
  }, [userId]);

  const updateSubject = useCallback(
    async (subjectId: string, input: UpdateSubjectInput) => {
      const updated = await examService.updateSubject(subjectId, input, userId);
      setSubjects((prev) => prev.map((s) => (s.id === subjectId ? updated : s)));
      return updated;
    },
    [userId]
  );

  const deleteSubject = useCallback(
    async (subjectId: string) => {
      await examService.deleteSubject(subjectId, userId);
      setSubjects((prev) => prev.filter((s) => s.id !== subjectId));
      setSprintLogs((prev) => prev.filter((log) => log.subjectId !== subjectId));
    },
    [userId]
  );

  const setSubjectArchived = useCallback(
    async (subjectId: string, archived: boolean) => {
      const updated = await examService.setSubjectArchived(
        subjectId,
        archived,
        userId
      );
      setSubjects((prev) => prev.map((s) => (s.id === subjectId ? updated : s)));
      return updated;
    },
    [userId]
  );

  const addTopic = useCallback(
    async (subjectId: string, title: string) => {
      const createdTopic = await examService.addTopic(subjectId, title, userId);
      setSubjects((prev) =>
        prev.map((s) =>
          s.id === subjectId ? { ...s, topics: [...s.topics, createdTopic] } : s
        )
      );
      return createdTopic;
    },
    [userId]
  );

  const updateTopicStatus = useCallback(
    async (subjectId: string, topicId: string, status: TopicStatus) => {
      const updated = await examService.updateTopicStatus(
        subjectId,
        topicId,
        status,
        userId
      );
      setSubjects((prev) => prev.map((s) => (s.id === subjectId ? updated : s)));
      return updated;
    },
    [userId]
  );

  const updateTopicSprintsCount = useCallback(
    async (subjectId: string, topicId: string, sprintsCount: number) => {
      const updated = await examService.updateTopicSprintsCount(
        subjectId,
        topicId,
        sprintsCount,
        userId
      );
      setSubjects((prev) => prev.map((s) => (s.id === subjectId ? updated : s)));
      return updated;
    },
    [userId]
  );

  const deleteTopic = useCallback(
    async (subjectId: string, topicId: string) => {
      const updated = await examService.deleteTopic(subjectId, topicId, userId);
      setSubjects((prev) => prev.map((s) => (s.id === subjectId ? updated : s)));
      return updated;
    },
    [userId]
  );

  const recordSprint = useCallback(
    async (input: RecordSprintInput) => {
      const { log, subject } = await examService.recordSprintLog(input, userId);
      if (log) {
        setSprintLogs((prev) => [log, ...prev]);
      }
      if (subject) {
        setSubjects((prev) =>
          prev.map((s) => (s.id === subject.id ? subject : s))
        );
      }
      return log;
    },
    [userId]
  );

  return {
    subjects,
    sprintLogs,
    isLoading,
    refresh,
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
  };
}
