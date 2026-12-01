import 'dotenv/config';
import { spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import {
  roomFlowStore,
  toPublicUser,
  verifyPassword,
  type StoredUserRecord,
} from './src/server/store.ts';
import type {
  DefectCategory,
  DefectPriority,
  DefectStatus,
  RoomType,
  TelegramBotStatus,
  UserRole,
} from './src/types/roomflow.ts';

const PORT = Number(process.env.PORT) || 3000;
const BOT_PORT = Number(process.env.BOT_PORT) || 8787;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const BOT_INTERNAL_SECRET =
  process.env.BOT_INTERNAL_SECRET || crypto.randomBytes(32).toString('hex');
const DEMO_SWITCH_ENABLED = process.env.DISABLE_DEMO_SWITCH !== 'true';

let pythonBotProcess: ChildProcess | null = null;
let serverShuttingDown = false;

function startPythonBotProcess(): void {
  if (serverShuttingDown || pythonBotProcess) return;
  const scriptPath = path.resolve(process.cwd(), 'bot', 'telegram_bot.py');
  const child = spawn('python3', ['-u', scriptPath], {
    env: {
      ...process.env,
      PORT: String(PORT),
      BOT_PORT: String(BOT_PORT),
      EXPRESS_INTERNAL_URL: `http://127.0.0.1:${PORT}`,
      BOT_INTERNAL_SECRET,
      PYTHONUNBUFFERED: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  pythonBotProcess = child;

  child.stdout?.on('data', (chunk: Buffer) => {
    const line = chunk.toString('utf8').trim();
    if (line) console.log(`[python-bot] ${line}`);
  });
  child.stderr?.on('data', (chunk: Buffer) => {
    const line = chunk.toString('utf8').trim();
    if (line) console.error(`[python-bot] ${line}`);
  });
  child.on('exit', (code) => {
    pythonBotProcess = null;
    if (!serverShuttingDown) {
      console.error(`[python-bot] exited with code ${code ?? 'unknown'}, restarting in 1.5s...`);
      setTimeout(() => startPythonBotProcess(), 1500);
    }
  });
}

function stopPythonBotProcess(): void {
  serverShuttingDown = true;
  if (pythonBotProcess && !pythonBotProcess.killed) {
    pythonBotProcess.kill('SIGTERM');
  }
}

process.on('SIGINT', () => {
  stopPythonBotProcess();
  process.exit(0);
});
process.on('SIGTERM', () => {
  stopPythonBotProcess();
  process.exit(0);
});
process.on('exit', () => {
  stopPythonBotProcess();
});

async function callPythonBot<T>(
  endpoint: string,
  method: 'GET' | 'POST' = 'GET',
  body?: Record<string, unknown>,
): Promise<{ status: number; data: T }> {
  const maxAttempts = 6;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const res = await fetch(`http://127.0.0.1:${BOT_PORT}${endpoint}`, {
        method,
        headers: {
          'X-Internal-Secret': BOT_INTERNAL_SECRET,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = (await res.json()) as T;
      return { status: res.status, data };
    } catch (err) {
      if (attempt < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, 250));
        continue;
      }
      throw err;
    }
  }
  throw new Error('Python bot service unavailable');
}

function requireInternalBotSecret(req: Request, res: Response, next: NextFunction): void {
  const provided = req.header('x-internal-secret') || '';
  const providedBuf = Buffer.from(provided, 'utf8');
  const expectedBuf = Buffer.from(BOT_INTERNAL_SECRET, 'utf8');
  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  next();
}

interface TokenPayload {
  userId: string;
  exp: number;
}

function signSessionToken(userId: string): string {
  const payload: TokenPayload = {
    userId,
    exp: Date.now() + 1000 * 60 * 60 * 12,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!payload.userId || typeof payload.exp !== 'number' || payload.exp < Date.now()) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

interface AuthedRequest extends Request {
  authUser?: StoredUserRecord;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Требуется авторизация' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Сессия недействительна или истекла' });
    return;
  }
  const user = roomFlowStore.findUserById(payload.userId);
  if (!user) {
    res.status(401).json({ error: 'Пользователь не найден или отключён' });
    return;
  }
  req.authUser = user;
  next();
}

function requireRoles(roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser || !roles.includes(req.authUser.role)) {
      res.status(403).json({ error: 'Недостаточно прав для выполнения операции' });
      return;
    }
    next();
  };
}

