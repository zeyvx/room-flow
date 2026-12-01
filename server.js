import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { URL } from 'node:url';
import { roomFlowStore, toPublicUser, verifyPassword } from './src/server/store.js';

function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    if (!key || process.env[key] !== undefined) continue;
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

const ROOT_DIR = process.cwd();
loadEnvFile(path.join(ROOT_DIR, '.env'));

const PORT = Number(process.env.PORT) || 3000;
const BOT_PORT = Number(process.env.BOT_PORT) || 8787;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const BOT_INTERNAL_SECRET =
  process.env.BOT_INTERNAL_SECRET || crypto.randomBytes(32).toString('hex');
const DEMO_SWITCH_ENABLED = process.env.DISABLE_DEMO_SWITCH !== 'true';
const MAX_JSON_BODY_BYTES = 6 * 1024 * 1024;

const PUBLIC_DIR = path.resolve(ROOT_DIR, 'public');
const PUBLIC_VENDOR_DIR = path.resolve(PUBLIC_DIR, 'vendor');
const SRC_DIR = path.resolve(ROOT_DIR, 'src');
const SRC_SERVER_DIR = path.resolve(SRC_DIR, 'server');
const INDEX_HTML_PATH = path.resolve(ROOT_DIR, 'index.html');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

let pythonBotProcess = null;
let serverShuttingDown = false;

