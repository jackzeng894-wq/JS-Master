import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface StudentProfile {
  knowledgeLevel: "beginner" | "intermediate" | "advanced";
  weakPoints: string[];
  progress: {
    completed: string[];
    current: string;
    next: string[];
  };
  learningFrequency: {
    avgDailyMinutes: number;
    activeDaysPerWeek: number;
    lastActiveAt: string;
  };
  resourcePreference: {
    document: number;
    video: number;
    practice: number;
  };
  recentInterests: string[];
  /** 6维能力画像（Analyzer Agent 输出，0-100） */
  syntax?: number;
  thinking?: number;
  engineering?: number;
  breadth?: number;
  depth?: number;
  attitude?: number;
}

export interface KnowledgeScores {
  [nodeId: string]: number | null;
}

export interface GeneratedResource {
  id: string;
  nodeId: string;
  resourceType: string;
  content: Record<string, unknown>;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  agentName?: string;
}

interface StudentState {
  profile: StudentProfile | null;
  knowledgeScores: KnowledgeScores;
  resources: GeneratedResource[];
  chatMessages: ChatMessage[];
  isProfileBuilding: boolean;
  isGenerating: boolean;
  generationProgress: Record<string, number>; // resourceType → 0-100

  // 预习会话
  previewSessionId: string | null;
  previewNodeId: string | null;
  previewTier: string | null;

  // 教师推送
  pushedResources: Array<{ id: string; nodeId: string; message: string; pushedAt: string; priority: string }>;

  setProfile: (profile: StudentProfile) => void;
  updateScores: (scores: KnowledgeScores) => void;
  addResource: (resource: GeneratedResource) => void;
  setResources: (resources: GeneratedResource[]) => void;
  addChatMessage: (message: ChatMessage) => void;
  updateChatMessage: (id: string, content: string) => void;
  setProfileBuilding: (v: boolean) => void;
  setGenerating: (v: boolean) => void;
  setGenerationProgress: (type: string, progress: number) => void;
  clearGenerationProgress: () => void;
  setPreviewSession: (id: string | null, nodeId: string | null, tier: string | null) => void;
  setPushedResources: (pushes: Array<{ id: string; nodeId: string; message: string; pushedAt: string; priority: string }>) => void;
}

export const useStudentStore = create<StudentState>()(
  persist(
    (set) => ({
      profile: null,
      knowledgeScores: {},
      resources: [],
      chatMessages: [],
      isProfileBuilding: false,
      isGenerating: false,
      generationProgress: {},
      previewSessionId: null,
      previewNodeId: null,
      previewTier: null,
      pushedResources: [],

      setProfile: (profile) => set({ profile }),
      updateScores: (scores) =>
        set((state) => ({
          knowledgeScores: { ...state.knowledgeScores, ...scores },
        })),
      addResource: (resource) =>
        set((state) => ({
          resources: [resource, ...state.resources],
        })),
      setResources: (resources) => set({ resources }),
      addChatMessage: (message) =>
        set((state) => ({
          chatMessages: [...state.chatMessages, message],
        })),
      updateChatMessage: (id, content) =>
        set((state) => ({
          chatMessages: state.chatMessages.map((m) =>
            m.id === id ? { ...m, content } : m
          ),
        })),
      setProfileBuilding: (v) => set({ isProfileBuilding: v }),
      setGenerating: (v) => set({ isGenerating: v }),
      setGenerationProgress: (type, progress) =>
        set((state) => ({
          generationProgress: { ...state.generationProgress, [type]: progress },
        })),
      clearGenerationProgress: () => set({ generationProgress: {} }),
      setPreviewSession: (id, nodeId, tier) =>
        set({ previewSessionId: id, previewNodeId: nodeId, previewTier: tier }),
      setPushedResources: (pushes) => set({ pushedResources: pushes }),
    }),
    {
      name: "js-master-student",
      // 只持久化画像 + 知识评分，不持久化大量消息
      partialize: (state) => ({
        profile: state.profile,
        knowledgeScores: state.knowledgeScores,
        previewSessionId: state.previewSessionId,
        previewNodeId: state.previewNodeId,
        previewTier: state.previewTier,
      }),
    },
  ),
);
