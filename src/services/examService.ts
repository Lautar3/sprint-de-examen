import {
  enqueueOfflineOp,
  isNavigatorOnline,
  isNetworkError,
  readCachedSprintLogs,
  readCachedSubjects,
  writeCachedSprintLogs,
  writeCachedSubjects,
} from '../lib/offlineStorage';
import { supabase } from '../lib/supabase';
import type {
  BlockConfig,
  CreateSubjectInput,
  RecordSprintInput,
  SprintLog,
  Subject,
  Topic,
  TopicStatus,
  UpdateSubjectInput,
} from '../types/exam';
import { createOffsetIsoDate } from '../utils/dateUtils';

const SUBJECTS_KEY = 'sprint_examen_subjects_v1';
const LOGS_KEY = 'sprint_examen_logs_v1';

const SUBJECT_COLUMNS =
  'id, user_id, name, exam_date, block_config, topics, archived, updated_at';
const SPRINT_LOG_COLUMNS =
  'id, user_id, subject_id, topic_id, minutes, completed_at';

interface SubjectRow {
  id: string;
  user_id: string;
  name: string;
  exam_date: string;
  block_config: BlockConfig | null;
  topics: Topic[] | null;
  archived: boolean | null;
  updated_at?: string | null;
}

interface SprintLogRow {
  id: string;
  user_id: string;
  subject_id: string | null;
  topic_id: string;
  minutes: number | string;
  completed_at: string;
}

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function generateLocalId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function mapSubjectRow(row: SubjectRow): Subject {
  const blockConfig =
    row.block_config &&
    typeof row.block_config.focusMinutes === 'number' &&
    typeof row.block_config.breakMinutes === 'number'
      ? row.block_config
      : { focusMinutes: 25, breakMinutes: 5 };

  const rawTopics = Array.isArray(row.topics) ? row.topics : [];

  return {
    id: row.id,
    name: row.name,
    examDate: row.exam_date,
    blockConfig,
    topics: rawTopics,
    archived: Boolean(row.archived),
  };
}

function mapSprintLogRow(row: SprintLogRow): SprintLog {
  const numericMinutes = Number(row.minutes) || 0;
  return {
    id: row.id,
    subjectId: row.subject_id ?? '',
    topicId: row.topic_id,
    minutes: Number(numericMinutes.toFixed(2)),
    seconds: Math.max(0, Math.round(numericMinutes * 60)),
    completedAt: row.completed_at,
    countsAsSprint: true,
  };
}