function startPythonBotProcess() {
  if (serverShuttingDown || pythonBotProcess) return;
  const child = spawn('python3', ['-u', '-m', 'bot.main'], {
    cwd: ROOT_DIR,
    env: {
      ...process.env,
      PORT: String(PORT),
      BOT_PORT: String(BOT_PORT),
      EXPRESS_INTERNAL_URL: `http://127.0.0.1:${PORT}`,
      BOT_INTERNAL_SECRET,
      PYTHONUNBUFFERED: '1',
      PYTHONPATH: ROOT_DIR,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  pythonBotProcess = child;

  child.stdout?.on('data', (chunk) => {
    const line = chunk.toString('utf8').trim();
    if (line) console.log(`[python-bot] ${line}`);
  });
  child.stderr?.on('data', (chunk) => {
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

function stopPythonBotProcess() {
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

async function callPythonBot(endpoint, method = 'GET', body) {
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
      const data = await res.json();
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

function getHeader(req, name) {
  const value = req.headers[name.toLowerCase()];
  if (Array.isArray(value)) return value[0] || '';
  return typeof value === 'string' ? value : '';
}

function getOriginHint(req) {
  const host = getHeader(req, 'x-forwarded-host') || getHeader(req, 'host');
  if (!host) return undefined;
  const protoHeader = getHeader(req, 'x-forwarded-proto');
  const proto = protoHeader ? protoHeader.split(',')[0].trim() : 'https';
  return `${proto}://${host}`;
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

function sendText(res, statusCode, text, headers = {}) {
  res.writeHead(statusCode, {
    'Content-Length': Buffer.byteLength(text, 'utf8'),
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  res.end(text, 'utf8');
}

function serveStaticFile(req, res, filePath, explicitContentType) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = explicitContentType || MIME_TYPES[ext] || 'application/octet-stream';
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return false;
  }
  if (!stat.isFile()) return false;

  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': stat.size,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300',
  });

  if (req.method === 'HEAD') {
    res.end();
    return true;
  }

  const stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(500);
    }
    res.end();
  });
  stream.pipe(res);
  return true;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let settled = false;

    req.on('data', (chunk) => {
      if (settled) return;
      totalBytes += chunk.length;
      if (totalBytes > MAX_JSON_BODY_BYTES) {
        settled = true;
        reject(new Error('BODY_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });

    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

function verifyInternalBotSecret(req, res) {
  const provided = getHeader(req, 'x-internal-secret');
  const providedBuf = Buffer.from(provided, 'utf8');
  const expectedBuf = Buffer.from(BOT_INTERNAL_SECRET, 'utf8');
  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    sendJson(res, 403, { error: 'Forbidden' });
    return false;
  }
  return true;
}

function signSessionToken(userId) {
  const payload = {
    userId,
    exp: Date.now() + 1000 * 60 * 60 * 12,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token) {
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
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!payload.userId || typeof payload.exp !== 'number' || payload.exp < Date.now()) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

function authenticateRequest(req, res) {
  const header = getHeader(req, 'authorization');
  if (!header || !header.startsWith('Bearer ')) {
    sendJson(res, 401, { error: 'Требуется авторизация' });
    return null;
  }
  const token = header.slice('Bearer '.length).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    sendJson(res, 401, { error: 'Сессия недействительна или истекла' });
    return null;
  }
  const user = roomFlowStore.findUserById(payload.userId);
  if (!user) {
    sendJson(res, 401, { error: 'Пользователь не найден или отключён' });
    return null;
  }
  return user;
}

function hasRole(user, roles, res) {
  if (!user || !roles.includes(user.role)) {
    sendJson(res, 403, { error: 'Недостаточно прав для выполнения операции' });
    return false;
  }
  return true;
}

function saveValidatedPhoto(photoDataUrl) {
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

function escapeCsvCell(value) {
  const sanitized = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${sanitized.replace(/"/g, '""')}"`;
}

function mapStoreError(err) {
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

async function handleApiRequest(req, res, parsedUrl) {
  const method = (req.method || 'GET').toUpperCase();
  const pathname = parsedUrl.pathname;

  let body = {};
  if (method === 'POST' || method === 'PATCH' || method === 'PUT' || method === 'DELETE') {
    try {
      body = await readJsonBody(req);
    } catch (err) {
      if (err instanceof Error && err.message === 'BODY_TOO_LARGE') {
        sendJson(res, 413, { error: 'Превышен максимальный размер запроса (6 МБ)' });
        return;
      }
      sendJson(res, 400, { error: 'Некорректный JSON в теле запроса' });
      return;
    }
  }

  // Auth endpoints
  if (method === 'POST' && pathname === '/api/auth/bootstrap-session') {
    if (!DEMO_SWITCH_ENABLED) {
      sendJson(res, 403, { error: 'Автоматическая демо-сессия отключена' });
      return;
    }
    const defaultUser = roomFlowStore.findUserById('usr-super') || roomFlowStore.getUsersRaw()[0];
    if (!defaultUser) {
      sendJson(res, 500, { error: 'Пользователи не инициализированы' });
      return;
    }
    sendJson(res, 200, {
      token: signSessionToken(defaultUser.id),
      user: toPublicUser(defaultUser),
      demoSwitchEnabled: DEMO_SWITCH_ENABLED,
    });
    return;
  }

  if (method === 'GET' && pathname === '/api/auth/profiles') {
    if (!DEMO_SWITCH_ENABLED) {
      sendJson(res, 403, { error: 'Список профилей отключён' });
      return;
    }
    sendJson(res, 200, {
      profiles: roomFlowStore.getUsersRaw().map(toPublicUser),
    });
    return;
  }

  if (method === 'POST' && pathname === '/api/auth/switch-profile') {
    if (!DEMO_SWITCH_ENABLED) {
      sendJson(res, 403, { error: 'Переключение профилей отключено в конфигурации' });
      return;
    }
    const userId = typeof body?.userId === 'string' ? body.userId : '';
    const user = roomFlowStore.findUserById(userId);
    if (!user) {
      sendJson(res, 404, { error: 'Профиль пользователя не найден' });
      return;
    }
    sendJson(res, 200, {
      token: signSessionToken(user.id),
      user: toPublicUser(user),
      demoSwitchEnabled: DEMO_SWITCH_ENABLED,
    });
    return;
  }

  if (method === 'POST' && pathname === '/api/auth/login') {
    const email = typeof body?.email === 'string' ? body.email : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    const telegramInitData =
      typeof body?.telegramInitData === 'string' ? body.telegramInitData : '';
    if (!email || !password) {
      sendJson(res, 400, { error: 'Укажите email и пароль' });
      return;
    }
    const user = roomFlowStore.findUserByEmail(email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      sendJson(res, 401, { error: 'Неверный email или пароль' });
      return;
    }

    let publicUser = toPublicUser(user);
    if (telegramInitData) {
      try {
        const verified = await callPythonBot('/verify-init-data', 'POST', {
          initData: telegramInitData,
        });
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

    sendJson(res, 200, {
      token: signSessionToken(user.id),
      user: publicUser,
      demoSwitchEnabled: DEMO_SWITCH_ENABLED,
    });
    return;
  }

  if (method === 'POST' && pathname === '/api/auth/telegram-webapp') {
    const initData = typeof body?.initData === 'string' ? body.initData : '';
    if (!initData) {
      sendJson(res, 400, { error: 'Отсутствуют данные Telegram WebApp' });
      return;
    }
    let tgUser = null;
    try {
      const verified = await callPythonBot('/verify-init-data', 'POST', { initData });
      if (verified.data.valid && verified.data.user) {
        tgUser = verified.data.user;
      }
    } catch {
      tgUser = null;
    }

    if (!tgUser) {
      sendJson(res, 401, {
        error: 'Не удалось проверить подпись Telegram Mini App. Убедитесь, что бот подключён.',
      });
      return;
    }
    const user = roomFlowStore.findOrLinkTelegramUser(tgUser.id, tgUser.username);
    if (!user) {
      sendJson(res, 404, {
        error: 'Профиль Telegram не привязан к учётной записи сотрудника',
        needsBinding: true,
        telegramUsername: tgUser.username ? `@${tgUser.username}` : null,
      });
      return;
    }
    sendJson(res, 200, {
      token: signSessionToken(user.id),
      user: toPublicUser(user),
      demoSwitchEnabled: DEMO_SWITCH_ENABLED,
    });
    return;
  }

  // Safe uploaded image serving
  if ((method === 'GET' || method === 'HEAD') && pathname.startsWith('/api/uploads/')) {
    const filename = pathname.slice('/api/uploads/'.length);
    if (!/^[a-f0-9-]+\.(jpg|png|webp)$/.test(filename)) {
      sendJson(res, 400, { error: 'Некорректное имя файла' });
      return;
    }
    const uploadsDir = roomFlowStore.getUploadsDir();
    const targetPath = path.resolve(uploadsDir, filename);
    if (!targetPath.startsWith(uploadsDir + path.sep) || !serveStaticFile(req, res, targetPath)) {
      sendJson(res, 404, { error: 'Изображение не найдено' });
      return;
    }
    return;
  }

  // Internal bridge for Python Telegram Bot process
  if (method === 'POST' && pathname === '/api/internal/telegram/resolve-user') {
    if (!verifyInternalBotSecret(req, res)) return;
    const chatId = typeof body?.chatId === 'number' ? body.chatId : NaN;
    const username = typeof body?.username === 'string' ? body.username : undefined;
    if (!Number.isFinite(chatId)) {
      sendJson(res, 400, { error: 'Invalid chatId' });
      return;
    }
    const user = roomFlowStore.findOrLinkTelegramUser(chatId, username);
    sendJson(res, 200, { user: user ? toPublicUser(user) : null });
    return;
  }

  if (method === 'POST' && pathname === '/api/internal/telegram/summary') {
    if (!verifyInternalBotSecret(req, res)) return;
    const userId = typeof body?.userId === 'string' ? body.userId : '';
    const user = roomFlowStore.findUserById(userId);
    if (!user) {
      sendJson(res, 404, { error: 'User not found' });
      return;
    }
    sendJson(res, 200, roomFlowStore.getBotSummaryForUser(user));
    return;
  }

  // Telegram webhook (authenticated by X-Telegram-Bot-Api-Secret-Token inside Python bot)
  if (method === 'POST' && pathname === '/api/telegram/webhook') {
    const secretHeader = getHeader(req, 'x-telegram-bot-api-secret-token');
    try {
      const result = await callPythonBot('/webhook-update', 'POST', {
        secretHeader,
        update: body,
        originHint: getOriginHint(req) || '',
      });
      if (result.status === 403) {
        sendJson(res, 403, { error: 'Invalid webhook secret' });
        return;
      }
    } catch {
      // Acknowledge update so Telegram doesn't retry endlessly
    }
    sendJson(res, 200, { ok: true });
    return;
  }

  // Authenticated routes below
  const authUser = authenticateRequest(req, res);
  if (!authUser) return;

  if (method === 'GET' && pathname === '/api/workspace') {
    const instParam = parsedUrl.searchParams.get('institutionId') || undefined;
    const snapshot = roomFlowStore.getWorkspaceForUser(authUser, instParam);
    sendJson(res, 200, {
      ...snapshot,
      demoSwitchEnabled: DEMO_SWITCH_ENABLED,
    });
    return;
  }

  // Key lifecycle routes
  let match = pathname.match(/^\/api\/keys\/([^/]+)\/(issue|transfer|return|flag-overdue)$/);
  if (method === 'POST' && match) {
    const keyId = decodeURIComponent(match[1]);
    const action = match[2];

    if (action === 'issue') {
      if (!hasRole(authUser, ['super_admin', 'admin', 'teacher'], res)) return;
      try {
        const holderId = typeof body?.holderId === 'string' ? body.holderId : authUser.id;
        const expectedMinutes = Number(body?.expectedMinutes) || 90;
        const note = typeof body?.note === 'string' ? body.note : undefined;
        const key = roomFlowStore.issueKey(authUser, keyId, holderId, expectedMinutes, note);
        sendJson(res, 200, { key });
      } catch (err) {
        const mapped = mapStoreError(err);
        sendJson(res, mapped.status, { error: mapped.message });
      }
      return;
    }

    if (action === 'transfer') {
      if (!hasRole(authUser, ['super_admin', 'admin', 'teacher'], res)) return;
      try {
        const toUserId = typeof body?.toUserId === 'string' ? body.toUserId : '';
        if (!toUserId) {
          sendJson(res, 400, { error: 'Укажите принимающего преподавателя' });
          return;
        }
        const note = typeof body?.note === 'string' ? body.note : undefined;
        const key = roomFlowStore.transferKey(authUser, keyId, toUserId, note);
        sendJson(res, 200, { key });
      } catch (err) {
        const mapped = mapStoreError(err);
        sendJson(res, mapped.status, { error: mapped.message });
      }
      return;
    }

    if (action === 'return') {
      if (!hasRole(authUser, ['super_admin', 'admin', 'teacher'], res)) return;
      try {
        const note = typeof body?.note === 'string' ? body.note : undefined;
        const key = roomFlowStore.returnKey(authUser, keyId, note);
        sendJson(res, 200, { key });
      } catch (err) {
        const mapped = mapStoreError(err);
        sendJson(res, mapped.status, { error: mapped.message });
      }
      return;
    }

    if (action === 'flag-overdue') {
      if (!hasRole(authUser, ['super_admin', 'admin'], res)) return;
      try {
        const key = roomFlowStore.flagKeyOverdue(authUser, keyId);
        sendJson(res, 200, { key });
      } catch (err) {
        const mapped = mapStoreError(err);
        sendJson(res, mapped.status, { error: mapped.message });
      }
      return;
    }
  }

  // Rooms
  if (method === 'POST' && pathname === '/api/rooms') {
    if (!hasRole(authUser, ['super_admin', 'admin'], res)) return;
    try {
      const institutionId = typeof body?.institutionId === 'string' ? body.institutionId : '';
      const number = typeof body?.number === 'string' ? body.number.trim() : '';
      const name = typeof body?.name === 'string' ? body.name.trim() : '';
      if (!institutionId || !number || !name) {
        sendJson(res, 400, { error: 'Заполните учреждение, номер и название кабинета' });
        return;
      }
      const allowedTypes = [
        'Лекционная',
        'Компьютерный класс',
        'Лаборатория',
        'Учебный класс',
        'Мастерская',
      ];
      const type = allowedTypes.includes(body?.type) ? body.type : 'Учебный класс';
      const equipmentSummary = Array.isArray(body?.equipmentSummary)
        ? body.equipmentSummary.filter((s) => typeof s === 'string')
        : [];

      const created = roomFlowStore.createRoom(authUser, {
        institutionId,
        number,
        name,
        building: typeof body?.building === 'string' ? body.building : '',
        floor: Number(body?.floor) || 1,
        capacity: Number(body?.capacity) || 25,
        type,
        responsibleTeacherId:
          typeof body?.responsibleTeacherId === 'string' && body.responsibleTeacherId
            ? body.responsibleTeacherId
            : null,
        equipmentSummary,
      });
      sendJson(res, 201, created);
    } catch (err) {
      const mapped = mapStoreError(err);
      sendJson(res, mapped.status, { error: mapped.message });
    }
    return;
  }

  match = pathname.match(/^\/api\/rooms\/([^/]+)$/);
  if (method === 'PATCH' && match) {
    if (!hasRole(authUser, ['super_admin', 'admin', 'technician'], res)) return;
    try {
      const roomId = decodeURIComponent(match[1]);
      const status =
        body?.status === 'active' || body?.status === 'maintenance' ? body.status : undefined;
      const responsibleTeacherId =
        body?.responsibleTeacherId === null || typeof body?.responsibleTeacherId === 'string'
          ? body.responsibleTeacherId
          : undefined;

      const room = roomFlowStore.updateRoom(authUser, roomId, {
        status,
        responsibleTeacherId,
      });
      sendJson(res, 200, { room });
    } catch (err) {
      const mapped = mapStoreError(err);
      sendJson(res, mapped.status, { error: mapped.message });
    }
    return;
  }

  // Schedule
  if (method === 'POST' && pathname === '/api/schedule') {
    if (!hasRole(authUser, ['super_admin', 'admin'], res)) return;
    try {
      const institutionId = typeof body?.institutionId === 'string' ? body.institutionId : '';
      const roomId = typeof body?.roomId === 'string' ? body.roomId : '';
      const teacherId = typeof body?.teacherId === 'string' ? body.teacherId : '';
      const startTime = typeof body?.startTime === 'string' ? body.startTime : '';
      const endTime = typeof body?.endTime === 'string' ? body.endTime : '';
      const subject = typeof body?.subject === 'string' ? body.subject.trim() : '';
      const groupName = typeof body?.groupName === 'string' ? body.groupName.trim() : '';

      if (!institutionId || !roomId || !teacherId || !startTime || !endTime || !subject) {
        sendJson(res, 400, { error: 'Заполните обязательные поля расписания' });
        return;
      }
      const slotState =
        body?.slotState === 'completed' ||
        body?.slotState === 'active' ||
        body?.slotState === 'upcoming'
          ? body.slotState
          : 'upcoming';

      const slot = roomFlowStore.createScheduleSlot(authUser, {
        institutionId,
        roomId,
        teacherId,
        startTime,
        endTime,
        subject,
        groupName: groupName || 'Общая группа',
        slotState,
      });
      sendJson(res, 201, { slot });
    } catch (err) {
      const mapped = mapStoreError(err);
      sendJson(res, mapped.status, { error: mapped.message });
    }
    return;
  }

  match = pathname.match(/^\/api\/schedule\/([^/]+)$/);
  if (match && (method === 'PATCH' || method === 'DELETE')) {
    if (!hasRole(authUser, ['super_admin', 'admin'], res)) return;
    const slotId = decodeURIComponent(match[1]);

    if (method === 'PATCH') {
      try {
        const roomId = typeof body?.roomId === 'string' ? body.roomId : undefined;
        const startTime = typeof body?.startTime === 'string' ? body.startTime : undefined;
        const endTime = typeof body?.endTime === 'string' ? body.endTime : undefined;
        const slotState =
          body?.slotState === 'completed' ||
          body?.slotState === 'active' ||
          body?.slotState === 'upcoming'
            ? body.slotState
            : undefined;

        if (!roomId && !startTime && !endTime && !slotState) {
          sendJson(res, 400, { error: 'Не указаны изменения для занятия' });
          return;
        }

        const slot = roomFlowStore.updateScheduleSlot(authUser, slotId, {
          roomId,
          startTime,
          endTime,
          slotState,
        });
        sendJson(res, 200, { slot });
      } catch (err) {
        const mapped = mapStoreError(err);
        sendJson(res, mapped.status, { error: mapped.message });
      }
      return;
    }

    try {
      roomFlowStore.deleteScheduleSlot(authUser, slotId);
      sendJson(res, 200, { ok: true });
    } catch (err) {
      const mapped = mapStoreError(err);
      sendJson(res, mapped.status, { error: mapped.message });
    }
    return;
  }

  // Defects
  if (method === 'POST' && pathname === '/api/defects') {
    try {
      const roomId = typeof body?.roomId === 'string' ? body.roomId : '';
      const description = typeof body?.description === 'string' ? body.description.trim() : '';
      if (!roomId || description.length < 5) {
        sendJson(res, 400, {
          error: 'Выберите кабинет и опишите неисправность (от 5 символов)',
        });
        return;
      }

      const categories = [
        'Проектор',
        'Компьютер / ПК',
        'Интерактивная доска',
        'Замок / Дверь',
        'Кондиционер',
        'Электропитание',
        'Другое',
      ];
      const category = categories.includes(body?.category) ? body.category : 'Другое';
      const priorities = ['critical', 'high', 'medium', 'low'];
      const priority = priorities.includes(body?.priority) ? body.priority : 'medium';

      const photoUrl = saveValidatedPhoto(body?.photoDataUrl);
      const defect = roomFlowStore.createDefect(authUser, {
        roomId,
        category,
        priority,
        description,
        photoUrl,
      });
      sendJson(res, 201, { defect });
    } catch (err) {
      const mapped = mapStoreError(err);
      sendJson(res, mapped.status, { error: mapped.message });
    }
    return;
  }

  match = pathname.match(/^\/api\/defects\/([^/]+)$/);
  if (method === 'PATCH' && match) {
    if (!hasRole(authUser, ['super_admin', 'admin', 'technician'], res)) return;
    try {
      const defectId = decodeURIComponent(match[1]);
      const statuses = ['open', 'in_progress', 'resolved'];
      if (!statuses.includes(body?.status)) {
        sendJson(res, 400, { error: 'Укажите корректный статус заявки' });
        return;
      }
      const resolutionNote =
        typeof body?.resolutionNote === 'string' ? body.resolutionNote : undefined;

      const defect = roomFlowStore.updateDefect(authUser, defectId, {
        status: body.status,
        resolutionNote,
      });
      sendJson(res, 200, { defect });
    } catch (err) {
      const mapped = mapStoreError(err);
      sendJson(res, mapped.status, { error: mapped.message });
    }
    return;
  }

  // Notifications
  if (method === 'POST' && pathname === '/api/notifications/remind') {
    if (!hasRole(authUser, ['super_admin', 'admin'], res)) return;
    try {
      const institutionId = typeof body?.institutionId === 'string' ? body.institutionId : '';
      const recipientUserId = typeof body?.recipientUserId === 'string' ? body.recipientUserId : '';
      const title = typeof body?.title === 'string' ? body.title.trim() : '';
      const message = typeof body?.message === 'string' ? body.message.trim() : '';
      if (!institutionId || !recipientUserId || !title || !message) {
        sendJson(res, 400, { error: 'Заполните получателя, заголовок и текст напоминания' });
        return;
      }
      const roomId = typeof body?.roomId === 'string' ? body.roomId : null;
      const notification = roomFlowStore.sendReminder(authUser, {
        institutionId,
        recipientUserId,
        roomId,
        title,
        message,
      });
      sendJson(res, 201, { notification });
    } catch (err) {
      const mapped = mapStoreError(err);
      sendJson(res, mapped.status, { error: mapped.message });
    }
    return;
  }

  match = pathname.match(/^\/api\/notifications\/([^/]+)\/read$/);
  if (method === 'PATCH' && match) {
    try {
      roomFlowStore.markNotificationRead(authUser, decodeURIComponent(match[1]));
      sendJson(res, 200, { ok: true });
    } catch (err) {
      const mapped = mapStoreError(err);
      sendJson(res, mapped.status, { error: mapped.message });
    }
    return;
  }

  if (method === 'POST' && pathname === '/api/notifications/read-all') {
    roomFlowStore.markAllNotificationsRead(authUser);
    sendJson(res, 200, { ok: true });
    return;
  }

  // Institutions & RBAC
  if (method === 'POST' && pathname === '/api/institutions') {
    if (!hasRole(authUser, ['super_admin'], res)) return;
    try {
      const name = typeof body?.name === 'string' ? body.name.trim() : '';
      const shortName = typeof body?.shortName === 'string' ? body.shortName.trim() : '';
      const address = typeof body?.address === 'string' ? body.address.trim() : '';
      const building = typeof body?.building === 'string' ? body.building.trim() : '';
      if (!name || !shortName || !address || !building) {
        sendJson(res, 400, { error: 'Заполните все поля нового учреждения' });
        return;
      }
      const institution = roomFlowStore.createInstitution(authUser, {
        name,
        shortName,
        address,
        building,
        floorsCount: Number(body?.floorsCount) || 2,
      });
      sendJson(res, 201, { institution });
    } catch (err) {
      const mapped = mapStoreError(err);
      sendJson(res, mapped.status, { error: mapped.message });
    }
    return;
  }

  if (method === 'POST' && pathname === '/api/users') {
    if (!hasRole(authUser, ['super_admin'], res)) return;
    try {
      const fullName = typeof body?.fullName === 'string' ? body.fullName.trim() : '';
      const email = typeof body?.email === 'string' ? body.email.trim() : '';
      const telegramHandle =
        typeof body?.telegramHandle === 'string' ? body.telegramHandle.trim() : '';
      const department = typeof body?.department === 'string' ? body.department.trim() : '';
      const allowedRoles = ['super_admin', 'admin', 'teacher', 'technician'];
      const role = allowedRoles.includes(body?.role) ? body.role : 'teacher';
      const institutionIds = Array.isArray(body?.institutionIds)
        ? body.institutionIds.filter((x) => typeof x === 'string')
        : [];
      const password = typeof body?.password === 'string' ? body.password : undefined;

      if (!fullName || !email) {
        sendJson(res, 400, { error: 'Укажите ФИО и электронную почту сотрудника' });
        return;
      }

      const user = roomFlowStore.createUser(authUser, {
        fullName,
        email,
        telegramHandle: telegramHandle || `@${email.split('@')[0]}`,
        role,
        department,
        institutionIds,
        password,
      });
      sendJson(res, 201, { user });
    } catch (err) {
      const mapped = mapStoreError(err);
      sendJson(res, mapped.status, { error: mapped.message });
    }
    return;
  }

  match = pathname.match(/^\/api\/users\/([^/]+)$/);
  if (method === 'DELETE' && match) {
    if (!hasRole(authUser, ['super_admin'], res)) return;
    try {
      roomFlowStore.deleteUser(authUser, decodeURIComponent(match[1]));
      sendJson(res, 200, { ok: true });
    } catch (err) {
      const mapped = mapStoreError(err);
      sendJson(res, mapped.status, { error: mapped.message });
    }
    return;
  }

  match = pathname.match(/^\/api\/users\/([^/]+)\/role$/);
  if (method === 'PATCH' && match) {
    if (!hasRole(authUser, ['super_admin'], res)) return;
    try {
      const allowedRoles = ['super_admin', 'admin', 'teacher', 'technician'];
      const role = allowedRoles.includes(body?.role) ? body.role : undefined;
      const institutionIds = Array.isArray(body?.institutionIds)
        ? body.institutionIds.filter((x) => typeof x === 'string')
        : undefined;
      const user = roomFlowStore.updateUserRole(authUser, decodeURIComponent(match[1]), {
        role,
        institutionIds,
      });
      sendJson(res, 200, { user });
    } catch (err) {
      const mapped = mapStoreError(err);
      sendJson(res, mapped.status, { error: mapped.message });
    }
    return;
  }

  if (method === 'POST' && pathname === '/api/admin/reset-empty') {
    if (!hasRole(authUser, ['super_admin'], res)) return;
    roomFlowStore.resetToEmpty(authUser);
    sendJson(res, 200, { ok: true });
    return;
  }

  // Telegram Mini App Bot admin endpoints
  if (method === 'GET' && pathname === '/api/telegram/status') {
    const originHint = getOriginHint(req);
    try {
      const qs = originHint ? `?originHint=${encodeURIComponent(originHint)}` : '';
      const result = await callPythonBot(`/status${qs}`, 'GET');
      sendJson(res, 200, result.data);
    } catch {
      const fallbackBase =
        process.env.APP_URL?.trim() || originHint || `http://localhost:${PORT}`;
      sendJson(res, 200, {
        configured: Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim()),
        connected: false,
        botUsername: null,
        botName: null,
        mode: 'inactive',
        miniAppUrl: `${fallbackBase.replace(/\/+$/, '')}/?surface=miniapp`,
        source: process.env.TELEGRAM_BOT_TOKEN?.trim() ? 'env' : 'none',
        lastError: 'Python-сервис бота запускается…',
      });
    }
    return;
  }

  if (method === 'POST' && pathname === '/api/telegram/configure') {
    if (!hasRole(authUser, ['super_admin'], res)) return;
    try {
      const token = typeof body?.token === 'string' ? body.token : '';
      if (!token.trim()) {
        sendJson(res, 400, { error: 'Укажите токен Telegram-бота от @BotFather' });
        return;
      }
      const result = await callPythonBot('/configure', 'POST', {
        token,
        originHint: getOriginHint(req) || '',
      });
      if (result.status >= 400) {
        sendJson(res, result.status, {
          error: result.data.error || 'Не удалось подключить Telegram-бота',
        });
        return;
      }
      sendJson(res, 200, result.data);
    } catch (err) {
      sendJson(res, 400, {
        error: err instanceof Error ? err.message : 'Не удалось подключить Telegram-бота',
      });
    }
    return;
  }

  if (method === 'POST' && pathname === '/api/telegram/disconnect') {
    if (!hasRole(authUser, ['super_admin'], res)) return;
    try {
      const result = await callPythonBot('/disconnect', 'POST', {
        originHint: getOriginHint(req) || '',
      });
      sendJson(res, 200, result.data);
    } catch (err) {
      sendJson(res, 500, {
        error: err instanceof Error ? err.message : 'Не удалось отключить бота',
      });
    }
    return;
  }

  // CSV Report Export
  if (method === 'GET' && pathname === '/api/reports/audit.csv') {
    const instParam = parsedUrl.searchParams.get('institutionId') || undefined;
    const logs = roomFlowStore.getAuditLogsForCsv(authUser, instParam);
    const snapshot = roomFlowStore.getWorkspaceForUser(authUser, instParam);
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
    sendText(res, 200, csv, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="roomflow-audit-report.csv"',
    });
    return;
  }

  sendJson(res, 404, { error: 'Маршрут API не найден' });
}

function handleStaticRequest(req, res, parsedUrl) {
  const method = (req.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(parsedUrl.pathname);
  } catch {
    sendText(res, 400, 'Bad Request');
    return;
  }

  if (pathname === '/styles.css') {
    const stylesPath = path.resolve(PUBLIC_DIR, 'styles.css');
    if (serveStaticFile(req, res, stylesPath, 'text/css; charset=utf-8')) return;
    sendText(res, 404, 'Not Found');
    return;
  }

  if (pathname.startsWith('/vendor/')) {
    const rel = pathname.slice('/vendor/'.length);
    const targetPath = path.resolve(PUBLIC_VENDOR_DIR, rel);
    if (
      targetPath.startsWith(PUBLIC_VENDOR_DIR + path.sep) &&
      serveStaticFile(req, res, targetPath)
    ) {
      return;
    }
    sendText(res, 404, 'Not Found');
    return;
  }

  if (pathname.startsWith('/src/')) {
    const rel = pathname.slice('/src/'.length);
    const targetPath = path.resolve(SRC_DIR, rel);
    if (
      targetPath === SRC_SERVER_DIR ||
      targetPath.startsWith(SRC_SERVER_DIR + path.sep)
    ) {
      sendText(res, 403, 'Forbidden');
      return;
    }
    if (targetPath.startsWith(SRC_DIR + path.sep) && serveStaticFile(req, res, targetPath)) {
      return;
    }
    sendText(res, 404, 'Not Found');
    return;
  }

  if (pathname === '/' || pathname === '/index.html') {
    if (serveStaticFile(req, res, INDEX_HTML_PATH, 'text/html; charset=utf-8')) return;
    sendText(res, 404, 'Not Found');
    return;
  }

  // Missing asset files should never fall back to index.html
  if (/\.(js|mjs|css|map|png|jpg|jpeg|webp|svg|ico|json)$/i.test(pathname)) {
    const publicRel = pathname.replace(/^\/+/, '');
    const publicTarget = path.resolve(PUBLIC_DIR, publicRel);
    if (
      publicTarget.startsWith(PUBLIC_DIR + path.sep) &&
      serveStaticFile(req, res, publicTarget)
    ) {
      return;
    }
    sendText(res, 404, 'Not Found');
    return;
  }

  // SPA fallback
  if (serveStaticFile(req, res, INDEX_HTML_PATH, 'text/html; charset=utf-8')) return;
  sendText(res, 404, 'Not Found');
}

function startServer() {
  roomFlowStore.setNotificationListener((notification, recipient) => {
    if (!recipient?.telegramChatId) return;
    void callPythonBot('/notify', 'POST', {
      chatId: recipient.telegramChatId,
      text: `${notification.title}\n\n${notification.message}`,
    }).catch(() => undefined);
  });

  const server = http.createServer(async (req, res) => {
    try {
      const parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (parsedUrl.pathname.startsWith('/api/')) {
        await handleApiRequest(req, res, parsedUrl);
      } else {
        handleStaticRequest(req, res, parsedUrl);
      }
    } catch (err) {
      console.error('Unhandled HTTP error:', err);
      if (!res.headersSent) {
        sendJson(res, 500, { error: 'Внутренняя ошибка сервера' });
      } else {
        res.end();
      }
    }
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`RoomFlow pure Node server listening on http://0.0.0.0:${PORT}`);
    startPythonBotProcess();
  });
}

startServer();
