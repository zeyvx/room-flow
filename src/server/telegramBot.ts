import crypto from 'node:crypto';
import type { NotificationItem, TelegramBotStatus } from '../types/roomflow.ts';
import { roomFlowStore, type StoredUserRecord } from './store.ts';

interface TelegramUserPayload {
  id: number;
  username?: string;
  first_name?: string;
  last_name?: string;
}

interface TelegramUpdate {
  update_id: number;
  message?: {
    message_id: number;
    from?: TelegramUserPayload;
    chat: { id: number; type: string };
    text?: string;
  };
}

export class TelegramBotService {
  private runtimeToken: string | null = null;
  private botUsername: string | null = null;
  private botName: string | null = null;
  private mode: 'polling' | 'webhook' | 'inactive' = 'inactive';
  private lastError: string | null = null;
  private pollingActive = false;
  private pollOffset = 0;
  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly webhookSecret: string;

  constructor() {
    this.webhookSecret =
      process.env.TELEGRAM_WEBHOOK_SECRET || crypto.randomBytes(24).toString('hex');

    roomFlowStore.setNotificationListener((notification, recipient) => {
      void this.pushNotification(notification, recipient);
    });
  }

  private getActiveToken(): { token: string | null; source: 'env' | 'runtime' | 'none' } {
    const envToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
    if (envToken) return { token: envToken, source: 'env' };
    if (this.runtimeToken) return { token: this.runtimeToken, source: 'runtime' };
    return { token: null, source: 'none' };
  }

  getMiniAppUrl(originHint?: string): string {
    const rawBase =
      process.env.APP_URL?.trim() ||
      originHint?.trim() ||
      `http://localhost:${Number(process.env.PORT) || 3000}`;
    const cleanBase = rawBase.replace(/\/+$/, '');
    return `${cleanBase}/?surface=miniapp`;
  }

  getStatus(originHint?: string): TelegramBotStatus {
    const { token, source } = this.getActiveToken();
    return {
      configured: Boolean(token),
      connected: Boolean(token && this.botUsername),
      botUsername: this.botUsername,
      botName: this.botName,
      mode: this.mode,
      miniAppUrl: this.getMiniAppUrl(originHint),
      source,
      lastError: this.lastError,
    };
  }

  verifyWebhookSecret(headerValue: string | undefined): boolean {
    if (!headerValue) return false;
    const provided = Buffer.from(headerValue, 'utf8');
    const expected = Buffer.from(this.webhookSecret, 'utf8');
    return provided.length === expected.length && crypto.timingSafeEqual(provided, expected);
  }

