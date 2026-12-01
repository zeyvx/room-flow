import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AuditActionType,
  AuditLogEntry,
  DefectCategory,
  DefectPriority,
  DefectReport,
  DefectStatus,
  Institution,
  KeyAsset,
  NotificationItem,
  Room,
  ScheduleSlot,
  UserProfile,
  UserRole,
} from '../types/roomflow.ts';

export interface StoredUserRecord extends UserProfile {
  passwordHash: string;
  telegramChatId?: number | null;
}

export interface RoomFlowDatabase {
  version: number;
  institutions: Institution[];
  users: StoredUserRecord[];
  rooms: Room[];
  keys: KeyAsset[];
  schedule: ScheduleSlot[];
  defects: DefectReport[];
  notifications: NotificationItem[];
  auditLogs: AuditLogEntry[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const STORE_PATH = path.resolve(DATA_DIR, 'roomflow-store.json');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function toPublicUser(user: StoredUserRecord): UserProfile {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    telegramHandle: user.telegramHandle,
    role: user.role,
    department: user.department,
    institutionIds: [...user.institutionIds],
    active: user.active,
    telegramLinked: Boolean(user.telegramChatId),
  };
}

function minutesAgoIso(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString();
}

function minutesFromNowIso(minutes: number): string {
  return new Date(Date.now() + minutes * 60_000).toISOString();
}

function createEmptyDatabase(): RoomFlowDatabase {
  const defaultPassHash = hashPassword('roomflow2026');

  const users: StoredUserRecord[] = [
    {
      id: 'usr-super',
      fullName: 'Администратор системы',
      email: 'admin@roomflow.edu',
      telegramHandle: '@admin_roomflow',
      role: 'super_admin',
      department: 'Администрация',
      institutionIds: [],
      active: true,
      passwordHash: defaultPassHash,
    },
  ];

  return {
    version: 2,
    institutions: [],
    users,
    rooms: [],
    keys: [],
    schedule: [],
    defects: [],
    notifications: [],
    auditLogs: [],
  };
}

export class RoomFlowStore {
  private db: RoomFlowDatabase;
  private notificationListener: ((notification: NotificationItem, recipient?: StoredUserRecord) => void) | null = null;

  constructor() {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    if (fs.existsSync(STORE_PATH)) {
      try {
        const raw = fs.readFileSync(STORE_PATH, 'utf8');
        const parsed = JSON.parse(raw) as RoomFlowDatabase;
        if (parsed && Array.isArray(parsed.institutions) && Array.isArray(parsed.users) && parsed.users.length > 0) {
          this.db = parsed;
        } else {
          this.db = createEmptyDatabase();
          this.persist();
        }
      } catch {
        this.db = createEmptyDatabase();
        this.persist();
      }
    } else {
      this.db = createEmptyDatabase();
      this.persist();
    }
  }

