// Keep auth token strictly in memory (never localStorage or sessionStorage)
let inMemoryToken = null;

export function setAuthToken(token) {
  inMemoryToken = token;
}

export function getAuthToken() {
  return inMemoryToken;
}

async function apiRequest(url, init = {}) {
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
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      // keep fallback message
    }
    throw new Error(message);
  }

  return await res.json();
}

export const roomFlowApi = {
  async bootstrapSession() {
    const data = await apiRequest('/api/auth/bootstrap-session', {
      method: 'POST',
    });
    setAuthToken(data.token);
    return data;
  },

  async listDemoProfiles() {
    const data = await apiRequest('/api/auth/profiles');
    return data.profiles;
  },

  async switchProfile(userId) {
    const data = await apiRequest('/api/auth/switch-profile', {
      method: 'POST',
      body: JSON.stringify({ userId }),
    });
    setAuthToken(data.token);
    return data;
  },

  async login(email, password, telegramInitData) {
    const data = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, telegramInitData }),
    });
    setAuthToken(data.token);
    return data;
  },

  async loginWithTelegramWebApp(initData) {
    const data = await apiRequest('/api/auth/telegram-webapp', {
      method: 'POST',
      body: JSON.stringify({ initData }),
    });
    setAuthToken(data.token);
    return data;
  },

  getWorkspace(institutionId) {
    const qs = institutionId ? `?institutionId=${encodeURIComponent(institutionId)}` : '';
    return apiRequest(`/api/workspace${qs}`);
  },

  issueKey(keyId, holderId, expectedMinutes, note) {
    return apiRequest(`/api/keys/${encodeURIComponent(keyId)}/issue`, {
      method: 'POST',
      body: JSON.stringify({ holderId, expectedMinutes, note }),
    });
  },

  transferKey(keyId, toUserId, note) {
    return apiRequest(`/api/keys/${encodeURIComponent(keyId)}/transfer`, {
      method: 'POST',
      body: JSON.stringify({ toUserId, note }),
    });
  },

  returnKey(keyId, note) {
    return apiRequest(`/api/keys/${encodeURIComponent(keyId)}/return`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    });
  },

  flagKeyOverdue(keyId) {
    return apiRequest(`/api/keys/${encodeURIComponent(keyId)}/flag-overdue`, {
      method: 'POST',
    });
  },

  createRoom(payload) {
    return apiRequest('/api/rooms', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateRoom(roomId, patch) {
    return apiRequest(`/api/rooms/${encodeURIComponent(roomId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  createScheduleSlot(payload) {
    return apiRequest('/api/schedule', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateScheduleSlot(slotId, patch) {
    return apiRequest(`/api/schedule/${encodeURIComponent(slotId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  deleteScheduleSlot(slotId) {
    return apiRequest(`/api/schedule/${encodeURIComponent(slotId)}`, {
      method: 'DELETE',
    });
  },

  createDefect(payload) {
    return apiRequest('/api/defects', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateDefect(defectId, status, resolutionNote) {
    return apiRequest(`/api/defects/${encodeURIComponent(defectId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, resolutionNote }),
    });
  },

  sendReminder(payload) {
    return apiRequest('/api/notifications/remind', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  markNotificationRead(id) {
    return apiRequest(`/api/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
    });
  },

  markAllNotificationsRead() {
    return apiRequest('/api/notifications/read-all', {
      method: 'POST',
    });
  },

  createInstitution(payload) {
    return apiRequest('/api/institutions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  createUser(payload) {
    return apiRequest('/api/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteUser(userId) {
    return apiRequest(`/api/users/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
    });
  },

  updateUserRole(userId, patch) {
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

  getTelegramStatus() {
    return apiRequest('/api/telegram/status');
  },

  configureTelegramBot(token) {
    return apiRequest('/api/telegram/configure', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
  },

  disconnectTelegramBot() {
    return apiRequest('/api/telegram/disconnect', {
      method: 'POST',
    });
  },

  async downloadAuditCsv(institutionId) {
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