  private async callTelegram<T>(method: string, body?: Record<string, unknown>): Promise<T> {
    const { token } = this.getActiveToken();
    if (!token) throw new Error('TELEGRAM_TOKEN_MISSING');

    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });

    const data = (await res.json()) as {
      ok: boolean;
      result?: T;
      description?: string;
    };

    if (!res.ok || !data.ok || data.result === undefined) {
      throw new Error(data.description || `Telegram API error (${res.status})`);
    }
    return data.result;
  }

  async initializeOnBoot(): Promise<void> {
    const { token } = this.getActiveToken();
    if (!token) return;
    try {
      await this.connectAndStart();
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : 'Ошибка подключения к Telegram Bot API';
      this.mode = 'inactive';
    }
  }

  async setRuntimeToken(token: string, originHint?: string): Promise<TelegramBotStatus> {
    const clean = token.trim();
    if (!/^\d+:[A-Za-z0-9_-]{20,}$/.test(clean)) {
      throw new Error('Некорректный формат токена Telegram-бота (ожидается формат 123456:ABC...)');
    }
    this.stopPolling();
    this.runtimeToken = clean;
    this.botUsername = null;
    this.botName = null;
    this.lastError = null;
    try {
      await this.connectAndStart(originHint);
      return this.getStatus(originHint);
    } catch (err) {
      this.runtimeToken = null;
      this.mode = 'inactive';
      this.lastError = err instanceof Error ? err.message : 'Не удалось подключить бота';
      throw err;
    }
  }

  disconnectRuntime(originHint?: string): TelegramBotStatus {
    this.stopPolling();
    this.runtimeToken = null;
    if (!process.env.TELEGRAM_BOT_TOKEN?.trim()) {
      this.botUsername = null;
      this.botName = null;
      this.mode = 'inactive';
      this.lastError = null;
    }
    return this.getStatus(originHint);
  }

  private async connectAndStart(originHint?: string): Promise<void> {
    const me = await this.callTelegram<{ id: number; username?: string; first_name?: string }>('getMe');
    this.botUsername = me.username ? `@${me.username}` : `id:${me.id}`;
    this.botName = me.first_name || 'RoomFlow Bot';
    this.lastError = null;

    await this.callTelegram('setMyCommands', {
      commands: [
        { command: 'start', description: 'Открыть RoomFlow Mini App и статус профиля' },
        { command: 'keys', description: 'Мои ключи на руках и активные выдачи' },
        { command: 'rooms', description: 'Сводка по аудиториям корпуса' },
        { command: 'help', description: 'Справка по командам бота' },
      ],
    });

    const miniAppUrl = this.getMiniAppUrl(originHint);
    if (miniAppUrl.startsWith('https://')) {
      await this.callTelegram('setChatMenuButton', {
        menu_button: {
          type: 'web_app',
          text: 'RoomFlow',
          web_app: { url: miniAppUrl },
        },
      });
    }

    const useWebhook =
      process.env.TELEGRAM_USE_WEBHOOK === 'true' && miniAppUrl.startsWith('https://');
    if (useWebhook) {
      const base = miniAppUrl.split('/?')[0];
      await this.callTelegram('setWebhook', {
        url: `${base}/api/telegram/webhook`,
        secret_token: this.webhookSecret,
      });
      this.mode = 'webhook';
      this.stopPolling();
    } else {
      await this.callTelegram('deleteWebhook', { drop_pending_updates: false });
      this.mode = 'polling';
      this.startPolling(originHint);
    }
  }

  private stopPolling(): void {
    this.pollingActive = false;
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private startPolling(originHint?: string): void {
    this.stopPolling();
    this.pollingActive = true;

    const tick = async () => {
      if (!this.pollingActive) return;
      try {
        const updates = await this.callTelegram<TelegramUpdate[]>('getUpdates', {
          offset: this.pollOffset,
          timeout: 15,
          allowed_updates: ['message'],
        });
        for (const upd of updates) {
          this.pollOffset = Math.max(this.pollOffset, upd.update_id + 1);
          await this.handleUpdate(upd, originHint);
        }
      } catch (err) {
        this.lastError = err instanceof Error ? err.message : 'Ошибка polling Telegram API';
      }
      if (this.pollingActive) {
        this.pollTimer = setTimeout(() => {
          void tick();
        }, 1200);
      }
    };

    void tick();
  }

  private buildMiniAppKeyboard(originHint?: string) {
    const url = this.getMiniAppUrl(originHint);
    if (!url.startsWith('https://')) return undefined;
    return {
      inline_keyboard: [
        [
          {
            text: 'Открыть RoomFlow Mini App',
            web_app: { url },
          },
        ],
      ],
    };
  }

  async sendMessage(
    chatId: number,
    text: string,
    originHint?: string,
  ): Promise<void> {
    const { token } = this.getActiveToken();
    if (!token) return;
    const replyMarkup = this.buildMiniAppKeyboard(originHint);
    await this.callTelegram('sendMessage', {
      chat_id: chatId,
      text,
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    });
  }

  async handleUpdate(update: TelegramUpdate, originHint?: string): Promise<void> {
    const msg = update.message;
    if (!msg || !msg.chat || !msg.text) return;

    const chatId = msg.chat.id;
    const username = msg.from?.username;
    const command = msg.text.trim().split(/\s+/)[0].toLowerCase().split('@')[0];

    const linkedUser = roomFlowStore.findOrLinkTelegramUser(chatId, username);

    if (command === '/start') {
      if (linkedUser) {
        const summary = roomFlowStore.getBotSummaryForUser(linkedUser);
        const lines = [
          `RoomFlow · Учебный диспетчер`,
          `Профиль: ${linkedUser.fullName}`,
          `Статус привязки: подтверждён (${linkedUser.telegramHandle})`,
          `Ключей на руках: ${summary.myKeys.length}`,
          `Свободно аудиторий: ${summary.freeRooms.length} из ${summary.rooms.length}`,
          ``,
          `Нажмите кнопку ниже, чтобы открыть Mini App для работы с ключами, расписанием и заявками АХЧ.`,
        ];
        await this.sendMessage(chatId, lines.join('\n'), originHint);
      } else {
        const handleHint = username ? `@${username}` : `ID ${chatId}`;
        const lines = [
          `RoomFlow · Telegram Mini App`,
          `Ваш аккаунт (${handleHint}) ещё не привязан к профилю сотрудника.`,
          ``,
          `Чтобы войти:`,
          `1. Откройте Mini App кнопкой ниже и авторизуйтесь по служебному email и паролю — профиль привяжется автоматически.`,
          `2. Либо укажите ${handleHint} в карточке сотрудника в разделе «Корпуса и доступ».`,
        ];
        await this.sendMessage(chatId, lines.join('\n'), originHint);
      }
      return;
    }

    if (command === '/keys') {
      if (!linkedUser) {
        await this.sendMessage(
          chatId,
          'Аккаунт не привязан. Откройте Mini App или выполните /start для привязки профиля.',
          originHint,
        );
        return;
      }
      const summary = roomFlowStore.getBotSummaryForUser(linkedUser);
      if (summary.myKeys.length === 0) {
        await this.sendMessage(
          chatId,
          `У вас сейчас нет ключей на руках. Всего в корпусе занято ключей: ${
            summary.keys.filter((k) => k.status !== 'available').length
          }.`,
          originHint,
        );
      } else {
        const keyLines = summary.myKeys.map((k) => {
          const room = summary.rooms.find((r) => r.id === k.roomId);
          return `• ${k.code}${room ? ` (Ауд. ${room.number} — ${room.name})` : ''}`;
        });
        await this.sendMessage(
          chatId,
          [`Ключи на руках (${summary.myKeys.length}):`, ...keyLines].join('\n'),
          originHint,
        );
      }
      return;
    }

    if (command === '/rooms') {
      if (!linkedUser) {
        await this.sendMessage(
          chatId,
          'Аккаунт не привязан. Выполните /start или откройте Mini App.',
          originHint,
        );
        return;
      }
      const summary = roomFlowStore.getBotSummaryForUser(linkedUser);
      const maint = summary.rooms.filter((r) => r.status === 'maintenance').length;
      await this.sendMessage(
        chatId,
        [
          `Сводка по аудиториям:`,
          `• Всего: ${summary.rooms.length}`,
          `• Свободно сейчас: ${summary.freeRooms.length}`,
          `• На обслуживании (АХЧ): ${maint}`,
        ].join('\n'),
        originHint,
      );
      return;
    }

    await this.sendMessage(
      chatId,
      [
        `Команды бота RoomFlow:`,
        `/start — открыть Mini App и статус профиля`,
        `/keys — мои ключи на руках`,
        `/rooms — сводка по аудиториям`,
        `/help — справка`,
      ].join('\n'),
      originHint,
    );
  }

  verifyWebAppInitData(initData: string): TelegramUserPayload | null {
    const { token } = this.getActiveToken();
    if (!token || !initData) return null;

    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    const authDateStr = params.get('auth_date');
    if (!hash || !/^[a-f0-9]{64}$/i.test(hash) || !authDateStr) return null;

    const authDate = Number(authDateStr);
    if (!Number.isFinite(authDate) || Math.abs(Math.floor(Date.now() / 1000) - authDate) > 86400) {
      return null;
    }

    const pairs: string[] = [];
    for (const [key, val] of params.entries()) {
      if (key === 'hash') continue;
      pairs.push(`${key}=${val}`);
    }
    pairs.sort();
    const dataCheckString = pairs.join('\n');

    const secretKey = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
    const calculatedHash = crypto
      .createHmac('sha256', secretKey)
      .update(dataCheckString)
      .digest('hex');

    const providedBuf = Buffer.from(hash, 'hex');
    const calcBuf = Buffer.from(calculatedHash, 'hex');
    if (providedBuf.length !== calcBuf.length || !crypto.timingSafeEqual(providedBuf, calcBuf)) {
      return null;
    }

    const userRaw = params.get('user');
    if (!userRaw) return null;
    try {
      const parsed = JSON.parse(userRaw) as TelegramUserPayload;
      if (typeof parsed?.id !== 'number') return null;
      return parsed;
    } catch {
      return null;
    }
  }

  private async pushNotification(
    notification: NotificationItem,
    recipient?: StoredUserRecord,
  ): Promise<void> {
    const { token } = this.getActiveToken();
    if (!token || !recipient?.telegramChatId) return;
    try {
      await this.sendMessage(
        recipient.telegramChatId,
        `${notification.title}\n\n${notification.message}`,
      );
    } catch {
      // ignore delivery failure so core workflow never blocks
    }
  }
}

export const telegramBotService = new TelegramBotService();
