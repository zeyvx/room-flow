import type {
  AuditActionType,
  DefectPriority,
  DefectStatus,
  KeyStatus,
  RoomStatus,
  UserRole,
} from '../types/roomflow.ts';

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Супер-администратор',
  admin: 'Администратор корпуса',
  teacher: 'Преподаватель',
  technician: 'Техник / Хозчасть',
};

export const KEY_STATUS_LABELS: Record<KeyStatus, string> = {
  available: 'На вахте (свободен)',
  issued: 'Выдан на руки',
  transferred: 'Передан коллеге',
  overdue: 'Просрочен возврат',
  lost: 'Утерян',
};

export const ROOM_STATUS_LABELS: Record<RoomStatus, string> = {
  active: 'В работе',
  maintenance: 'На ремонте',
};

export const DEFECT_STATUS_LABELS: Record<DefectStatus, string> = {
  open: 'Новая заявка',
  in_progress: 'В работе',
  resolved: 'Устранена',
};

export const DEFECT_PRIORITY_LABELS: Record<DefectPriority, string> = {
  critical: 'Критично',
  high: 'Высокий',
  medium: 'Средний',
  low: 'Низкий',
};

export const AUDIT_ACTION_LABELS: Record<AuditActionType, string> = {
  key_issue: 'Выдача ключа',
  key_transfer: 'Передача ключа',
  key_return: 'Возврат ключа',
  key_overdue: 'Просрочка возврата',
  defect_create: 'Заявка о поломке',
  defect_update: 'Статус ремонта',
  reminder_sent: 'Напоминание',
  room_update: 'Кабинет',
  schedule_change: 'Расписание',
  institution_create: 'Учреждение',
  role_change: 'Права доступа',
};

export function formatShortTime(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatRelativeMinutes(iso: string | null): string {
  if (!iso) return '—';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '—';
  const diffMin = Math.round((ts - Date.now()) / 60_000);
  if (diffMin === 0) return 'сейчас';
  if (diffMin > 0) {
    if (diffMin < 60) return `через ${diffMin} мин`;
    const h = Math.floor(diffMin / 60);
    const m = diffMin % 60;
    return m > 0 ? `через ${h} ч ${m} мин` : `через ${h} ч`;
  }
  const abs = Math.abs(diffMin);
  if (abs < 60) return `${abs} мин назад`;
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return m > 0 ? `${h} ч ${m} мин назад` : `${h} ч назад`;
}

export function formatCountdownClock(iso: string | null, nowMs: number): {
  text: string;
  isOverdue: boolean;
} {
  if (!iso) return { text: '—', isOverdue: false };
  const targetMs = new Date(iso).getTime();
  if (Number.isNaN(targetMs)) return { text: '—', isOverdue: false };
  const diffSec = Math.floor((targetMs - nowMs) / 1000);
  const isOverdue = diffSec < 0;
  const absSec = Math.abs(diffSec);
  const h = Math.floor(absSec / 3600);
  const m = Math.floor((absSec % 3600) / 60);
  const s = absSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  const clock = h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  return {
    text: isOverdue ? `+${clock}` : clock,
    isOverdue,
  };
}

export function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 0) return '??';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}

export function readImageFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      reject(new Error('Выберите изображение в формате JPEG, PNG или WebP'));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      reject(new Error('Файл слишком большой (максимум 5 МБ)'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('Не удалось прочитать файл'));
        return;
      }
      // Re-encode large images on canvas to keep payload compact (<4MB)
      const img = new Image();
      img.onload = () => {
        const maxDim = 1280;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const scale = maxDim / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.onerror = () => reject(new Error('Повреждённое изображение'));
      img.src = result;
    };
    reader.onerror = () => reject(new Error('Ошибка чтения файла'));
    reader.readAsDataURL(file);
  });
}
