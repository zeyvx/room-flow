import type {
  AuthSessionResponse,
  DefectCategory,
  DefectPriority,
  DefectStatus,
  RoomType,
  TelegramBotStatus,
  UserProfile,
  UserRole,
  WorkspaceSnapshot,
} from '../types/roomflow.ts';

// Keep auth token strictly in memory (never localStorage or sessionStorage)
let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

async function apiRequest<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }

  const res = await fetch(url, {
    ...init,
    headers,
  });

  if (!res.ok) {
    let message = `Ошибка запроса (${res.status})`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data?.error) message = data.error;
    } catch {
      // keep fallback message
    }
    throw new Error(message);
  }

  return (await res.json()) as T;
}

export const roomFlowApi = {
  async bootstrapSession(): Promise<AuthSessionResponse> {
    const data = await apiRequest<AuthSessionResponse>('/api/auth/bootstrap-session', {
      method: 'POST',
    });
    setAuthToken(data.token);
    return data;
  },

  async listDemoProfiles(): Promise<UserProfile[]> {
    const data = await apiRequest<{ profiles: UserProfile[] }>('/api/auth/profiles');
    return data.profiles;
  },

  async switchProfile(userId: string): Promise<AuthSessionResponse> {
    const data = await apiRequest<AuthSessionResponse>('/api/auth/switch-profile', {
      method: 'POST',
      body: JSON.stringify({ userId }),
    });
    setAuthToken(data.token);
    return data;
  },

  async login(
    email: string,
    password: string,
    telegramInitData?: string,
  ): Promise<AuthSessionResponse> {
    const data = await apiRequest<AuthSessionResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, telegramInitData }),
    });
    setAuthToken(data.token);
    return data;
  },

  async loginWithTelegramWebApp(initData: string): Promise<AuthSessionResponse> {
    const data = await apiRequest<AuthSessionResponse>('/api/auth/telegram-webapp', {
      method: 'POST',
      body: JSON.stringify({ initData }),
    });
    setAuthToken(data.token);
    return data;
  },

  getWorkspace(institutionId?: string): Promise<WorkspaceSnapshot> {
    const qs = institutionId ? `?institutionId=${encodeURIComponent(institutionId)}` : '';
    return apiRequest<WorkspaceSnapshot>(`/api/workspace${qs}`);
  },

  issueKey(keyId: string, holderId: string, expectedMinutes: number, note?: string) {
    return apiRequest(`/api/keys/${encodeURIComponent(keyId)}/issue`, {
      method: 'POST',
      body: JSON.stringify({ holderId, expectedMinutes, note }),
    });
  },

  transferKey(keyId: string, toUserId: string, note?: string) {
    return apiRequest(`/api/keys/${encodeURIComponent(keyId)}/transfer`, {
      method: 'POST',
      body: JSON.stringify({ toUserId, note }),
    });
  },

  returnKey(keyId: string, note?: string) {
    return apiRequest(`/api/keys/${encodeURIComponent(keyId)}/return`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    });
  },

  flagKeyOverdue(keyId: string) {
    return apiRequest(`/api/keys/${encodeURIComponent(keyId)}/flag-overdue`, {
      method: 'POST',
    });
  },

  createRoom(payload: {
    institutionId: string;
    number: string;
    name: string;
    building: string;
    floor: number;
    capacity: number;
    type: RoomType;
    responsibleTeacherId: string | null;
    equipmentSummary: string[];
  }) {
    return apiRequest('/api/rooms', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateRoom(roomId: string, patch: { status?: 'active' | 'maintenance'; responsibleTeacherId?: string | null }) {
    return apiRequest(`/api/rooms/${encodeURIComponent(roomId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  createScheduleSlot(payload: {
    institutionId: string;
    roomId: string;
    teacherId: string;
    startTime: string;
    endTime: string;
    subject: string;
    groupName: string;
    slotState: 'completed' | 'active' | 'upcoming';
  }) {
    return apiRequest('/api/schedule', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateScheduleSlot(
    slotId: string,
    patch: {
      roomId?: string;
      startTime?: string;
      endTime?: string;
      slotState?: 'completed' | 'active' | 'upcoming';
    },
  ) {
    return apiRequest(`/api/schedule/${encodeURIComponent(slotId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  deleteScheduleSlot(slotId: string) {
    return apiRequest(`/api/schedule/${encodeURIComponent(slotId)}`, {
      method: 'DELETE',
    });
  },

  createDefect(payload: {
    roomId: string;
    category: DefectCategory;
    priority: DefectPriority;
    description: string;
    photoDataUrl?: string | null;
  }) {
    return apiRequest('/api/defects', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateDefect(defectId: string, status: DefectStatus, resolutionNote?: string) {
    return apiRequest(`/api/defects/${encodeURIComponent(defectId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, resolutionNote }),
    });
  },

  sendReminder(payload: {
    institutionId: string;
    recipientUserId: string;
    roomId?: string | null;
    title: string;
    message: string;
  }) {
    return apiRequest('/api/notifications/remind', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  markNotificationRead(id: string) {
    return apiRequest(`/api/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
    });
  },

  markAllNotificationsRead() {
    return apiRequest('/api/notifications/read-all', {
      method: 'POST',
    });
  },

  createInstitution(payload: {
    name: string;
    shortName: string;
    address: string;
    building: string;
    floorsCount: number;
  }) {
    return apiRequest('/api/institutions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  createUser(payload: {
    fullName: string;
    email: string;
    telegramHandle: string;
    role: UserRole;
    department: string;
    institutionIds: string[];
    password?: string;
  }) {
    return apiRequest('/api/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteUser(userId: string) {
    return apiRequest(`/api/users/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
    });
  },

  updateUserRole(userId: string, patch: { role?: UserRole; institutionIds?: string[] }) {
    return apiRequest(`/api/users/${encodeURIComponent(userId)}/role`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  resetToEmpty() {
    return apiRequest('/api/admin/reset-empty', {
      method: 'POST',
    });
  },

  getTelegramStatus(): Promise<TelegramBotStatus> {
    return apiRequest<TelegramBotStatus>('/api/telegram/status');
  },

  configureTelegramBot(token: string): Promise<TelegramBotStatus> {
    return apiRequest<TelegramBotStatus>('/api/telegram/configure', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
  },

  disconnectTelegramBot(): Promise<TelegramBotStatus> {
    return apiRequest<TelegramBotStatus>('/api/telegram/disconnect', {
      method: 'POST',
    });
  },

  async downloadAuditCsv(institutionId?: string): Promise<void> {
    const qs = institutionId ? `?institutionId=${encodeURIComponent(institutionId)}` : '';
    const res = await fetch(`/api/reports/audit.csv${qs}`, {
      headers: inMemoryToken ? { Authorization: `Bearer ${inMemoryToken}` } : {},
    });
    if (!res.ok) {
      throw new Error('Не удалось сформировать отчёт CSV');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'roomflow-audit-report.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
};
