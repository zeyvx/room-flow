import React, { useState } from 'react';
import { Check, ShieldCheck, X } from '@phosphor-icons/react';
import type { UserProfile } from '../../types/roomflow.ts';
import { ROLE_LABELS } from '../../utils/formatters.ts';

interface AuthModalProps {
  currentUser: UserProfile;
  profiles: UserProfile[];
  demoSwitchEnabled: boolean;
  onClose: () => void;
  onSwitchProfile: (userId: string) => Promise<void>;
  onLogin: (email: string, password: string) => Promise<void>;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  currentUser,
  profiles,
  demoSwitchEnabled,
  onClose,
  onSwitchProfile,
  onLogin,
}) => {
  const [tab, setTab] = useState<'switch' | 'password'>(demoSwitchEnabled ? 'switch' : 'password');
  const [email, setEmail] = useState(currentUser.email);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSwitch = async (userId: string) => {
    setLoading(true);
    setError(null);
    try {
      await onSwitchProfile(userId);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сменить профиль');
    } finally {
      setLoading(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await onLogin(email, password);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Неверный адрес электронной почты или пароль');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E242B]/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-xl overflow-hidden rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] text-[#1C2026] shadow-xl">
        <div className="flex items-center justify-between border-b border-[#D5D0C7] bg-[#1E242B] px-6 py-4 text-[#F4F2ED]">
          <div className="flex items-center gap-3">
            <ShieldCheck weight="regular" className="h-5 w-5 text-[#C89B4B]" />
            <h2
              id="auth-modal-title"
              className="font-display text-base font-bold text-white"
            >
              Авторизация и смена профиля
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded text-[#A4ABB5] hover:bg-white/10 hover:text-white"
            aria-label="Закрыть"
          >
            <X weight="regular" className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6">
          {demoSwitchEnabled && (
            <div className="mb-5 flex items-center gap-1 rounded-md border border-[#D5D0C7] bg-[#EFECE6] p-1">
              <button
                type="button"
                onClick={() => setTab('switch')}
                className={`min-h-[32px] flex-1 rounded px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                  tab === 'switch'
                    ? 'bg-[#1E242B] text-white'
                    : 'text-[#5C626B] hover:text-[#1C2026]'
                }`}
              >
                Выбор сотрудника
              </button>
              <button
                type="button"
                onClick={() => setTab('password')}
                className={`min-h-[32px] flex-1 rounded px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                  tab === 'password'
                    ? 'bg-[#1E242B] text-white'
                    : 'text-[#5C626B] hover:text-[#1C2026]'
                }`}
              >
                Вход по паролю
              </button>
            </div>
          )}

          {tab === 'switch' && demoSwitchEnabled ? (
            <div className="space-y-2">
              <p className="mb-3 text-xs text-[#5C626B]">
                Выберите учётную запись для проверки прав доступа, корпусов и мобильного терминала:
              </p>
              <div className="max-h-[340px] divide-y divide-[#D5D0C7] overflow-y-auto rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/50">
                {profiles.map((p) => {
                  const isCurrent = p.id === currentUser.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={loading}
                      onClick={() => handleSwitch(p.id)}
                      className={`flex w-full items-center justify-between px-4 py-3 text-left transition-colors ${
                        isCurrent ? 'bg-[#E9EFF7]' : 'hover:bg-[#F7F6F2]'
                      }`}
                    >
                      <div className="min-w-0 pr-3">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-[#1C2026]">
                            {p.fullName}
                          </span>
                          {isCurrent && <Check weight="bold" className="h-4 w-4 shrink-0 text-[#1F487E]" />}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#5C626B]">
                          <span className="font-semibold text-[#1C2026]">{ROLE_LABELS[p.role]}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-semibold text-[#1F487E]">{p.telegramHandle}</span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{p.department}</span>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                          isCurrent
                            ? 'border-[#1F487E] bg-[#1F487E] text-white'
                            : 'border-[#D5D0C7] bg-[#F7F6F2] text-[#1C2026]'
                        }`}
                      >
                        {isCurrent ? 'Активен' : 'Выбрать'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">
                  Служебная электронная почта
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3.5 py-2 text-sm text-[#1C2026] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">Пароль</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Введите пароль"
                  className="w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3.5 py-2 text-sm text-[#1C2026] placeholder:text-[#8B857A] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
                  required
                />
              </div>
              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="min-h-[36px] rounded-md bg-[#1F487E] px-5 py-1.5 text-sm font-semibold text-white hover:bg-[#193B68] disabled:opacity-50 whitespace-nowrap"
                >
                  {loading ? 'Проверка...' : 'Войти'}
                </button>
              </div>
            </form>
          )}

          {error && (
            <div className="mt-4 rounded-md border border-[#A82828]/40 bg-[#F9EAEA] px-3 py-2 text-xs font-semibold text-[#A82828]">
              {error}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
