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

export function useExamData() {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [sprintLogs, setSprintLogs] = useState<SprintLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    try {
      const [loadedSubjects, loadedLogs] = await Promise.all([
        examService.getSubjects(),
        examService.getSprintLogs(),
      ]);
      setSubjects(loadedSubjects);
      setSprintLogs(loadedLogs);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const createSubject = useCallback(async (input: CreateSubjectInput) => {
    const created = await examService.createSubject(input);
    setSubjects((prev) => [...prev, created]);
    return created;
  }, []);

  const updateSubject = useCallback(async (subjectId: string, input: UpdateSubjectInput) => {
    const updated = await examService.updateSubject(subjectId, input);
    setSubjects((prev) => prev.map((s) => (s.id === subjectId ? updated : s)));
    return updated;
  }, []);

  const deleteSubject = useCallback(async (subjectId: string) => {
    await examService.deleteSubject(subjectId);
    setSubjects((prev) => prev.filter((s) => s.id !== subjectId));
  }, []);

  const setSubjectArchived = useCallback(
    async (subjectId: string, archived: boolean) => {
      const updated = await examService.setSubjectArchived(subjectId, archived);
      setSubjects((prev) => prev.map((s) => (s.id === subjectId ? updated : s)));
      return updated;
    },
    []
  );

  const addTopic = useCallback(async (subjectId: string, title: string) => {
    const createdTopic = await examService.addTopic(subjectId, title);
    setSubjects((prev) =>
      prev.map((s) =>
        s.id === subjectId ? { ...s, topics: [...s.topics, createdTopic] } : s
      )
    );
    return createdTopic;
  }, []);

  const updateTopicStatus = useCallback(
    async (subjectId: string, topicId: string, status: TopicStatus) => {
      const updated = await examService.updateTopicStatus(subjectId, topicId, status);
      setSubjects((prev) => prev.map((s) => (s.id === subjectId ? updated : s)));
      return updated;
    },
    []
  );

  const updateTopicSprintsCount = useCallback(
    async (subjectId: string, topicId: string, sprintsCount: number) => {
      const updated = await examService.updateTopicSprintsCount(
        subjectId,
        topicId,
        sprintsCount
      );
      setSubjects((prev) => prev.map((s) => (s.id === subjectId ? updated : s)));
      return updated;
    },
    []
  );

  const deleteTopic = useCallback(async (subjectId: string, topicId: string) => {
    const updated = await examService.deleteTopic(subjectId, topicId);
    setSubjects((prev) => prev.map((s) => (s.id === subjectId ? updated : s)));
    return updated;
  }, []);

  const recordSprint = useCallback(async (input: RecordSprintInput) => {
    const { log, subject } = await examService.recordSprintLog(input);
    if (log) {
      setSprintLogs((prev) => [log, ...prev]);
    }
    if (subject) {
      setSubjects((prev) => prev.map((s) => (s.id === subject.id ? subject : s)));
    }
    return log;
  }, []);

  return {
    subjects,
    sprintLogs,
    isLoading,
    refresh,
    createSubject,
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