function buildSeedData(): { subjects: Subject[]; logs: SprintLog[] } {
  const now = Date.now();
  const hourMs = 60 * 60 * 1000;
  const dayMs = 24 * hourMs;

  const subjects: Subject[] = [
    {
      id: 'sub_analisis_2',
      name: 'Análisis Matemático II',
      examDate: createOffsetIsoDate(4),
      blockConfig: { focusMinutes: 50, breakMinutes: 10 },
      archived: false,
      topics: [
        {
          id: 'top_am_1',
          title: 'Funciones de varias variables y límites',
          status: 'done',
          studiedMinutes: 150,
          studiedSeconds: 9000,
          sprintsCount: 3,
        },
        {
          id: 'top_am_2',
          title: 'Derivadas parciales y plano tangente',
          status: 'done',
          studiedMinutes: 100,
          studiedSeconds: 6000,
          sprintsCount: 2,
        },
        {
          id: 'top_am_3',
          title: 'Regla de la cadena y derivadas direccionales',
          status: 'review',
          studiedMinutes: 100,
          studiedSeconds: 6000,
          sprintsCount: 2,
        },
        {
          id: 'top_am_4',
          title: 'Extremos relativos y multiplicadores de Lagrange',
          status: 'todo',
          studiedMinutes: 0,
          studiedSeconds: 0,
          sprintsCount: 0,
        },
        {
          id: 'top_am_5',
          title: 'Integrales dobles y cambio de variables',
          status: 'todo',
          studiedMinutes: 0,
          studiedSeconds: 0,
          sprintsCount: 0,
        },
      ],
    },
    {
      id: 'sub_algoritmos',
      name: 'Algoritmos y Estructuras de Datos',
      examDate: createOffsetIsoDate(10),
      blockConfig: { focusMinutes: 25, breakMinutes: 5 },
      archived: false,
      topics: [
        {
          id: 'top_alg_1',
          title: 'Complejidad temporal y notación Big-O',
          status: 'done',
          studiedMinutes: 75,
          studiedSeconds: 4500,
          sprintsCount: 3,
        },
        {
          id: 'top_alg_2',
          title: 'Árboles binarios de búsqueda y balanceo AVL',
          status: 'review',
          studiedMinutes: 100,
          studiedSeconds: 6000,
          sprintsCount: 4,
        },
        {
          id: 'top_alg_3',
          title: 'Tablas hash y resolución de colisiones',
          status: 'review',
          studiedMinutes: 50,
          studiedSeconds: 3000,
          sprintsCount: 2,
        },
        {
          id: 'top_alg_4',
          title: 'Grafos: BFS, DFS y camino mínimo (Dijkstra)',
          status: 'todo',
          studiedMinutes: 0,
          studiedSeconds: 0,
          sprintsCount: 0,
        },
        {
          id: 'top_alg_5',
          title: 'Programación dinámica y memoización',
          status: 'todo',
          studiedMinutes: 0,
          studiedSeconds: 0,
          sprintsCount: 0,
        },
      ],
    },
    {
      id: 'sub_psicologia',
      name: 'Psicología Cognitiva',
      examDate: createOffsetIsoDate(18),
      blockConfig: { focusMinutes: 25, breakMinutes: 5 },
      archived: false,
      topics: [
        {
          id: 'top_psi_1',
          title: 'Modelos de memoria de trabajo (Baddeley)',
          status: 'done',
          studiedMinutes: 75,
          studiedSeconds: 4500,
          sprintsCount: 3,
        },
        {
          id: 'top_psi_2',
          title: 'Atención selectiva y teoría de la carga cognitiva',
          status: 'done',
          studiedMinutes: 50,
          studiedSeconds: 3000,
          sprintsCount: 2,
        },
        {
          id: 'top_psi_3',
          title: 'Procesamiento del lenguaje y redes semánticas',
          status: 'review',
          studiedMinutes: 50,
          studiedSeconds: 3000,
          sprintsCount: 2,
        },
        {
          id: 'top_psi_4',
          title: 'Heurísticos y sesgos en la toma de decisiones',
          status: 'todo',
          studiedMinutes: 0,
          studiedSeconds: 0,
          sprintsCount: 0,
        },
      ],
    },
  ];

  // Spread realistic study logs across recent weeks so the 60-day heatmap lights up naturally
  const logs: SprintLog[] = [
    {
      id: 'log_seed_1',
      subjectId: 'sub_analisis_2',
      topicId: 'top_am_1',
      minutes: 50,
      seconds: 3000,
      completedAt: new Date(now - 42 * dayMs).toISOString(),
      countsAsSprint: true,
    },
    {
      id: 'log_seed_2',
      subjectId: 'sub_algoritmos',
      topicId: 'top_alg_1',
      minutes: 25,
      seconds: 1500,
      completedAt: new Date(now - 38 * dayMs).toISOString(),
      countsAsSprint: true,
    },
    {
      id: 'log_seed_3',
      subjectId: 'sub_psicologia',
      topicId: 'top_psi_1',
      minutes: 25,
      seconds: 1500,
      completedAt: new Date(now - 34 * dayMs).toISOString(),
      countsAsSprint: true,
    },
    {
      id: 'log_seed_4',
      subjectId: 'sub_psicologia',
      topicId: 'top_psi_1',
      minutes: 25,
      seconds: 1500,
      completedAt: new Date(now - 34 * dayMs + hourMs).toISOString(),
      countsAsSprint: true,
    },
    {
      id: 'log_seed_5',
      subjectId: 'sub_analisis_2',
      topicId: 'top_am_1',
      minutes: 50,
      seconds: 3000,
      completedAt: new Date(now - 24 * dayMs).toISOString(),
      countsAsSprint: true,
    },
    {
      id: 'log_seed_6',
      subjectId: 'sub_analisis_2',
      topicId: 'top_am_1',
      minutes: 50,
      seconds: 3000,
      completedAt: new Date(now - 24 * dayMs + 2 * hourMs).toISOString(),
      countsAsSprint: true,
    },
    {
      id: 'log_seed_7',
      subjectId: 'sub_algoritmos',
      topicId: 'top_alg_1',
      minutes: 25,
      seconds: 1500,
      completedAt: new Date(now - 21 * dayMs).toISOString(),
      countsAsSprint: true,
    },
    {
      id: 'log_seed_8',
      subjectId: 'sub_algoritmos',
      topicId: 'top_alg_2',
      minutes: 25,
      seconds: 1500,
      completedAt: new Date(now - 18 * dayMs).toISOString(),
      countsAsSprint: true,
    },
    {
      id: 'log_seed_9',
      subjectId: 'sub_psicologia',
      topicId: 'top_psi_2',
      minutes: 25,
      seconds: 1500,
      completedAt: new Date(now - 15 * dayMs).toISOString(),
      countsAsSprint: true,
    },
    {
      id: 'log_seed_10',
      subjectId: 'sub_analisis_2',
      topicId: 'top_am_2',
      minutes: 50,
      seconds: 3000,
      completedAt: new Date(now - 11 * dayMs - 3 * hourMs).toISOString(),
      countsAsSprint: true,
    },
    {
      id: 'log_seed_11',
      subjectId: 'sub_analisis_2',
      topicId: 'top_am_2',
      minutes: 50,
      seconds: 3000,
      completedAt: new Date(now - 11 * dayMs - 2 * hourMs).toISOString(),
      countsAsSprint: true,
    },
    {
      id: 'log_seed_12',
      subjectId: 'sub_algoritmos',
      topicId: 'top_alg_2',
      minutes: 25,
      seconds: 1500,
      completedAt: new Date(now - 11 * dayMs - hourMs).toISOString(),
      countsAsSprint: true,
    },
    {
      id: 'log_seed_13',
      subjectId: 'sub_psicologia',
      topicId: 'top_psi_2',
      minutes: 25,
      seconds: 1500,
      completedAt: new Date(now - 11 * dayMs).toISOString(),
      countsAsSprint: true,
    },
    {
      id: 'log_seed_14',
      subjectId: 'sub_algoritmos',
      topicId: 'top_alg_3',
      minutes: 25,
      seconds: 1500,
      completedAt: new Date(now - 11 * dayMs + hourMs).toISOString(),
      countsAsSprint: true,
    },
    {
      id: 'log_seed_15',
      subjectId: 'sub_psicologia',
      topicId: 'top_psi_1',
      minutes: 25,
      seconds: 1500,
      completedAt: new Date(now - 6 * dayMs).toISOString(),
      countsAsSprint: true,
    },
    {
      id: 'log_seed_16',
      subjectId: 'sub_analisis_2',
      topicId: 'top_am_3',
      minutes: 50,
      seconds: 3000,
      completedAt: new Date(now - 4 * dayMs).toISOString(),
      countsAsSprint: true,
    },
    {
      id: 'log_seed_17',
      subjectId: 'sub_algoritmos',
      topicId: 'top_alg_1',
      minutes: 25,
      seconds: 1500,
      completedAt: new Date(now - 4 * dayMs + hourMs).toISOString(),
      countsAsSprint: true,
    },
    {
      id: 'log_seed_18',
      subjectId: 'sub_algoritmos',
      topicId: 'top_alg_2',
      minutes: 25,
      seconds: 1500,
      completedAt: new Date(now - 2 * dayMs - 2 * hourMs).toISOString(),
      countsAsSprint: true,
    },
    {
      id: 'log_seed_19',
      subjectId: 'sub_algoritmos',
      topicId: 'top_alg_2',
      minutes: 25,
      seconds: 1500,
      completedAt: new Date(now - 2 * dayMs - hourMs).toISOString(),
      countsAsSprint: true,
    },
    {
      id: 'log_seed_20',
      subjectId: 'sub_psicologia',
      topicId: 'top_psi_3',
      minutes: 25,
      seconds: 1500,
      completedAt: new Date(now - 2 * dayMs).toISOString(),
      countsAsSprint: true,
    },
    {
      id: 'log_seed_21',
      subjectId: 'sub_analisis_2',
      topicId: 'top_am_3',
      minutes: 50,
      seconds: 3000,
      completedAt: new Date(now - 1 * dayMs - 2 * hourMs).toISOString(),
      countsAsSprint: true,
    },
    {
      id: 'log_seed_22',
      subjectId: 'sub_algoritmos',
      topicId: 'top_alg_3',
      minutes: 25,
      seconds: 1500,
      completedAt: new Date(now - 1 * dayMs).toISOString(),
      countsAsSprint: true,
    },
    {
      id: 'log_seed_23',
      subjectId: 'sub_psicologia',
      topicId: 'top_psi_3',
      minutes: 25,
      seconds: 1500,
      completedAt: new Date(now - 3 * hourMs).toISOString(),
      countsAsSprint: true,
    },
  ];

  return { subjects, logs };
}