  private persist(): void {
    const tmpPath = `${STORE_PATH}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.db, null, 2), 'utf8');
    fs.renameSync(tmpPath, STORE_PATH);
  }

  getUploadsDir(): string {
    return UPLOADS_DIR;
  }

  getUsersRaw(): StoredUserRecord[] {
    return this.db.users;
  }

  setNotificationListener(
    listener: ((notification: NotificationItem, recipient?: StoredUserRecord) => void) | null,
  ): void {
    this.notificationListener = listener;
  }

  findUserById(userId: string): StoredUserRecord | undefined {
    return this.db.users.find((u) => u.id === userId && u.active);
  }

  findUserByEmail(email: string): StoredUserRecord | undefined {
    const normalized = email.trim().toLowerCase();
    return this.db.users.find((u) => u.email.toLowerCase() === normalized && u.active);
  }

  findOrLinkTelegramUser(
    telegramChatId: number,
    username?: string,
  ): StoredUserRecord | undefined {
    const byId = this.db.users.find((u) => u.active && u.telegramChatId === telegramChatId);
    if (byId) return byId;

    if (username) {
      const normalizedHandle = `@${username.replace(/^@/, '').trim().toLowerCase()}`;
      const byHandle = this.db.users.find(
        (u) => u.active && u.telegramHandle.trim().toLowerCase() === normalizedHandle,
      );
      if (byHandle) {
        byHandle.telegramChatId = telegramChatId;
        this.persist();
        return byHandle;
      }
    }
    return undefined;
  }

  linkTelegramAccount(userId: string, telegramChatId: number, username?: string): UserProfile {
    const target = this.findUserById(userId);
    if (!target) throw new Error('USER_NOT_FOUND');

    for (const u of this.db.users) {
      if (u.id !== target.id && u.telegramChatId === telegramChatId) {
        u.telegramChatId = null;
      }
    }

    target.telegramChatId = telegramChatId;
    if (username) {
      const clean = username.replace(/^@/, '').trim();
      if (clean) target.telegramHandle = `@${clean}`;
    }
    this.persist();
    return toPublicUser(target);
  }

  getBotSummaryForUser(user: StoredUserRecord) {
    const allowedIds = this.getAllowedInstitutionIds(user);
    const rooms = this.db.rooms.filter((r) => allowedIds.includes(r.institutionId));
    const keys = this.db.keys.filter((k) => allowedIds.includes(k.institutionId));
    const myKeys = keys.filter((k) => k.holderId === user.id && k.status !== 'available');
    const freeRooms = rooms.filter((r) => {
      const k = keys.find((item) => item.roomId === r.id);
      return r.status === 'active' && k?.status === 'available';
    });
    return { rooms, keys, myKeys, freeRooms };
  }

  getAllowedInstitutionIds(user: StoredUserRecord): string[] {
    if (user.role === 'super_admin') {
      return this.db.institutions.map((i) => i.id);
    }
    return user.institutionIds;
  }

  canAccessInstitution(user: StoredUserRecord, institutionId: string): boolean {
    if (user.role === 'super_admin') return true;
    return user.institutionIds.includes(institutionId);
  }

  getWorkspaceForUser(user: StoredUserRecord, requestedInstitutionId?: string) {
    const allowedIds = this.getAllowedInstitutionIds(user);
    const institutions = this.db.institutions.filter((i) => allowedIds.includes(i.id));

    let selectedInstitutionId = 'all';
    if (requestedInstitutionId && requestedInstitutionId !== 'all') {
      if (allowedIds.includes(requestedInstitutionId)) {
        selectedInstitutionId = requestedInstitutionId;
      } else if (institutions.length > 0) {
        selectedInstitutionId = institutions[0].id;
      }
    } else if (user.role !== 'super_admin' && institutions.length > 0) {
      selectedInstitutionId = institutions[0].id;
    }

    const filterInstIds =
      selectedInstitutionId === 'all' ? allowedIds : [selectedInstitutionId];

    const users = this.db.users
      .filter(
        (u) =>
          u.active &&
          (user.role === 'super_admin' ||
            u.role === 'super_admin' ||
            u.institutionIds.some((instId) => allowedIds.includes(instId))),
      )
      .map(toPublicUser);

    const rooms = this.db.rooms.filter((r) => filterInstIds.includes(r.institutionId));
    const keys = this.db.keys.filter((k) => filterInstIds.includes(k.institutionId));
    const schedule = this.db.schedule.filter((s) => filterInstIds.includes(s.institutionId));
    const defects = this.db.defects
      .filter((d) => filterInstIds.includes(d.institutionId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const notifications = this.db.notifications
      .filter((n) => {
        if (!allowedIds.includes(n.institutionId)) return false;
        if (user.role === 'teacher' || user.role === 'technician') {
          return n.recipientUserId === user.id || n.recipientUserId === null;
        }
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const auditLogs = this.db.auditLogs
      .filter((a) => filterInstIds.includes(a.institutionId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return {
      currentUser: toPublicUser(user),
      selectedInstitutionId,
      institutions,
      users,
      rooms,
      keys,
      schedule,
      defects,
      notifications,
      auditLogs,
    };
  }

  private addAudit(entry: Omit<AuditLogEntry, 'id' | 'createdAt'>): void {
    this.db.auditLogs.unshift({
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      createdAt: new Date().toISOString(),
      ...entry,
    });
  }

  private addNotification(entry: Omit<NotificationItem, 'id' | 'createdAt' | 'read'>): void {
    const item: NotificationItem = {
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      read: false,
      createdAt: new Date().toISOString(),
      ...entry,
    };
    this.db.notifications.unshift(item);
    if (this.notificationListener) {
      const recipient = item.recipientUserId ? this.findUserById(item.recipientUserId) : undefined;
      this.notificationListener(item, recipient);
    }
  }

  issueKey(
    actor: StoredUserRecord,
    keyId: string,
    holderId: string,
    expectedMinutes: number,
    note?: string,
  ): KeyAsset {
    const key = this.db.keys.find((k) => k.id === keyId);
    if (!key) throw new Error('KEY_NOT_FOUND');
    if (!this.canAccessInstitution(actor, key.institutionId)) {
      throw new Error('FORBIDDEN_INSTITUTION');
    }
    const holder = this.findUserById(holderId);
    if (!holder) throw new Error('HOLDER_NOT_FOUND');
    if (key.status !== 'available') {
      throw new Error('KEY_ALREADY_IN_USE');
    }

    if (actor.role === 'teacher' && actor.id !== holderId) {
      throw new Error('TEACHER_CAN_ONLY_TAKE_OWN');
    }

    const room = this.db.rooms.find((r) => r.id === key.roomId);
    key.status = 'issued';
    key.previousHolderId = key.holderId;
    key.holderId = holder.id;
    key.issuedAt = new Date().toISOString();
    key.expectedReturnAt = minutesFromNowIso(Math.max(15, Math.min(expectedMinutes || 90, 480)));
    key.lastNote = note?.trim() || `Выдан: ${holder.fullName}`;

    this.addAudit({
      institutionId: key.institutionId,
      action: 'key_issue',
      actorId: actor.id,
      targetUserId: holder.id,
      roomId: key.roomId,
      keyId: key.id,
      summary: `Выдан ключ ${key.code} (${room ? `каб. ${room.number}` : ''})`,
      details: `Держатель: ${holder.fullName}${note ? ` · ${note.trim()}` : ''}`,
    });

    this.persist();
    return key;
  }

  transferKey(
    actor: StoredUserRecord,
    keyId: string,
    toUserId: string,
    note?: string,
  ): KeyAsset {
    const key = this.db.keys.find((k) => k.id === keyId);
    if (!key) throw new Error('KEY_NOT_FOUND');
    if (!this.canAccessInstitution(actor, key.institutionId)) {
      throw new Error('FORBIDDEN_INSTITUTION');
    }
    if (key.status === 'available') {
      throw new Error('KEY_NOT_ISSUED');
    }
    if (actor.role === 'teacher' && key.holderId !== actor.id) {
      throw new Error('TEACHER_NOT_HOLDER');
    }
    const targetUser = this.findUserById(toUserId);
    if (!targetUser) throw new Error('TARGET_USER_NOT_FOUND');
    if (targetUser.id === key.holderId) {
      throw new Error('SAME_HOLDER');
    }

    const prevHolder = key.holderId ? this.findUserById(key.holderId) : undefined;
    const room = this.db.rooms.find((r) => r.id === key.roomId);

    key.previousHolderId = key.holderId;
    key.holderId = targetUser.id;
    key.status = 'transferred';
    key.lastNote =
      note?.trim() ||
      `Передан: ${prevHolder ? prevHolder.fullName : '—'} → ${targetUser.fullName}`;

    this.addAudit({
      institutionId: key.institutionId,
      action: 'key_transfer',
      actorId: actor.id,
      targetUserId: targetUser.id,
      roomId: key.roomId,
      keyId: key.id,
      summary: `Передача ключа ${key.code} (${room ? `каб. ${room.number}` : ''})`,
      details: `${prevHolder ? prevHolder.fullName : 'Прежний держатель'} → ${targetUser.fullName}${note ? ` · ${note.trim()}` : ''}`,
    });

    this.addNotification({
      institutionId: key.institutionId,
      recipientUserId: targetUser.id,
      senderUserId: actor.id,
      roomId: key.roomId,
      kind: 'key_handoff',
      title: `Вам передан ключ ${key.code}`,
      message: `${prevHolder ? prevHolder.fullName : actor.fullName} передал(а) вам ключ от кабинета ${room?.number ?? ''}.`,
    });

    this.persist();
    return key;
  }

  returnKey(actor: StoredUserRecord, keyId: string, note?: string): KeyAsset {
    const key = this.db.keys.find((k) => k.id === keyId);
    if (!key) throw new Error('KEY_NOT_FOUND');
    if (!this.canAccessInstitution(actor, key.institutionId)) {
      throw new Error('FORBIDDEN_INSTITUTION');
    }
    if (key.status === 'available') {
      throw new Error('KEY_ALREADY_AVAILABLE');
    }
    if (actor.role === 'teacher' && key.holderId !== actor.id) {
      throw new Error('TEACHER_NOT_HOLDER');
    }

    const prevHolder = key.holderId ? this.findUserById(key.holderId) : undefined;
    const room = this.db.rooms.find((r) => r.id === key.roomId);

    key.previousHolderId = key.holderId;
    key.holderId = null;
    key.status = 'available';
    key.issuedAt = null;
    key.expectedReturnAt = null;
    key.lastReturnedAt = new Date().toISOString();
    key.lastNote = note?.trim() || 'Возвращён на вахту';

    this.addAudit({
      institutionId: key.institutionId,
      action: 'key_return',
      actorId: actor.id,
      targetUserId: prevHolder?.id ?? null,
      roomId: key.roomId,
      keyId: key.id,
      summary: `Возвращён ключ ${key.code} (${room ? `каб. ${room.number}` : ''})`,
      details: `Сдал: ${prevHolder ? prevHolder.fullName : actor.fullName}${note ? ` · ${note.trim()}` : ''}`,
    });

    this.persist();
    return key;
  }

  flagKeyOverdue(actor: StoredUserRecord, keyId: string): KeyAsset {
    const key = this.db.keys.find((k) => k.id === keyId);
    if (!key) throw new Error('KEY_NOT_FOUND');
    if (!this.canAccessInstitution(actor, key.institutionId)) {
      throw new Error('FORBIDDEN_INSTITUTION');
    }
    if (key.status === 'available') {
      throw new Error('KEY_NOT_ISSUED');
    }
    key.status = 'overdue';
    const room = this.db.rooms.find((r) => r.id === key.roomId);
    const holder = key.holderId ? this.findUserById(key.holderId) : undefined;

    this.addAudit({
      institutionId: key.institutionId,
      action: 'key_overdue',
      actorId: actor.id,
      targetUserId: key.holderId,
      roomId: key.roomId,
      keyId: key.id,
      summary: `Ключ ${key.code} отмечен как просроченный`,
      details: `Кабинет ${room?.number ?? ''}, держатель: ${holder?.fullName ?? 'не указан'}`,
    });

    if (holder) {
      this.addNotification({
        institutionId: key.institutionId,
        recipientUserId: holder.id,
        senderUserId: actor.id,
        roomId: key.roomId,
        kind: 'overdue_key',
        title: `Просрочен возврат ключа ${key.code}`,
        message: `Пожалуйста, верните ключ от кабинета ${room?.number ?? ''} на вахту как можно скорее.`,
      });
    }

    this.persist();
    return key;
  }

  createRoom(
    actor: StoredUserRecord,
    payload: {
      institutionId: string;
      number: string;
      name: string;
      building: string;
      floor: number;
      capacity: number;
      type: Room['type'];
      responsibleTeacherId: string | null;
      equipmentSummary: string[];
    },
  ): { room: Room; key: KeyAsset } {
    if (!this.canAccessInstitution(actor, payload.institutionId)) {
      throw new Error('FORBIDDEN_INSTITUTION');
    }
    const inst = this.db.institutions.find((i) => i.id === payload.institutionId);
    if (!inst) throw new Error('INSTITUTION_NOT_FOUND');

    const roomId = `rm-${crypto.randomUUID().slice(0, 6)}`;
    const room: Room = {
      id: roomId,
      institutionId: payload.institutionId,
      number: payload.number.trim(),
      name: payload.name.trim(),
      building: payload.building.trim() || inst.building,
      floor: Math.max(1, Math.min(12, Number(payload.floor) || 1)),
      capacity: Math.max(1, Math.min(500, Number(payload.capacity) || 25)),
      type: payload.type,
      status: 'active',
      responsibleTeacherId: payload.responsibleTeacherId,
      equipmentSummary: payload.equipmentSummary.filter(Boolean),
    };

    const key: KeyAsset = {
      id: `key-${crypto.randomUUID().slice(0, 6)}`,
      institutionId: payload.institutionId,
      roomId,
      code: `К-${room.number}`,
      label: 'Основной ключ кабинета',
      status: 'available',
      holderId: null,
      previousHolderId: null,
      issuedAt: null,
      expectedReturnAt: null,
      lastReturnedAt: new Date().toISOString(),
      lastNote: 'Создан при добавлении кабинета',
    };

    this.db.rooms.push(room);
    this.db.keys.push(key);

    this.addAudit({
      institutionId: room.institutionId,
      action: 'room_update',
      actorId: actor.id,
      targetUserId: room.responsibleTeacherId,
      roomId: room.id,
      keyId: key.id,
      summary: `Добавлен кабинет ${room.number} (${room.name})`,
      details: `Выпущен ключ ${key.code}, корпус: ${room.building}, этаж ${room.floor}`,
    });

    this.persist();
    return { room, key };
  }

  updateRoom(
    actor: StoredUserRecord,
    roomId: string,
    patch: { status?: Room['status']; responsibleTeacherId?: string | null },
  ): Room {
    const room = this.db.rooms.find((r) => r.id === roomId);
    if (!room) throw new Error('ROOM_NOT_FOUND');
    if (!this.canAccessInstitution(actor, room.institutionId)) {
      throw new Error('FORBIDDEN_INSTITUTION');
    }
    if (patch.status) {
      room.status = patch.status;
    }
    if (patch.responsibleTeacherId !== undefined && actor.role !== 'technician') {
      room.responsibleTeacherId = patch.responsibleTeacherId;
    }

    this.addAudit({
      institutionId: room.institutionId,
      action: 'room_update',
      actorId: actor.id,
      targetUserId: room.responsibleTeacherId,
      roomId: room.id,
      keyId: null,
      summary: `Обновлён статус кабинета ${room.number}`,
      details: `Эксплуатация: ${room.status === 'active' ? 'Активен' : 'На ремонте'}`,
    });

    this.persist();
    return room;
  }

  createScheduleSlot(
    actor: StoredUserRecord,
    payload: {
      institutionId: string;
      roomId: string;
      teacherId: string;
      startTime: string;
      endTime: string;
      subject: string;
      groupName: string;
      slotState: ScheduleSlot['slotState'];
    },
  ): ScheduleSlot {
    if (!this.canAccessInstitution(actor, payload.institutionId)) {
      throw new Error('FORBIDDEN_INSTITUTION');
    }
    const room = this.db.rooms.find(
      (r) => r.id === payload.roomId && r.institutionId === payload.institutionId,
    );
    if (!room) throw new Error('ROOM_NOT_FOUND');
    const teacher = this.findUserById(payload.teacherId);
    if (!teacher) throw new Error('TEACHER_NOT_FOUND');

    const slot: ScheduleSlot = {
      id: `sch-${crypto.randomUUID().slice(0, 6)}`,
      institutionId: payload.institutionId,
      roomId: room.id,
      teacherId: teacher.id,
      dateLabel: 'Сегодня',
      startTime: payload.startTime,
      endTime: payload.endTime,
      subject: payload.subject.trim(),
      groupName: payload.groupName.trim(),
      slotState: payload.slotState,
    };

    this.db.schedule.push(slot);
    this.addAudit({
      institutionId: slot.institutionId,
      action: 'schedule_change',
      actorId: actor.id,
      targetUserId: teacher.id,
      roomId: room.id,
      keyId: null,
      summary: `Добавлено занятие в каб. ${room.number} (${slot.startTime}–${slot.endTime})`,
      details: `${slot.subject} · группа ${slot.groupName} · ${teacher.fullName}`,
    });

    this.persist();
    return slot;
  }

  updateScheduleSlot(
    actor: StoredUserRecord,
    slotId: string,
    patch: {
      roomId?: string;
      startTime?: string;
      endTime?: string;
      slotState?: ScheduleSlot['slotState'];
    },
  ): ScheduleSlot {
    const slot = this.db.schedule.find((s) => s.id === slotId);
    if (!slot) throw new Error('SLOT_NOT_FOUND');
    if (!this.canAccessInstitution(actor, slot.institutionId)) {
      throw new Error('FORBIDDEN_INSTITUTION');
    }

    const previousRoom = this.db.rooms.find((r) => r.id === slot.roomId);
    let targetRoom = previousRoom;

    if (patch.roomId && patch.roomId !== slot.roomId) {
      targetRoom = this.db.rooms.find((r) => r.id === patch.roomId);
      if (!targetRoom) throw new Error('ROOM_NOT_FOUND');
      if (!this.canAccessInstitution(actor, targetRoom.institutionId)) {
        throw new Error('FORBIDDEN_INSTITUTION');
      }
      slot.roomId = targetRoom.id;
      slot.institutionId = targetRoom.institutionId;
    }

    if (patch.startTime) slot.startTime = patch.startTime;
    if (patch.endTime) slot.endTime = patch.endTime;
    if (patch.slotState) slot.slotState = patch.slotState;

    const teacher = this.findUserById(slot.teacherId);
    this.addAudit({
      institutionId: slot.institutionId,
      action: 'schedule_change',
      actorId: actor.id,
      targetUserId: slot.teacherId,
      roomId: slot.roomId,
      keyId: null,
      summary:
        previousRoom && targetRoom && previousRoom.id !== targetRoom.id
          ? `Перенос занятия: каб. ${previousRoom.number} → каб. ${targetRoom.number}`
          : `Обновлён слот расписания (${slot.startTime}–${slot.endTime})`,
      details: `${slot.subject} · группа ${slot.groupName}${teacher ? ` · ${teacher.fullName}` : ''}`,
    });

    this.persist();
    return slot;
  }

  deleteScheduleSlot(actor: StoredUserRecord, slotId: string): void {
    const idx = this.db.schedule.findIndex((s) => s.id === slotId);
    if (idx === -1) throw new Error('SLOT_NOT_FOUND');
    const slot = this.db.schedule[idx];
    if (!this.canAccessInstitution(actor, slot.institutionId)) {
      throw new Error('FORBIDDEN_INSTITUTION');
    }
    this.db.schedule.splice(idx, 1);

    this.addAudit({
      institutionId: slot.institutionId,
      action: 'schedule_change',
      actorId: actor.id,
      targetUserId: slot.teacherId,
      roomId: slot.roomId,
      keyId: null,
      summary: `Удалён слот расписания (${slot.startTime}–${slot.endTime})`,
      details: slot.subject,
    });

    this.persist();
  }

  createDefect(
    actor: StoredUserRecord,
    payload: {
      roomId: string;
      category: DefectCategory;
      priority: DefectPriority;
      description: string;
      photoUrl: string | null;
    },
  ): DefectReport {
    const room = this.db.rooms.find((r) => r.id === payload.roomId);
    if (!room) throw new Error('ROOM_NOT_FOUND');
    if (!this.canAccessInstitution(actor, room.institutionId)) {
      throw new Error('FORBIDDEN_INSTITUTION');
    }

    const tech = this.db.users.find(
      (u) => u.role === 'technician' && u.institutionIds.includes(room.institutionId),
    );
    const now = new Date().toISOString();

    const defect: DefectReport = {
      id: `def-${crypto.randomUUID().slice(0, 6)}`,
      institutionId: room.institutionId,
      roomId: room.id,
      reporterId: actor.id,
      assigneeId: tech?.id ?? null,
      category: payload.category,
      priority: payload.priority,
      description: payload.description.trim(),
      photoUrl: payload.photoUrl,
      status: 'open',
      resolutionNote: null,
      createdAt: now,
      updatedAt: now,
    };

    this.db.defects.unshift(defect);

    if (payload.priority === 'critical' && payload.category === 'Замок / Дверь') {
      room.status = 'maintenance';
    }

    this.addAudit({
      institutionId: room.institutionId,
      action: 'defect_create',
      actorId: actor.id,
      targetUserId: tech?.id ?? null,
      roomId: room.id,
      keyId: null,
      summary: `Заявка о неисправности в каб. ${room.number}: ${defect.category}`,
      details: `${defect.description.slice(0, 90)}${defect.photoUrl ? ' (с фото)' : ''}`,
    });

    if (tech) {
      this.addNotification({
        institutionId: room.institutionId,
        recipientUserId: tech.id,
        senderUserId: actor.id,
        roomId: room.id,
        kind: 'defect_alert',
        title: `Новая поломка в каб. ${room.number}: ${defect.category}`,
        message: `${actor.fullName}: ${defect.description.slice(0, 110)}`,
      });
    }

    this.persist();
    return defect;
  }

  updateDefect(
    actor: StoredUserRecord,
    defectId: string,
    patch: { status: DefectStatus; resolutionNote?: string | null },
  ): DefectReport {
    const defect = this.db.defects.find((d) => d.id === defectId);
    if (!defect) throw new Error('DEFECT_NOT_FOUND');
    if (!this.canAccessInstitution(actor, defect.institutionId)) {
      throw new Error('FORBIDDEN_INSTITUTION');
    }

    defect.status = patch.status;
    defect.assigneeId = actor.role === 'technician' ? actor.id : defect.assigneeId;
    if (patch.resolutionNote !== undefined) {
      defect.resolutionNote = patch.resolutionNote?.trim() || null;
    }
    defect.updatedAt = new Date().toISOString();

    const room = this.db.rooms.find((r) => r.id === defect.roomId);
    if (patch.status === 'resolved' && room && room.status === 'maintenance') {
      const otherCriticalOpen = this.db.defects.some(
        (d) =>
          d.id !== defect.id &&
          d.roomId === room.id &&
          d.status !== 'resolved' &&
          d.priority === 'critical',
      );
      if (!otherCriticalOpen) {
        room.status = 'active';
      }
    }

    const statusLabel =
      patch.status === 'open'
        ? 'Открыта'
        : patch.status === 'in_progress'
          ? 'В работе'
          : 'Устранена';

    this.addAudit({
      institutionId: defect.institutionId,
      action: 'defect_update',
      actorId: actor.id,
      targetUserId: defect.reporterId,
      roomId: defect.roomId,
      keyId: null,
      summary: `Обновлена заявка в каб. ${room?.number ?? ''}: ${statusLabel}`,
      details: defect.resolutionNote || defect.category,
    });

    this.persist();
    return defect;
  }

  sendReminder(
    actor: StoredUserRecord,
    payload: {
      institutionId: string;
      recipientUserId: string;
      roomId?: string | null;
      title: string;
      message: string;
    },
  ): NotificationItem {
    if (!this.canAccessInstitution(actor, payload.institutionId)) {
      throw new Error('FORBIDDEN_INSTITUTION');
    }
    const target = this.findUserById(payload.recipientUserId);
    if (!target) throw new Error('RECIPIENT_NOT_FOUND');

    const notification: NotificationItem = {
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      institutionId: payload.institutionId,
      recipientUserId: target.id,
      senderUserId: actor.id,
      roomId: payload.roomId ?? null,
      kind: 'schedule_reminder',
      title: payload.title.trim(),
      message: payload.message.trim(),
      read: false,
      createdAt: new Date().toISOString(),
    };
    this.db.notifications.unshift(notification);
    if (this.notificationListener) {
      this.notificationListener(notification, target);
    }

    this.addAudit({
      institutionId: payload.institutionId,
      action: 'reminder_sent',
      actorId: actor.id,
      targetUserId: target.id,
      roomId: payload.roomId ?? null,
      keyId: null,
      summary: `Напоминание для ${target.fullName}`,
      details: `${notification.title}: ${notification.message}`,
    });

    this.persist();
    return notification;
  }

  markNotificationRead(actor: StoredUserRecord, notificationId: string): void {
    const item = this.db.notifications.find((n) => n.id === notificationId);
    if (!item) throw new Error('NOTIFICATION_NOT_FOUND');
    if (!this.canAccessInstitution(actor, item.institutionId)) {
      throw new Error('FORBIDDEN_INSTITUTION');
    }
    item.read = true;
    this.persist();
  }

  markAllNotificationsRead(actor: StoredUserRecord): void {
    const allowed = this.getAllowedInstitutionIds(actor);
    for (const item of this.db.notifications) {
      if (!allowed.includes(item.institutionId)) continue;
      if (actor.role === 'teacher' || actor.role === 'technician') {
        if (item.recipientUserId === actor.id || item.recipientUserId === null) {
          item.read = true;
        }
      } else {
        item.read = true;
      }
    }
    this.persist();
  }

  createInstitution(
    actor: StoredUserRecord,
    payload: { name: string; shortName: string; address: string; building: string; floorsCount: number },
  ): Institution {
    const inst: Institution = {
      id: `inst-${crypto.randomUUID().slice(0, 6)}`,
      name: payload.name.trim(),
      shortName: payload.shortName.trim(),
      address: payload.address.trim(),
      building: payload.building.trim(),
      floorsCount: Math.max(1, Math.min(20, Number(payload.floorsCount) || 2)),
      createdAt: new Date().toISOString(),
    };
    this.db.institutions.push(inst);

    this.addAudit({
      institutionId: inst.id,
      action: 'institution_create',
      actorId: actor.id,
      targetUserId: null,
      roomId: null,
      keyId: null,
      summary: `Подключено учреждение «${inst.name}»`,
      details: `${inst.building} · ${inst.address}`,
    });

    this.persist();
    return inst;
  }

  createUser(
    actor: StoredUserRecord,
    payload: {
      fullName: string;
      email: string;
      telegramHandle: string;
      role: UserRole;
      department: string;
      institutionIds: string[];
      password?: string;
    },
  ): UserProfile {
    const normalizedEmail = payload.email.trim().toLowerCase();
    if (this.db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
      throw new Error('EMAIL_ALREADY_EXISTS');
    }
    const handle = payload.telegramHandle.trim();
    const formattedHandle = handle.startsWith('@') ? handle : `@${handle}`;
    const validInstIds = payload.institutionIds.filter((id) =>
      this.db.institutions.some((i) => i.id === id),
    );
    const assignedInstIds =
      payload.role === 'super_admin'
        ? this.db.institutions.map((i) => i.id)
        : validInstIds.length > 0
          ? validInstIds
          : this.db.institutions.slice(0, 1).map((i) => i.id);

    const newUser: StoredUserRecord = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      fullName: payload.fullName.trim(),
      email: normalizedEmail,
      telegramHandle: formattedHandle,
      role: payload.role,
      department: payload.department.trim() || 'Учебный отдел',
      institutionIds: assignedInstIds,
      active: true,
      passwordHash: hashPassword(payload.password?.trim() || 'roomflow2026'),
    };
    this.db.users.push(newUser);

    const instId = assignedInstIds[0] || this.db.institutions[0]?.id || 'system';
    this.addAudit({
      institutionId: instId,
      action: 'role_change',
      actorId: actor.id,
      targetUserId: newUser.id,
      roomId: null,
      keyId: null,
      summary: `Добавлен сотрудник: ${newUser.fullName}`,
      details: `Роль: ${newUser.role}, ${newUser.department}`,
    });

    this.persist();
    return toPublicUser(newUser);
  }

  deleteUser(actor: StoredUserRecord, userId: string): void {
    if (actor.id === userId) {
      throw new Error('CANNOT_DELETE_SELF');
    }
    const idx = this.db.users.findIndex((u) => u.id === userId);
    if (idx === -1) throw new Error('USER_NOT_FOUND');
    const [removed] = this.db.users.splice(idx, 1);

    const instId = removed.institutionIds[0] || this.db.institutions[0]?.id || 'system';
    this.addAudit({
      institutionId: instId,
      action: 'role_change',
      actorId: actor.id,
      targetUserId: null,
      roomId: null,
      keyId: null,
      summary: `Удалён профиль сотрудника: ${removed.fullName}`,
      details: removed.email,
    });
    this.persist();
  }

  updateUserRole(
    actor: StoredUserRecord,
    userId: string,
    patch: { role?: UserRole; institutionIds?: string[] },
  ): UserProfile {
    const target = this.db.users.find((u) => u.id === userId);
    if (!target) throw new Error('USER_NOT_FOUND');
    if (patch.role) {
      target.role = patch.role;
    }
    if (patch.institutionIds) {
      target.institutionIds = patch.institutionIds;
    }

    const instId = target.institutionIds[0] || this.db.institutions[0]?.id || 'system';
    this.addAudit({
      institutionId: instId,
      action: 'role_change',
      actorId: actor.id,
      targetUserId: target.id,
      roomId: null,
      keyId: null,
      summary: `Изменены права пользователя ${target.fullName}`,
      details: `Роль: ${target.role}, корпусов: ${target.institutionIds.length}`,
    });

    this.persist();
    return toPublicUser(target);
  }

  resetToEmpty(actor: StoredUserRecord): void {
    const fresh = createEmptyDatabase();
    fresh.users = [
      {
        ...actor,
        institutionIds: [],
      },
    ];
    this.db = fresh;
    this.persist();
  }

  getAuditLogsForCsv(user: StoredUserRecord, requestedInstitutionId?: string): AuditLogEntry[] {
    const allowedIds = this.getAllowedInstitutionIds(user);
    const filterIds =
      requestedInstitutionId &&
      requestedInstitutionId !== 'all' &&
      allowedIds.includes(requestedInstitutionId)
        ? [requestedInstitutionId]
        : allowedIds;

    return this.db.auditLogs
      .filter((a) => filterIds.includes(a.institutionId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
}

export const roomFlowStore = new RoomFlowStore();
