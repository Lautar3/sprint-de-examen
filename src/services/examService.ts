import type {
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

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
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
    // ~42 to 30 days ago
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
    // ~25 to 14 days ago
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
    // Intense study day 11 days ago (3h+ -> level 4)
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
    // Last 7 days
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

function normalizeSubjects(subjects: Subject[], logs: SprintLog[]): Subject[] {
  const logCountsByTopic = new Map<string, number>();
  for (const log of logs) {
    if (log.countsAsSprint !== false) {
      logCountsByTopic.set(log.topicId, (logCountsByTopic.get(log.topicId) ?? 0) + 1);
    }
  }

  return subjects.map((subject) => ({
    ...subject,
    archived: Boolean(subject.archived),
    topics: subject.topics.map((topic) => {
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

/**
 * Asynchronous persistence facade over localStorage.
 * Designed with Promise-based API signatures so it can later be swapped
 * for REST API calls (shared with React Native + Expo) without modifying UI components.
 */
export const examService = {
  async getSubjects(): Promise<Subject[]> {
    return readSubjectsRaw();
  },

  async getSubjectById(subjectId: string): Promise<Subject | null> {
    const subjects = readSubjectsRaw();
    return subjects.find((s) => s.id === subjectId) ?? null;
  },

  async createSubject(input: CreateSubjectInput): Promise<Subject> {
    const subjects = readSubjectsRaw();
    const cleanTopics: Topic[] = input.topicTitles
      .map((title) => title.trim())
      .filter((title) => title.length > 0)
      .map((title) => ({
        id: generateId('top'),
        title,
        status: 'todo' as TopicStatus,
        studiedMinutes: 0,
        studiedSeconds: 0,
        sprintsCount: 0,
      }));

    const newSubject: Subject = {
      id: generateId('sub'),
      name: input.name.trim(),
      examDate: input.examDate,
      blockConfig: {
        focusMinutes: input.blockConfig.focusMinutes,
        breakMinutes: input.blockConfig.breakMinutes,
      },
      topics: cleanTopics,
      archived: false,
    };

    const updated = [...subjects, newSubject];
    writeSubjectsRaw(updated);
    return newSubject;
  },

  async updateSubject(subjectId: string, input: UpdateSubjectInput): Promise<Subject> {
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

  async deleteSubject(subjectId: string): Promise<void> {
    const subjects = readSubjectsRaw();
    writeSubjectsRaw(subjects.filter((s) => s.id !== subjectId));
  },

  async setSubjectArchived(subjectId: string, archived: boolean): Promise<Subject> {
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

  async addTopic(subjectId: string, title: string): Promise<Topic> {
    const trimmed = title.trim();
    if (!trimmed) {
      throw new Error('Topic title cannot be empty');
    }

    const subjects = readSubjectsRaw();
    const newTopic: Topic = {
      id: generateId('top'),
      title: trimmed,
      status: 'todo',
      studiedMinutes: 0,
      studiedSeconds: 0,
      sprintsCount: 0,
    };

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
    status: TopicStatus
  ): Promise<Subject> {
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
    sprintsCount: number
  ): Promise<Subject> {
    const safeCount = Math.max(0, Math.floor(sprintsCount));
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

  async deleteTopic(subjectId: string, topicId: string): Promise<Subject> {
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

  async getSprintLogs(): Promise<SprintLog[]> {
    return readLogsRaw();
  },

  async recordSprintLog(
    input: RecordSprintInput
  ): Promise<{ log: SprintLog | null; subject: Subject | null }> {
    const safeSeconds = Math.max(0, Math.round(input.seconds));
    const shouldIncrementSprint = Boolean(input.incrementSprintCount);

    let createdLog: SprintLog | null = null;

    if (safeSeconds > 0 || shouldIncrementSprint) {
      const logs = readLogsRaw();
      createdLog = {
        id: generateId('log'),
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