function buildCloudSampleSubjects(): Subject[] {
  return [
    {
      id: generateUuid(),
      name: 'Análisis Matemático II',
      examDate: createOffsetIsoDate(7),
      blockConfig: { focusMinutes: 50, breakMinutes: 10 },
      archived: false,
      topics: [
        {
          id: generateUuid(),
          title: 'Funciones de varias variables y límites',
          status: 'todo',
          studiedMinutes: 0,
          studiedSeconds: 0,
          sprintsCount: 0,
        },
        {
          id: generateUuid(),
          title: 'Derivadas parciales y plano tangente',
          status: 'todo',
          studiedMinutes: 0,
          studiedSeconds: 0,
          sprintsCount: 0,
        },
        {
          id: generateUuid(),
          title: 'Extremos relativos y multiplicadores de Lagrange',
          status: 'todo',
          studiedMinutes: 0,
          studiedSeconds: 0,
          sprintsCount: 0,
        },
      ],
    },
    {
      id: generateUuid(),
      name: 'Algoritmos y Estructuras de Datos',
      examDate: createOffsetIsoDate(14),
      blockConfig: { focusMinutes: 25, breakMinutes: 5 },
      archived: false,
      topics: [
        {
          id: generateUuid(),
          title: 'Complejidad temporal y notación Big-O',
          status: 'todo',
          studiedMinutes: 0,
          studiedSeconds: 0,
          sprintsCount: 0,
        },
        {
          id: generateUuid(),
          title: 'Árboles binarios de búsqueda y balanceo AVL',
          status: 'todo',
          studiedMinutes: 0,
          studiedSeconds: 0,
          sprintsCount: 0,
        },
        {
          id: generateUuid(),
          title: 'Grafos: BFS, DFS y camino mínimo (Dijkstra)',
          status: 'todo',
          studiedMinutes: 0,
          studiedSeconds: 0,
          sprintsCount: 0,
        },
      ],
    },
  ];
}

