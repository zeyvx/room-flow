import { html, useState } from '/vendor/react-runtime.js';
import { Check, ShieldCheck, X } from '../Icons.js';
import { ROLE_LABELS } from '../../utils/formatters.js';

export function AuthModal({
  currentUser,
  profiles,
  demoSwitchEnabled,
  onClose,
  onSwitchProfile,
  onLogin,
}) {
  const [tab, setTab] = useState(demoSwitchEnabled ? 'switch' : 'password');
  const [email, setEmail] = useState(currentUser.email);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSwitch = async (userId) => {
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

  const handleLoginSubmit = async (e) => {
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

  return html`
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0F172A]/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="pb-safe max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-[#E2E8F0] bg-white text-[#0F172A] shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#1D4ED8]">
              <${ShieldCheck} weight="duotone" className="h-4 w-4 shrink-0" />
            </div>
            <h2
              id="auth-modal-title"
              className="font-display text-base font-bold text-[#0F172A]"
            >
              Авторизация и смена профиля
            </h2>
          </div>
          <button
            type="button"
            onClick=${onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
            aria-label="Закрыть"
          >
            <${X} weight="regular" className="h-4 w-4 shrink-0" />
          </button>
        </div>

        <div className="p-5 sm:p-6">
          ${demoSwitchEnabled &&
          html`
            <div className="mb-5 flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1">
              <button
                type="button"
                onClick=${() => setTab('switch')}
                className=${`min-h-[38px] flex-1 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                  tab === 'switch'
                    ? 'bg-[#0F172A] text-white'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                Выбор сотрудника
              </button>
              <button
                type="button"
                onClick=${() => setTab('password')}
                className=${`min-h-[38px] flex-1 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                  tab === 'password'
                    ? 'bg-[#0F172A] text-white'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                Вход по паролю
              </button>
            </div>
          `}

          ${tab === 'switch' && demoSwitchEnabled
            ? html`
                <div className="space-y-2.5">
                  <p className="text-xs text-[#64748B]">
                    Выберите учётную запись для проверки прав доступа, корпусов и мобильного терминала:
                  </p>
                  <div className="max-h-[340px] divide-y divide-[#E2E8F0] overflow-y-auto rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]">
                    ${profiles.map((p) => {
                      const isCurrent = p.id === currentUser.id;
                      return html`
                        <button
                          key=${p.id}
                          type="button"
                          disabled=${loading}
                          onClick=${() => handleSwitch(p.id)}
                          className=${`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors ${
                            isCurrent ? 'bg-[#EFF6FF]' : 'hover:bg-white'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-sm font-semibold text-[#0F172A]">
                                ${p.fullName}
                              </span>
                              ${isCurrent &&
                              html`<${Check} weight="bold" className="h-4 w-4 shrink-0 text-[#1D4ED8]" />`}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#64748B]">
                              <span className="font-semibold text-[#0F172A]">
                                ${ROLE_LABELS[p.role]}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono font-semibold text-[#1D4ED8]">
                                ${p.telegramHandle}
                              </span>
                              ${p.department &&
                              html`
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="truncate">${p.department}</span>
                                </>
                              `}
                            </div>
                          </div>
                          <span
                            className=${`shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${
                              isCurrent
                                ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                                : 'border-[#E2E8F0] bg-white text-[#0F172A]'
                            }`}
                          >
                            ${isCurrent ? 'Активен' : 'Выбрать'}
                          </span>
                        </button>
                      `;
                    })}
                  </div>
                </div>
              `
            : html`
                <form onSubmit=${handleLoginSubmit} className="space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#64748B]">
                      Служебная электронная почта
                    </label>
                    <input
                      type="email"
                      value=${email}
                      onChange=${(e) => setEmail(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                      required
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#64748B]">Пароль</label>
                    <input
                      type="password"
                      value=${password}
                      onChange=${(e) => setPassword(e.target.value)}
                      placeholder="Введите пароль"
                      className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                      required
                    />
                  </div>
                  <div className="flex justify-end pt-2">
                    <button
                      type="submit"
                      disabled=${loading}
                      className="min-h-[44px] w-full rounded-xl bg-[#1D4ED8] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-50 sm:w-auto"
                    >
                      ${loading ? 'Проверка...' : 'Войти'}
                    </button>
                  </div>
                </form>
              `}

          ${error &&
          html`
            <div className="mt-4 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-semibold text-[#B91C1C]">
              ${error}
            </div>
          `}
        </div>
      </div>
    </div>
  `;
}