function saveValidatedPhoto(photoDataUrl: unknown): string | null {
  if (!photoDataUrl) return null;
  if (typeof photoDataUrl !== 'string') {
    throw new Error('INVALID_PHOTO_FORMAT');
  }
  const match = photoDataUrl.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    throw new Error('INVALID_PHOTO_FORMAT');
  }
  const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > 4 * 1024 * 1024) {
    throw new Error('PHOTO_TOO_LARGE');
  }

  const uploadsDir = roomFlowStore.getUploadsDir();
  const safeFilename = `${crypto.randomUUID()}.${ext}`;
  const targetPath = path.resolve(uploadsDir, safeFilename);
  if (!targetPath.startsWith(uploadsDir + path.sep)) {
    throw new Error('INVALID_PHOTO_PATH');
  }

  fs.writeFileSync(targetPath, buffer);
  return `/api/uploads/${safeFilename}`;
}

function escapeCsvCell(value: string): string {
  const sanitized = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${sanitized.replace(/"/g, '""')}"`;
}

function mapStoreError(err: unknown): { status: number; message: string } {
  const code = err instanceof Error ? err.message : 'UNKNOWN_ERROR';
  switch (code) {
    case 'FORBIDDEN_INSTITUTION':
    case 'TEACHER_CAN_ONLY_TAKE_OWN':
    case 'TEACHER_NOT_HOLDER':
      return { status: 403, message: 'Доступ ограничен правами вашей роли или учреждения' };
    case 'KEY_NOT_FOUND':
    case 'ROOM_NOT_FOUND':
    case 'HOLDER_NOT_FOUND':
    case 'TARGET_USER_NOT_FOUND':
    case 'TEACHER_NOT_FOUND':
    case 'DEFECT_NOT_FOUND':
    case 'NOTIFICATION_NOT_FOUND':
    case 'SLOT_NOT_FOUND':
    case 'INSTITUTION_NOT_FOUND':
    case 'USER_NOT_FOUND':
    case 'RECIPIENT_NOT_FOUND':
      return { status: 404, message: 'Запрашиваемая запись не найдена' };
    case 'KEY_ALREADY_IN_USE':
      return { status: 409, message: 'Ключ уже выдан другому сотруднику' };
    case 'KEY_NOT_ISSUED':
    case 'KEY_ALREADY_AVAILABLE':
      return { status: 409, message: 'Ключ уже находится на вахте' };
    case 'SAME_HOLDER':
      return { status: 400, message: 'Нельзя передать ключ текущему держателю' };
    case 'EMAIL_ALREADY_EXISTS':
      return { status: 409, message: 'Сотрудник с таким email уже существует' };
    case 'CANNOT_DELETE_SELF':
      return { status: 400, message: 'Нельзя удалить текущую активную учётную запись' };
    case 'INVALID_PHOTO_FORMAT':
      return { status: 400, message: 'Поддерживаются только изображения JPEG, PNG или WebP' };
    case 'PHOTO_TOO_LARGE':
      return { status: 400, message: 'Размер фотографии не должен превышать 4 МБ' };
    default:
      return { status: 500, message: 'Внутренняя ошибка сервера при обработке операции' };
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  // Auth endpoints
  app.post('/api/auth/bootstrap-session', (_req, res) => {
    if (!DEMO_SWITCH_ENABLED) {
      res.status(403).json({ error: 'Автоматическая демо-сессия отключена' });
      return;
    }
    const defaultUser =
      roomFlowStore.findUserById('usr-super') || roomFlowStore.getUsersRaw()[0];
    if (!defaultUser) {
      res.status(500).json({ error: 'Пользователи не инициализированы' });
      return;
    }
    res.json({
      token: signSessionToken(defaultUser.id),
      user: toPublicUser(defaultUser),
      demoSwitchEnabled: DEMO_SWITCH_ENABLED,
    });
  });

  app.get('/api/auth/profiles', (_req, res) => {
    if (!DEMO_SWITCH_ENABLED) {
      res.status(403).json({ error: 'Список профилей отключён' });
      return;
    }
    res.json({
      profiles: roomFlowStore.getUsersRaw().map(toPublicUser),
    });
  });

  app.post('/api/auth/switch-profile', (req, res) => {
    if (!DEMO_SWITCH_ENABLED) {
      res.status(403).json({ error: 'Переключение профилей отключено в конфигурации' });
      return;
    }
    const userId = typeof req.body?.userId === 'string' ? req.body.userId : '';
    const user = roomFlowStore.findUserById(userId);
    if (!user) {
      res.status(404).json({ error: 'Профиль пользователя не найден' });
      return;
    }
    res.json({
      token: signSessionToken(user.id),
      user: toPublicUser(user),
      demoSwitchEnabled: DEMO_SWITCH_ENABLED,
    });
  });

  app.post('/api/auth/login', async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const telegramInitData =
      typeof req.body?.telegramInitData === 'string' ? req.body.telegramInitData : '';
    if (!email || !password) {
      res.status(400).json({ error: 'Укажите email и пароль' });
      return;
    }
    const user = roomFlowStore.findUserByEmail(email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Неверный email или пароль' });
      return;
    }

    let publicUser = toPublicUser(user);
    if (telegramInitData) {
      try {
        const verified = await callPythonBot<{
          valid: boolean;
          user: { id: number; username?: string } | null;
        }>('/verify-init-data', 'POST', { initData: telegramInitData });
        if (verified.data.valid && verified.data.user) {
          publicUser = roomFlowStore.linkTelegramAccount(
            user.id,
            verified.data.user.id,
            verified.data.user.username,
          );
        }
      } catch {
        // Python bot unavailable during login
      }
    }

    res.json({
      token: signSessionToken(user.id),
      user: publicUser,
      demoSwitchEnabled: DEMO_SWITCH_ENABLED,
    });
  });

  app.post('/api/auth/telegram-webapp', async (req, res) => {
    const initData = typeof req.body?.initData === 'string' ? req.body.initData : '';
    if (!initData) {
      res.status(400).json({ error: 'Отсутствуют данные Telegram WebApp' });
      return;
    }
    let tgUser: { id: number; username?: string } | null = null;
    try {
      const verified = await callPythonBot<{
        valid: boolean;
        user: { id: number; username?: string } | null;
      }>('/verify-init-data', 'POST', { initData });
      if (verified.data.valid && verified.data.user) {
        tgUser = verified.data.user;
      }
    } catch {
      tgUser = null;
    }

    if (!tgUser) {
      res.status(401).json({
        error: 'Не удалось проверить подпись Telegram Mini App. Убедитесь, что бот подключён.',
      });
      return;
    }
    const user = roomFlowStore.findOrLinkTelegramUser(tgUser.id, tgUser.username);
    if (!user) {
      res.status(404).json({
        error: 'Профиль Telegram не привязан к учётной записи сотрудника',
        needsBinding: true,
        telegramUsername: tgUser.username ? `@${tgUser.username}` : null,
      });
      return;
    }
    res.json({
      token: signSessionToken(user.id),
      user: toPublicUser(user),
      demoSwitchEnabled: DEMO_SWITCH_ENABLED,
    });
  });

  // Safe image serving for uploaded defect photos
  app.get('/api/uploads/:filename', (req, res) => {
    const filename = req.params.filename;
    if (!/^[a-f0-9-]+\.(jpg|png|webp)$/.test(filename)) {
      res.status(400).json({ error: 'Некорректное имя файла' });
      return;
    }
    const uploadsDir = roomFlowStore.getUploadsDir();
    const targetPath = path.resolve(uploadsDir, filename);
    if (!targetPath.startsWith(uploadsDir + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'Изображение не найдено' });
      return;
    }
    res.sendFile(targetPath);
  });

  // Workspace snapshot
  app.get('/api/workspace', requireAuth, (req: AuthedRequest, res) => {
    const instParam =
      typeof req.query.institutionId === 'string' ? req.query.institutionId : undefined;
    const snapshot = roomFlowStore.getWorkspaceForUser(req.authUser!, instParam);
    res.json({
      ...snapshot,
      demoSwitchEnabled: DEMO_SWITCH_ENABLED,
    });
  });

  // Key lifecycle routes
  app.post(
    '/api/keys/:keyId/issue',
    requireAuth,
    requireRoles(['super_admin', 'admin', 'teacher']),
    (req: AuthedRequest, res) => {
      try {
        const holderId =
          typeof req.body?.holderId === 'string' ? req.body.holderId : req.authUser!.id;
        const expectedMinutes = Number(req.body?.expectedMinutes) || 90;
        const note = typeof req.body?.note === 'string' ? req.body.note : undefined;
        const key = roomFlowStore.issueKey(
          req.authUser!,
          String(req.params.keyId),
          holderId,
          expectedMinutes,
          note,
        );
        res.json({ key });
      } catch (err) {
        const mapped = mapStoreError(err);
        res.status(mapped.status).json({ error: mapped.message });
      }
    },
  );

  app.post(
    '/api/keys/:keyId/transfer',
    requireAuth,
    requireRoles(['super_admin', 'admin', 'teacher']),
    (req: AuthedRequest, res) => {
      try {
        const toUserId = typeof req.body?.toUserId === 'string' ? req.body.toUserId : '';
        if (!toUserId) {
          res.status(400).json({ error: 'Укажите принимающего преподавателя' });
          return;
        }
        const note = typeof req.body?.note === 'string' ? req.body.note : undefined;
        const key = roomFlowStore.transferKey(
          req.authUser!,
          String(req.params.keyId),
          toUserId,
          note,
        );
        res.json({ key });
      } catch (err) {
        const mapped = mapStoreError(err);
        res.status(mapped.status).json({ error: mapped.message });
      }
    },
  );

  app.post(
    '/api/keys/:keyId/return',
    requireAuth,
    requireRoles(['super_admin', 'admin', 'teacher']),
    (req: AuthedRequest, res) => {
      try {
        const note = typeof req.body?.note === 'string' ? req.body.note : undefined;
        const key = roomFlowStore.returnKey(req.authUser!, String(req.params.keyId), note);
        res.json({ key });
      } catch (err) {
        const mapped = mapStoreError(err);
        res.status(mapped.status).json({ error: mapped.message });
      }
    },
  );

  app.post(
    '/api/keys/:keyId/flag-overdue',
    requireAuth,
    requireRoles(['super_admin', 'admin']),
    (req: AuthedRequest, res) => {
      try {
        const key = roomFlowStore.flagKeyOverdue(req.authUser!, String(req.params.keyId));
        res.json({ key });
      } catch (err) {
        const mapped = mapStoreError(err);
        res.status(mapped.status).json({ error: mapped.message });
      }
    },
  );

  // Rooms
  app.post(
    '/api/rooms',
    requireAuth,
    requireRoles(['super_admin', 'admin']),
    (req: AuthedRequest, res) => {
      try {
        const institutionId =
          typeof req.body?.institutionId === 'string' ? req.body.institutionId : '';
        const number = typeof req.body?.number === 'string' ? req.body.number.trim() : '';
        const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
        if (!institutionId || !number || !name) {
          res.status(400).json({ error: 'Заполните учреждение, номер и название кабинета' });
          return;
        }
        const allowedTypes: RoomType[] = [
          'Лекционная',
          'Компьютерный класс',
          'Лаборатория',
          'Учебный класс',
          'Мастерская',
        ];
        const type: RoomType = allowedTypes.includes(req.body?.type)
          ? req.body.type
          : 'Учебный класс';
        const equipmentSummary = Array.isArray(req.body?.equipmentSummary)
          ? req.body.equipmentSummary.filter((s: unknown): s is string => typeof s === 'string')
          : [];

        const created = roomFlowStore.createRoom(req.authUser!, {
          institutionId,
          number,
          name,
          building: typeof req.body?.building === 'string' ? req.body.building : '',
          floor: Number(req.body?.floor) || 1,
          capacity: Number(req.body?.capacity) || 25,
          type,
          responsibleTeacherId:
            typeof req.body?.responsibleTeacherId === 'string' && req.body.responsibleTeacherId
              ? req.body.responsibleTeacherId
              : null,
          equipmentSummary,
        });
        res.status(201).json(created);
      } catch (err) {
        const mapped = mapStoreError(err);
        res.status(mapped.status).json({ error: mapped.message });
      }
    },
  );

  app.patch(
    '/api/rooms/:roomId',
    requireAuth,
    requireRoles(['super_admin', 'admin', 'technician']),
    (req: AuthedRequest, res) => {
      try {
        const status =
          req.body?.status === 'active' || req.body?.status === 'maintenance'
            ? req.body.status
            : undefined;
        const responsibleTeacherId =
          req.body?.responsibleTeacherId === null ||
          typeof req.body?.responsibleTeacherId === 'string'
            ? req.body.responsibleTeacherId
            : undefined;

        const room = roomFlowStore.updateRoom(req.authUser!, String(req.params.roomId), {
          status,
          responsibleTeacherId,
        });
        res.json({ room });
      } catch (err) {
        const mapped = mapStoreError(err);
        res.status(mapped.status).json({ error: mapped.message });
      }
    },
  );

  // Schedule
  app.post(
    '/api/schedule',
    requireAuth,
    requireRoles(['super_admin', 'admin']),
    (req: AuthedRequest, res) => {
      try {
        const institutionId =
          typeof req.body?.institutionId === 'string' ? req.body.institutionId : '';
        const roomId = typeof req.body?.roomId === 'string' ? req.body.roomId : '';
        const teacherId = typeof req.body?.teacherId === 'string' ? req.body.teacherId : '';
        const startTime = typeof req.body?.startTime === 'string' ? req.body.startTime : '';
        const endTime = typeof req.body?.endTime === 'string' ? req.body.endTime : '';
        const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
        const groupName = typeof req.body?.groupName === 'string' ? req.body.groupName.trim() : '';

        if (!institutionId || !roomId || !teacherId || !startTime || !endTime || !subject) {
          res.status(400).json({ error: 'Заполните обязательные поля расписания' });
          return;
        }
        const slotState =
          req.body?.slotState === 'completed' ||
          req.body?.slotState === 'active' ||
          req.body?.slotState === 'upcoming'
            ? req.body.slotState
            : 'upcoming';

        const slot = roomFlowStore.createScheduleSlot(req.authUser!, {
          institutionId,
          roomId,
          teacherId,
          startTime,
          endTime,
          subject,
          groupName: groupName || 'Общая группа',
          slotState,
        });
        res.status(201).json({ slot });
      } catch (err) {
        const mapped = mapStoreError(err);
        res.status(mapped.status).json({ error: mapped.message });
      }
    },
  );

  app.patch(
    '/api/schedule/:slotId',
    requireAuth,
    requireRoles(['super_admin', 'admin']),
    (req: AuthedRequest, res) => {
      try {
        const roomId = typeof req.body?.roomId === 'string' ? req.body.roomId : undefined;
        const startTime =
          typeof req.body?.startTime === 'string' ? req.body.startTime : undefined;
        const endTime = typeof req.body?.endTime === 'string' ? req.body.endTime : undefined;
        const slotState =
          req.body?.slotState === 'completed' ||
          req.body?.slotState === 'active' ||
          req.body?.slotState === 'upcoming'
            ? req.body.slotState
            : undefined;

        if (!roomId && !startTime && !endTime && !slotState) {
          res.status(400).json({ error: 'Не указаны изменения для занятия' });
          return;
        }

        const slot = roomFlowStore.updateScheduleSlot(req.authUser!, String(req.params.slotId), {
          roomId,
          startTime,
          endTime,
          slotState,
        });
        res.json({ slot });
      } catch (err) {
        const mapped = mapStoreError(err);
        res.status(mapped.status).json({ error: mapped.message });
      }
    },
  );

  app.delete(
    '/api/schedule/:slotId',
    requireAuth,
    requireRoles(['super_admin', 'admin']),
    (req: AuthedRequest, res) => {
      try {
        roomFlowStore.deleteScheduleSlot(req.authUser!, String(req.params.slotId));
        res.json({ ok: true });
      } catch (err) {
        const mapped = mapStoreError(err);
        res.status(mapped.status).json({ error: mapped.message });
      }
    },
  );

  // Defects
  app.post('/api/defects', requireAuth, (req: AuthedRequest, res) => {
    try {
      const roomId = typeof req.body?.roomId === 'string' ? req.body.roomId : '';
      const description =
        typeof req.body?.description === 'string' ? req.body.description.trim() : '';
      if (!roomId || description.length < 5) {
        res.status(400).json({ error: 'Выберите кабинет и опишите неисправность (от 5 символов)' });
        return;
      }

      const categories: DefectCategory[] = [
        'Проектор',
        'Компьютер / ПК',
        'Интерактивная доска',
        'Замок / Дверь',
        'Кондиционер',
        'Электропитание',
        'Другое',
      ];
      const category: DefectCategory = categories.includes(req.body?.category)
        ? req.body.category
        : 'Другое';

      const priorities: DefectPriority[] = ['critical', 'high', 'medium', 'low'];
      const priority: DefectPriority = priorities.includes(req.body?.priority)
        ? req.body.priority
        : 'medium';

      const photoUrl = saveValidatedPhoto(req.body?.photoDataUrl);
      const defect = roomFlowStore.createDefect(req.authUser!, {
        roomId,
        category,
        priority,
        description,
        photoUrl,
      });
      res.status(201).json({ defect });
    } catch (err) {
      const mapped = mapStoreError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.patch(
    '/api/defects/:defectId',
    requireAuth,
    requireRoles(['super_admin', 'admin', 'technician']),
    (req: AuthedRequest, res) => {
      try {
        const statuses: DefectStatus[] = ['open', 'in_progress', 'resolved'];
        if (!statuses.includes(req.body?.status)) {
          res.status(400).json({ error: 'Укажите корректный статус заявки' });
          return;
        }
        const resolutionNote =
          typeof req.body?.resolutionNote === 'string' ? req.body.resolutionNote : undefined;

        const defect = roomFlowStore.updateDefect(req.authUser!, String(req.params.defectId), {
          status: req.body.status,
          resolutionNote,
        });
        res.json({ defect });
      } catch (err) {
        const mapped = mapStoreError(err);
        res.status(mapped.status).json({ error: mapped.message });
      }
    },
  );

  // Notifications
  app.post(
    '/api/notifications/remind',
    requireAuth,
    requireRoles(['super_admin', 'admin']),
    (req: AuthedRequest, res) => {
      try {
        const institutionId =
          typeof req.body?.institutionId === 'string' ? req.body.institutionId : '';
        const recipientUserId =
          typeof req.body?.recipientUserId === 'string' ? req.body.recipientUserId : '';
        const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
        const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
        if (!institutionId || !recipientUserId || !title || !message) {
          res.status(400).json({ error: 'Заполните получателя, заголовок и текст напоминания' });
          return;
        }
        const roomId = typeof req.body?.roomId === 'string' ? req.body.roomId : null;
        const notification = roomFlowStore.sendReminder(req.authUser!, {
          institutionId,
          recipientUserId,
          roomId,
          title,
          message,
        });
        res.status(201).json({ notification });
      } catch (err) {
        const mapped = mapStoreError(err);
        res.status(mapped.status).json({ error: mapped.message });
      }
    },
  );

  app.patch('/api/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
    try {
      roomFlowStore.markNotificationRead(req.authUser!, String(req.params.id));
      res.json({ ok: true });
    } catch (err) {
      const mapped = mapStoreError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
    roomFlowStore.markAllNotificationsRead(req.authUser!);
    res.json({ ok: true });
  });

  // Institutions & RBAC
  app.post(
    '/api/institutions',
    requireAuth,
    requireRoles(['super_admin']),
    (req: AuthedRequest, res) => {
      try {
        const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
        const shortName = typeof req.body?.shortName === 'string' ? req.body.shortName.trim() : '';
        const address = typeof req.body?.address === 'string' ? req.body.address.trim() : '';
        const building = typeof req.body?.building === 'string' ? req.body.building.trim() : '';
        if (!name || !shortName || !address || !building) {
          res.status(400).json({ error: 'Заполните все поля нового учреждения' });
          return;
        }
        const institution = roomFlowStore.createInstitution(req.authUser!, {
          name,
          shortName,
          address,
          building,
          floorsCount: Number(req.body?.floorsCount) || 2,
        });
        res.status(201).json({ institution });
      } catch (err) {
        const mapped = mapStoreError(err);
        res.status(mapped.status).json({ error: mapped.message });
      }
    },
  );

  app.post(
    '/api/users',
    requireAuth,
    requireRoles(['super_admin']),
    (req: AuthedRequest, res) => {
      try {
        const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
        const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
        const telegramHandle =
          typeof req.body?.telegramHandle === 'string' ? req.body.telegramHandle.trim() : '';
        const department =
          typeof req.body?.department === 'string' ? req.body.department.trim() : '';
        const allowedRoles: UserRole[] = ['super_admin', 'admin', 'teacher', 'technician'];
        const role: UserRole = allowedRoles.includes(req.body?.role) ? req.body.role : 'teacher';
        const institutionIds = Array.isArray(req.body?.institutionIds)
          ? req.body.institutionIds.filter((x: unknown): x is string => typeof x === 'string')
          : [];
        const password = typeof req.body?.password === 'string' ? req.body.password : undefined;

        if (!fullName || !email) {
          res.status(400).json({ error: 'Укажите ФИО и электронную почту сотрудника' });
          return;
        }

        const user = roomFlowStore.createUser(req.authUser!, {
          fullName,
          email,
          telegramHandle: telegramHandle || `@${email.split('@')[0]}`,
          role,
          department,
          institutionIds,
          password,
        });
        res.status(201).json({ user });
      } catch (err) {
        const mapped = mapStoreError(err);
        res.status(mapped.status).json({ error: mapped.message });
      }
    },
  );

  app.delete(
    '/api/users/:userId',
    requireAuth,
    requireRoles(['super_admin']),
    (req: AuthedRequest, res) => {
      try {
        roomFlowStore.deleteUser(req.authUser!, String(req.params.userId));
        res.json({ ok: true });
      } catch (err) {
        const mapped = mapStoreError(err);
        res.status(mapped.status).json({ error: mapped.message });
      }
    },
  );

  app.patch(
    '/api/users/:userId/role',
    requireAuth,
    requireRoles(['super_admin']),
    (req: AuthedRequest, res) => {
      try {
        const allowedRoles: UserRole[] = ['super_admin', 'admin', 'teacher', 'technician'];
        const role = allowedRoles.includes(req.body?.role) ? req.body.role : undefined;
        const institutionIds = Array.isArray(req.body?.institutionIds)
          ? req.body.institutionIds.filter((x: unknown): x is string => typeof x === 'string')
          : undefined;
        const user = roomFlowStore.updateUserRole(req.authUser!, String(req.params.userId), {
          role,
          institutionIds,
        });
        res.json({ user });
      } catch (err) {
        const mapped = mapStoreError(err);
        res.status(mapped.status).json({ error: mapped.message });
      }
    },
  );

  app.post(
    '/api/admin/reset-empty',
    requireAuth,
    requireRoles(['super_admin']),
    (req: AuthedRequest, res) => {
      roomFlowStore.resetToEmpty(req.authUser!);
      res.json({ ok: true });
    },
  );

  // Internal bridge for Python Telegram Bot process
  app.post('/api/internal/telegram/resolve-user', requireInternalBotSecret, (req, res) => {
    const chatId = typeof req.body?.chatId === 'number' ? req.body.chatId : NaN;
    const username = typeof req.body?.username === 'string' ? req.body.username : undefined;
    if (!Number.isFinite(chatId)) {
      res.status(400).json({ error: 'Invalid chatId' });
      return;
    }
    const user = roomFlowStore.findOrLinkTelegramUser(chatId, username);
    res.json({ user: user ? toPublicUser(user) : null });
  });

  app.post('/api/internal/telegram/summary', requireInternalBotSecret, (req, res) => {
    const userId = typeof req.body?.userId === 'string' ? req.body.userId : '';
    const user = roomFlowStore.findUserById(userId);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json(roomFlowStore.getBotSummaryForUser(user));
  });

  // Telegram Mini App Bot routes (delegated exclusively to Python bot process)
  const getOriginHint = (req: Request): string | undefined => {
    const host = req.get('x-forwarded-host') || req.get('host');
    if (!host) return undefined;
    const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
    return `${proto}://${host}`;
  };

  app.get('/api/telegram/status', requireAuth, async (req: AuthedRequest, res) => {
    const originHint = getOriginHint(req);
    try {
      const qs = originHint ? `?originHint=${encodeURIComponent(originHint)}` : '';
      const result = await callPythonBot<TelegramBotStatus>(`/status${qs}`, 'GET');
      res.json(result.data);
    } catch {
      const fallbackBase =
        process.env.APP_URL?.trim() || originHint || `http://localhost:${PORT}`;
      res.json({
        configured: Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim()),
        connected: false,
        botUsername: null,
        botName: null,
        mode: 'inactive',
        miniAppUrl: `${fallbackBase.replace(/\/+$/, '')}/?surface=miniapp`,
        source: process.env.TELEGRAM_BOT_TOKEN?.trim() ? 'env' : 'none',
        lastError: 'Python-сервис бота запускается…',
      } satisfies TelegramBotStatus);
    }
  });

  app.post(
    '/api/telegram/configure',
    requireAuth,
    requireRoles(['super_admin']),
    async (req: AuthedRequest, res) => {
      try {
        const token = typeof req.body?.token === 'string' ? req.body.token : '';
        if (!token.trim()) {
          res.status(400).json({ error: 'Укажите токен Telegram-бота от @BotFather' });
          return;
        }
        const result = await callPythonBot<TelegramBotStatus & { error?: string }>(
          '/configure',
          'POST',
          { token, originHint: getOriginHint(req) || '' },
        );
        if (result.status >= 400) {
          res.status(result.status).json({
            error: result.data.error || 'Не удалось подключить Telegram-бота',
          });
          return;
        }
        res.json(result.data);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Не удалось подключить Telegram-бота',
        });
      }
    },
  );

  app.post(
    '/api/telegram/disconnect',
    requireAuth,
    requireRoles(['super_admin']),
    async (req: AuthedRequest, res) => {
      try {
        const result = await callPythonBot<TelegramBotStatus>('/disconnect', 'POST', {
          originHint: getOriginHint(req) || '',
        });
        res.json(result.data);
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Не удалось отключить бота',
        });
      }
    },
  );

  app.post('/api/telegram/webhook', async (req, res) => {
    const secretHeader = req.header('x-telegram-bot-api-secret-token') || '';
    try {
      const result = await callPythonBot<{ ok?: boolean; error?: string }>(
        '/webhook-update',
        'POST',
        {
          secretHeader,
          update: req.body,
          originHint: getOriginHint(req) || '',
        },
      );
      if (result.status === 403) {
        res.status(403).json({ error: 'Invalid webhook secret' });
        return;
      }
    } catch {
      // Acknowledge update so Telegram doesn't retry endlessly
    }
    res.json({ ok: true });
  });

  // CSV Report Export
  app.get('/api/reports/audit.csv', requireAuth, (req: AuthedRequest, res) => {
    const instParam =
      typeof req.query.institutionId === 'string' ? req.query.institutionId : undefined;
    const logs = roomFlowStore.getAuditLogsForCsv(req.authUser!, instParam);
    const snapshot = roomFlowStore.getWorkspaceForUser(req.authUser!, instParam);
    const instMap = new Map(snapshot.institutions.map((i) => [i.id, i.shortName]));
    const userMap = new Map(snapshot.users.map((u) => [u.id, u.fullName]));

    const header = ['Дата и время', 'Учреждение', 'Операция', 'Инициатор', 'Событие', 'Детали']
      .map(escapeCsvCell)
      .join(';');

    const rows = logs.map((entry) =>
      [
        new Date(entry.createdAt).toLocaleString('ru-RU'),
        instMap.get(entry.institutionId) || entry.institutionId,
        entry.action,
        userMap.get(entry.actorId) || entry.actorId,
        entry.summary,
        entry.details,
      ]
        .map(escapeCsvCell)
        .join(';'),
    );

    const csv = '\uFEFF' + [header, ...rows].join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="roomflow-audit-report.csv"');
    res.send(csv);
  });

  // Vite / Static Frontend
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  roomFlowStore.setNotificationListener((notification, recipient) => {
    if (!recipient?.telegramChatId) return;
    void callPythonBot('/notify', 'POST', {
      chatId: recipient.telegramChatId,
      text: `${notification.title}\n\n${notification.message}`,
    }).catch(() => undefined);
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RoomFlow server listening on http://0.0.0.0:${PORT}`);
    startPythonBotProcess();
  });
}

startServer();