function ensureInitialized(): void {
  const existingSubjects = localStorage.getItem(SUBJECTS_KEY);
  if (existingSubjects === null) {
    const seed = buildSeedData();
    localStorage.setItem(SUBJECTS_KEY, JSON.stringify(seed.subjects));
    if (localStorage.getItem(LOGS_KEY) === null) {
      localStorage.setItem(LOGS_KEY, JSON.stringify(seed.logs));
    }
  } else if (localStorage.getItem(LOGS_KEY) === null) {
    localStorage.setItem(LOGS_KEY, JSON.stringify([]));
  }
}

function readLogsRaw(): SprintLog[] {
  ensureInitialized();
  try {
    const raw = localStorage.getItem(LOGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SprintLog[]) : [];
  } catch {
    return [];
  }
}

function writeLogsRaw(logs: SprintLog[]): void {
  localStorage.setItem(LOGS_KEY, JSON.stringify(logs));
}

function normalizeSubjects(subjects: Subject[], logs: SprintLog[] = []): Subject[] {
  const logCountsByTopic = new Map<string, number>();
  for (const log of logs) {
    if (log.countsAsSprint !== false) {
      logCountsByTopic.set(log.topicId, (logCountsByTopic.get(log.topicId) ?? 0) + 1);
    }
  }

  return subjects.map((subject) => ({
    ...subject,
    archived: Boolean(subject.archived),
    topics: (Array.isArray(subject.topics) ? subject.topics : []).map((topic) => {
      const hasSprintsCount =
        typeof topic.sprintsCount === 'number' && Number.isFinite(topic.sprintsCount);
      const inferredSprints = hasSprintsCount
        ? Math.max(0, Math.floor(topic.sprintsCount))
        : logCountsByTopic.get(topic.id) ?? 0;

      const hasStudiedSeconds =
        typeof topic.studiedSeconds === 'number' && Number.isFinite(topic.studiedSeconds);
      const inferredSeconds = hasStudiedSeconds
        ? Math.max(0, Math.round(topic.studiedSeconds!))
        : Math.max(0, Math.round((topic.studiedMinutes ?? 0) * 60));

      return {
        ...topic,
        studiedMinutes: Number((inferredSeconds / 60).toFixed(2)),
        studiedSeconds: inferredSeconds,
        sprintsCount: inferredSprints,
      };
    }),
  }));
}

