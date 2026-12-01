export type UserRole = 'super_admin' | 'admin' | 'teacher' | 'technician';

export type KeyStatus = 'available' | 'issued' | 'transferred' | 'overdue' | 'lost';

export type RoomStatus = 'active' | 'maintenance';

export type RoomType =
  | 'Лекционная'
  | 'Компьютерный класс'
  | 'Лаборатория'
  | 'Учебный класс'
  | 'Мастерская';

export type DefectStatus = 'open' | 'in_progress' | 'resolved';

export type DefectPriority = 'critical' | 'high' | 'medium' | 'low';

export type DefectCategory =
  | 'Проектор'
  | 'Компьютер / ПК'
  | 'Интерактивная доска'
  | 'Замок / Дверь'
  | 'Кондиционер'
  | 'Электропитание'
  | 'Другое';

export type AuditActionType =
  | 'key_issue'
  | 'key_transfer'
  | 'key_return'
  | 'key_overdue'
  | 'defect_create'
  | 'defect_update'
  | 'reminder_sent'
  | 'room_update'
  | 'schedule_change'
  | 'institution_create'
  | 'role_change';

export interface Institution {
  id: string;
  name: string;
  shortName: string;
  address: string;
  building: string;
  floorsCount: number;
  createdAt: string;
}

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  telegramHandle: string;
  role: UserRole;
  department: string;
  institutionIds: string[];
  active: boolean;
  telegramLinked?: boolean;
}

export interface Room {
  id: string;
  institutionId: string;
  number: string;
  name: string;
  building: string;
  floor: number;
  capacity: number;
  type: RoomType;
  status: RoomStatus;
  responsibleTeacherId: string | null;
  equipmentSummary: string[];
}

export interface KeyAsset {
  id: string;
  institutionId: string;
  roomId: string;
  code: string;
  label: string;
  status: KeyStatus;
  holderId: string | null;
  previousHolderId: string | null;
  issuedAt: string | null;
  expectedReturnAt: string | null;
  lastReturnedAt: string | null;
  lastNote: string | null;
}

export interface ScheduleSlot {
  id: string;
  institutionId: string;
  roomId: string;
  teacherId: string;
  dateLabel: string;
  startTime: string;
  endTime: string;
  subject: string;
  groupName: string;
  slotState: 'completed' | 'active' | 'upcoming';
}

export interface DefectReport {
  id: string;
  institutionId: string;
  roomId: string;
  reporterId: string;
  assigneeId: string | null;
  category: DefectCategory;
  priority: DefectPriority;
  description: string;
  photoUrl: string | null;
  status: DefectStatus;
  resolutionNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationItem {
  id: string;
  institutionId: string;
  recipientUserId: string | null;
  senderUserId: string | null;
  roomId: string | null;
  kind: 'overdue_key' | 'schedule_reminder' | 'defect_alert' | 'key_handoff';
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  institutionId: string;
  action: AuditActionType;
  actorId: string;
  targetUserId: string | null;
  roomId: string | null;
  keyId: string | null;
  summary: string;
  details: string;
  createdAt: string;
}

export interface WorkspaceSnapshot {
  currentUser: UserProfile;
  demoSwitchEnabled: boolean;
  selectedInstitutionId: string;
  institutions: Institution[];
  users: UserProfile[];
  rooms: Room[];
  keys: KeyAsset[];
  schedule: ScheduleSlot[];
  defects: DefectReport[];
  notifications: NotificationItem[];
  auditLogs: AuditLogEntry[];
}

export interface AuthSessionResponse {
  token: string;
  user: UserProfile;
  demoSwitchEnabled: boolean;
}

export interface TelegramBotStatus {
  configured: boolean;
  connected: boolean;
  botUsername: string | null;
  botName: string | null;
  mode: 'polling' | 'webhook' | 'inactive';
  miniAppUrl: string;
  source: 'env' | 'runtime' | 'none';
  lastError: string | null;
}