function readSubjectsRaw(): Subject[] {
  ensureInitialized();
  try {
    const raw = localStorage.getItem(SUBJECTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const logs = readLogsRaw();
    return normalizeSubjects(parsed as Subject[], logs);
  } catch {
    return [];
  }
}

function writeSubjectsRaw(subjects: Subject[]): void {
  localStorage.setItem(SUBJECTS_KEY, JSON.stringify(subjects));
}

function subjectToDbRow(subject: Subject, userId: string): Record<string, unknown> {
  return {
    id: subject.id,
    user_id: userId,
    name: subject.name,
    exam_date: subject.examDate,
    block_config: subject.blockConfig,
    topics: subject.topics,
    archived: Boolean(subject.archived),
    updated_at: new Date().toISOString(),
  };
}

function updateCachedSubjectsList(
  userId: string,
  updater: (prev: Subject[]) => Subject[]
): Subject[] {
  const next = updater(readCachedSubjects(userId));
  writeCachedSubjects(userId, next);
  return next;
}

async function fetchCloudSubject(
  subjectId: string,
  userId: string
): Promise<Subject | null> {
  const fromCache = () => {
    const cached = readCachedSubjects(userId).find((s) => s.id === subjectId);
    return cached ? normalizeSubjects([cached])[0] : null;
  };

  if (!supabase || !isNavigatorOnline()) {
    return fromCache();
  }

  try {
    const { data, error } = await supabase
      .from('subjects')
      .select(SUBJECT_COLUMNS)
      .eq('id', subjectId)
      .eq('user_id', userId)
      .maybeSingle();

    if (error) throw error;
    if (!data) return fromCache();
    return normalizeSubjects([mapSubjectRow(data as SubjectRow)])[0];
  } catch (err) {
    if (isNetworkError(err)) return fromCache();
    throw err;
  }
}

async function persistCloudSubject(
  subject: Subject,
  userId: string
): Promise<Subject> {
  const normalized = normalizeSubjects([subject])[0];
  updateCachedSubjectsList(userId, (prev) => {
    const exists = prev.some((s) => s.id === normalized.id);
    return exists
      ? prev.map((s) => (s.id === normalized.id ? normalized : s))
      : [...prev, normalized];
  });

  const row = subjectToDbRow(normalized, userId);

  if (!supabase || !isNavigatorOnline()) {
    enqueueOfflineOp({
      userId,
      table: 'subjects',
      action: 'upsert',
      recordId: normalized.id,
      row,
    });
    return normalized;
  }

  try {
    const { data, error } = await supabase
      .from('subjects')
      .upsert(row, { onConflict: 'id' })
      .select(SUBJECT_COLUMNS)
      .single();

    if (error) throw error;
    const saved = normalizeSubjects([mapSubjectRow(data as SubjectRow)])[0];
    updateCachedSubjectsList(userId, (prev) =>
      prev.map((s) => (s.id === saved.id ? saved : s))
    );
    return saved;
  } catch (err) {
    if (isNetworkError(err)) {
      enqueueOfflineOp({
        userId,
        table: 'subjects',
        action: 'upsert',
        recordId: normalized.id,
        row,
      });
      return normalized;
    }
    throw err;
  }
}

/**
 * Persistence facade supporting Supabase cloud sync with offline mirror cache
 * and localStorage fallback for guest mode.
 */
export const examService = {
  async getSubjects(userId?: string | null): Promise<Subject[]> {
    if (userId && supabase) {
      if (!isNavigatorOnline()) {
        return normalizeSubjects(readCachedSubjects(userId));
      }
      try {
        const { data, error } = await supabase
          .from('subjects')
          .select(SUBJECT_COLUMNS)
          .eq('user_id', userId)
          .order('exam_date', { ascending: true });

        if (error) throw error;
        const mapped = normalizeSubjects(
          ((data ?? []) as SubjectRow[]).map(mapSubjectRow)
        );
        writeCachedSubjects(userId, mapped);
        return mapped;
      } catch (err) {
        if (isNetworkError(err)) {
          return normalizeSubjects(readCachedSubjects(userId));
        }
        throw err;
      }
    }

    return readSubjectsRaw();
  },

  async getSubjectById(
    subjectId: string,
    userId?: string | null
  ): Promise<Subject | null> {
    if (userId && supabase) {
      return fetchCloudSubject(subjectId, userId);
    }

    const subjects = readSubjectsRaw();
    return subjects.find((s) => s.id === subjectId) ?? null;
  },

  async createSubject(
    input: CreateSubjectInput,
    userId?: string | null
  ): Promise<Subject> {
    const useCloud = Boolean(userId && supabase);
    const cleanTopics: Topic[] = input.topicTitles
      .map((title) => title.trim())
      .filter((title) => title.length > 0)
      .map((title) => ({
        id: useCloud ? generateUuid() : generateLocalId('top'),
        title,
        status: 'todo' as TopicStatus,
        studiedMinutes: 0,
        studiedSeconds: 0,
        sprintsCount: 0,
      }));

    const newSubject: Subject = {
      id: useCloud ? generateUuid() : generateLocalId('sub'),
      name: input.name.trim(),
      examDate: input.examDate,
      blockConfig: {
        focusMinutes: input.blockConfig.focusMinutes,
        breakMinutes: input.blockConfig.breakMinutes,
      },
      topics: cleanTopics,
      archived: false,
    };

    if (useCloud && userId) {
      return persistCloudSubject(newSubject, userId);
    }

    const subjects = readSubjectsRaw();
    const updated = [...subjects, newSubject];
    writeSubjectsRaw(updated);
    return newSubject;
  },

  async seedSampleSubjectsForUser(userId: string): Promise<Subject[]> {
    if (!supabase) return [];
    const samples = buildCloudSampleSubjects();
    const created: Subject[] = [];
    for (const sample of samples) {
      created.push(await persistCloudSubject(sample, userId));
    }
    return created;
  },

  async updateSubject(
    subjectId: string,
    input: UpdateSubjectInput,
    userId?: string | null
  ): Promise<Subject> {
    if (userId && supabase) {
      const existing = await fetchCloudSubject(subjectId, userId);
      if (!existing) {
        throw new Error(`Subject not found: ${subjectId}`);
      }

      const nextSubject: Subject = {
        ...existing,
        name: input.name.trim(),
        examDate: input.examDate,
        blockConfig: {
          focusMinutes: input.blockConfig.focusMinutes,
          breakMinutes: input.blockConfig.breakMinutes,
        },
        topics: input.topics ?? existing.topics,
      };
      return persistCloudSubject(nextSubject, userId);
    }

    const subjects = readSubjectsRaw();
    let updatedSubject: Subject | null = null;

    const next = subjects.map((subject) => {
      if (subject.id !== subjectId) return subject;
      updatedSubject = {
        ...subject,
        name: input.name.trim(),
        examDate: input.examDate,
        blockConfig: {
          focusMinutes: input.blockConfig.focusMinutes,
          breakMinutes: input.blockConfig.breakMinutes,
        },
        topics: input.topics ?? subject.topics,
      };
      return updatedSubject;
    });

    if (!updatedSubject) {
      throw new Error(`Subject not found: ${subjectId}`);
    }

    writeSubjectsRaw(next);
    return updatedSubject;
  },

  async deleteSubject(subjectId: string, userId?: string | null): Promise<void> {
    if (userId && supabase) {
      updateCachedSubjectsList(userId, (prev) =>
        prev.filter((s) => s.id !== subjectId)
      );
      writeCachedSprintLogs(
        userId,
        readCachedSprintLogs(userId).filter((log) => log.subjectId !== subjectId)
      );

      const enqueueDeletes = () => {
        enqueueOfflineOp({
          userId,
          table: 'sprint_logs',
          action: 'delete_by_subject',
          subjectId,
        });
        enqueueOfflineOp({
          userId,
          table: 'subjects',
          action: 'delete',
          recordId: subjectId,
        });
      };

      if (!isNavigatorOnline()) {
        enqueueDeletes();
        return;
      }

      try {
        const { error: logsError } = await supabase
          .from('sprint_logs')
          .delete()
          .eq('subject_id', subjectId)
          .eq('user_id', userId);

        if (logsError) throw logsError;

        const { error: subjectError } = await supabase
          .from('subjects')
          .delete()
          .eq('id', subjectId)
          .eq('user_id', userId);

        if (subjectError) throw subjectError;
      } catch (err) {
        if (isNetworkError(err)) {
          enqueueDeletes();
          return;
        }
        throw err;
      }
      return;
    }

    const subjects = readSubjectsRaw();
    writeSubjectsRaw(subjects.filter((s) => s.id !== subjectId));

    const logs = readLogsRaw();
    writeLogsRaw(logs.filter((log) => log.subjectId !== subjectId));
  },

  async setSubjectArchived(
    subjectId: string,
    archived: boolean,
    userId?: string | null
  ): Promise<Subject> {
    if (userId && supabase) {
      const existing = await fetchCloudSubject(subjectId, userId);
      if (!existing) {
        throw new Error(`Subject not found: ${subjectId}`);
      }
      return persistCloudSubject({ ...existing, archived }, userId);
    }

    const subjects = readSubjectsRaw();
    let updatedSubject: Subject | null = null;

    const next = subjects.map((subject) => {
      if (subject.id !== subjectId) return subject;
      updatedSubject = { ...subject, archived };
      return updatedSubject;
    });

    if (!updatedSubject) {
      throw new Error(`Subject not found: ${subjectId}`);
    }

    writeSubjectsRaw(next);
    return updatedSubject;
  },

  async addTopic(
    subjectId: string,
    title: string,
    userId?: string | null
  ): Promise<Topic> {
    const trimmed = title.trim();
    if (!trimmed) {
      throw new Error('Topic title cannot be empty');
    }

    const useCloud = Boolean(userId && supabase);
    const newTopic: Topic = {
      id: useCloud ? generateUuid() : generateLocalId('top'),
      title: trimmed,
      status: 'todo',
      studiedMinutes: 0,
      studiedSeconds: 0,
      sprintsCount: 0,
    };

    if (useCloud && userId) {
      const existing = await fetchCloudSubject(subjectId, userId);
      if (!existing) {
        throw new Error(`Subject not found: ${subjectId}`);
      }
      await persistCloudSubject(
        { ...existing, topics: [...existing.topics, newTopic] },
        userId
      );
      return newTopic;
    }

    const subjects = readSubjectsRaw();
    let found = false;
    const next = subjects.map((subject) => {
      if (subject.id !== subjectId) return subject;
      found = true;
      return {
        ...subject,
        topics: [...subject.topics, newTopic],
      };
    });

    if (!found) {
      throw new Error(`Subject not found: ${subjectId}`);
    }

    writeSubjectsRaw(next);
    return newTopic;
  },

  async updateTopicStatus(
    subjectId: string,
    topicId: string,
    status: TopicStatus,
    userId?: string | null
  ): Promise<Subject> {
    if (userId && supabase) {
      const existing = await fetchCloudSubject(subjectId, userId);
      if (!existing) {
        throw new Error(`Subject not found: ${subjectId}`);
      }
      const nextTopics = existing.topics.map((topic) =>
        topic.id === topicId ? { ...topic, status } : topic
      );
      return persistCloudSubject({ ...existing, topics: nextTopics }, userId);
    }

    const subjects = readSubjectsRaw();
    let updatedSubject: Subject | null = null;

    const next = subjects.map((subject) => {
      if (subject.id !== subjectId) return subject;
      updatedSubject = {
        ...subject,
        topics: subject.topics.map((topic) =>
          topic.id === topicId ? { ...topic, status } : topic
        ),
      };
      return updatedSubject;
    });

    if (!updatedSubject) {
      throw new Error(`Subject not found: ${subjectId}`);
    }

    writeSubjectsRaw(next);
    return updatedSubject;
  },

  async updateTopicSprintsCount(
    subjectId: string,
    topicId: string,
    sprintsCount: number,
    userId?: string | null
  ): Promise<Subject> {
    const safeCount = Math.max(0, Math.floor(sprintsCount));

    if (userId && supabase) {
      const existing = await fetchCloudSubject(subjectId, userId);
      if (!existing) {
        throw new Error(`Subject not found: ${subjectId}`);
      }
      const nextTopics = existing.topics.map((topic) =>
        topic.id === topicId ? { ...topic, sprintsCount: safeCount } : topic
      );
      return persistCloudSubject({ ...existing, topics: nextTopics }, userId);
    }

    const subjects = readSubjectsRaw();
    let updatedSubject: Subject | null = null;

    const next = subjects.map((subject) => {
      if (subject.id !== subjectId) return subject;
      updatedSubject = {
        ...subject,
        topics: subject.topics.map((topic) =>
          topic.id === topicId ? { ...topic, sprintsCount: safeCount } : topic
        ),
      };
      return updatedSubject;
    });

    if (!updatedSubject) {
      throw new Error(`Subject not found: ${subjectId}`);
    }

    writeSubjectsRaw(next);
    return updatedSubject;
  },

  async deleteTopic(
    subjectId: string,
    topicId: string,
    userId?: string | null
  ): Promise<Subject> {
    if (userId && supabase) {
      const existing = await fetchCloudSubject(subjectId, userId);
      if (!existing) {
        throw new Error(`Subject not found: ${subjectId}`);
      }
      const nextTopics = existing.topics.filter((topic) => topic.id !== topicId);
      return persistCloudSubject({ ...existing, topics: nextTopics }, userId);
    }

    const subjects = readSubjectsRaw();
    let updatedSubject: Subject | null = null;

    const next = subjects.map((subject) => {
      if (subject.id !== subjectId) return subject;
      updatedSubject = {
        ...subject,
        topics: subject.topics.filter((topic) => topic.id !== topicId),
      };
      return updatedSubject;
    });

    if (!updatedSubject) {
      throw new Error(`Subject not found: ${subjectId}`);
    }

    writeSubjectsRaw(next);
    return updatedSubject;
  },

  async getSprintLogs(userId?: string | null): Promise<SprintLog[]> {
    if (userId && supabase) {
      if (!isNavigatorOnline()) {
        return readCachedSprintLogs(userId);
      }
      try {
        const { data, error } = await supabase
          .from('sprint_logs')
          .select(SPRINT_LOG_COLUMNS)
          .eq('user_id', userId)
          .order('completed_at', { ascending: false });

        if (error) throw error;
        const mapped = ((data ?? []) as SprintLogRow[]).map(mapSprintLogRow);
        writeCachedSprintLogs(userId, mapped);
        return mapped;
      } catch (err) {
        if (isNetworkError(err)) {
          return readCachedSprintLogs(userId);
        }
        throw err;
      }
    }

    return readLogsRaw();
  },

  async recordSprintLog(
    input: RecordSprintInput,
    userId?: string | null
  ): Promise<{ log: SprintLog | null; subject: Subject | null }> {
    const safeSeconds = Math.max(0, Math.round(input.seconds));
    const shouldIncrementSprint = Boolean(input.incrementSprintCount);

    if (userId && supabase) {
      let createdLog: SprintLog | null = null;

      if (safeSeconds > 0 || shouldIncrementSprint) {
        const logId = generateUuid();
        const completedAt = new Date().toISOString();
        const decimalMinutes = Number((safeSeconds / 60).toFixed(2));
        const row = {
          id: logId,
          user_id: userId,
          subject_id: input.subjectId,
          topic_id: input.topicId,
          minutes: decimalMinutes,
          completed_at: completedAt,
        };

        createdLog = {
          id: logId,
          subjectId: input.subjectId,
          topicId: input.topicId,
          minutes: decimalMinutes,
          seconds: safeSeconds,
          completedAt,
          countsAsSprint: shouldIncrementSprint,
        };

        writeCachedSprintLogs(userId, [
          createdLog,
          ...readCachedSprintLogs(userId),
        ]);

        if (!isNavigatorOnline()) {
          enqueueOfflineOp({
            userId,
            table: 'sprint_logs',
            action: 'insert',
            recordId: logId,
            row,
          });
        } else {
          try {
            let insertResult = await supabase
              .from('sprint_logs')
              .insert(row)
              .select(SPRINT_LOG_COLUMNS)
              .single();

            // Fallback gracefully if Postgres column `minutes` is integer instead of numeric
            if (insertResult.error && insertResult.error.code === '22P02') {
              const integerMinutes =
                safeSeconds > 0 ? Math.max(1, Math.round(safeSeconds / 60)) : 0;
              insertResult = await supabase
                .from('sprint_logs')
                .insert({ ...row, minutes: integerMinutes })
                .select(SPRINT_LOG_COLUMNS)
                .single();
            }

            if (insertResult.error) throw insertResult.error;
          } catch (err) {
            if (isNetworkError(err)) {
              enqueueOfflineOp({
                userId,
                table: 'sprint_logs',
                action: 'insert',
                recordId: logId,
                row,
              });
            } else {
              throw err;
            }
          }
        }
      }

      const existing = await fetchCloudSubject(input.subjectId, userId);
      let updatedSubject: Subject | null = null;

      if (existing) {
        const nextTopics = existing.topics.map((topic) => {
          if (topic.id !== input.topicId) return topic;
          const prevSeconds =
            typeof topic.studiedSeconds === 'number'
              ? topic.studiedSeconds
              : Math.round(topic.studiedMinutes * 60);
          const nextSeconds = prevSeconds + safeSeconds;
          return {
            ...topic,
            studiedSeconds: nextSeconds,
            studiedMinutes: Number((nextSeconds / 60).toFixed(2)),
            sprintsCount: topic.sprintsCount + (shouldIncrementSprint ? 1 : 0),
          };
        });

        updatedSubject = await persistCloudSubject(
          { ...existing, topics: nextTopics },
          userId
        );
      }

      return { log: createdLog, subject: updatedSubject };
    }

    let createdLog: SprintLog | null = null;

    if (safeSeconds > 0 || shouldIncrementSprint) {
      const logs = readLogsRaw();
      createdLog = {
        id: generateLocalId('log'),
        subjectId: input.subjectId,
        topicId: input.topicId,
        minutes: Number((safeSeconds / 60).toFixed(2)),
        seconds: safeSeconds,
        completedAt: new Date().toISOString(),
        countsAsSprint: shouldIncrementSprint,
      };
      writeLogsRaw([createdLog, ...logs]);
    }

    const subjects = readSubjectsRaw();
    let updatedSubject: Subject | null = null;
    const nextSubjects = subjects.map((subject) => {
      if (subject.id !== input.subjectId) return subject;
      updatedSubject = {
        ...subject,
        topics: subject.topics.map((topic) => {
          if (topic.id !== input.topicId) return topic;
          const prevSeconds =
            typeof topic.studiedSeconds === 'number'
              ? topic.studiedSeconds
              : Math.round(topic.studiedMinutes * 60);
          const nextSeconds = prevSeconds + safeSeconds;
          return {
            ...topic,
            studiedSeconds: nextSeconds,
            studiedMinutes: Number((nextSeconds / 60).toFixed(2)),
            sprintsCount: topic.sprintsCount + (shouldIncrementSprint ? 1 : 0),
          };
        }),
      };
      return updatedSubject;
    });

    if (updatedSubject) {
      writeSubjectsRaw(nextSubjects);
    }

    return { log: createdLog, subject: updatedSubject };
  },
};
