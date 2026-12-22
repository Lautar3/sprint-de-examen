import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Moon, Sprout, Sun } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { ThemeMode } from '../types/exam';

interface AuthScreenProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
}

type EmailAuthMode = 'signin' | 'signup';
type BusyAction = 'google' | 'github' | 'email' | null;

export function GoogleLogoIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function GitHubLogoIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.87-1.54-3.87-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.04 11.04 0 0 1 5.79 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.42-2.69 5.39-5.26 5.68.41.36.78 1.07.78 2.15 0 1.55-.01 2.8-.01 3.18 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z" />
    </svg>
  );
}

export function AuthScreen({ theme, onToggleTheme }: AuthScreenProps) {
  const {
    signInWithGoogle,
    signInWithGitHub,
    signInWithEmail,
    signUpWithEmail,
    continueAsGuest,
    isSupabaseConfigured,
    authError,
    clearAuthError,
  } = useAuth();

  const [mode, setMode] = useState<EmailAuthMode>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busyAction, setBusyAction] = useState<BusyAction>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const isDark = theme === 'dark';
  const isBusy = busyAction !== null;

  const handleModeSwitch = (nextMode: EmailAuthMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    setInfoMessage(null);
    clearAuthError();
  };

  const handleGoogleClick = async () => {
    setInfoMessage(null);
    setBusyAction('google');
    try {
      await signInWithGoogle();
    } finally {
      setBusyAction(null);
    }
  };

  const handleGitHubClick = async () => {
    setInfoMessage(null);
    setBusyAction('github');
    try {
      await signInWithGitHub();
    } finally {
      setBusyAction(null);
    }
  };

  const handleEmailSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setInfoMessage(null);
    setBusyAction('email');
    try {
      const result =
        mode === 'signin'
          ? await signInWithEmail(email, password)
          : await signUpWithEmail(email, password, name);

      if (result.info) {
        setInfoMessage(result.info);
        setPassword('');
      }
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="auth-shell">
      <div className="bg-nature-pattern" aria-hidden="true" />

      <button
        type="button"
        className="auth-theme-btn"
        onClick={onToggleTheme}
        aria-label={isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
        title={isDark ? 'Tema Claro' : 'Tema Oscuro'}
      >
        {isDark ? (
          <Sun size={18} strokeWidth={1.75} />
        ) : (
          <Moon size={18} strokeWidth={1.75} />
        )}
      </button>

      <main className="auth-card" aria-labelledby="auth-title">
        <div className="auth-brand-badge" aria-hidden="true">
          <Sprout size={28} strokeWidth={1.85} />
        </div>

        <h1 id="auth-title" className="auth-title">
          Sprint de Examen
        </h1>

        <p className="auth-subtitle">
          Organizá tus parciales y sincronizá tus apuntes en cualquier dispositivo.
        </p>

        {/* Social Providers */}
        <div className="auth-social-stack">
          <button
            type="button"
            className="auth-google-btn"
            onClick={() => void handleGoogleClick()}
            disabled={isBusy || !isSupabaseConfigured}
          >
            <span className="auth-google-icon-pill" aria-hidden="true">
              <GoogleLogoIcon size={17} />
            </span>
            <span>
              {busyAction === 'google'
                ? 'Conectando con Google...'
                : 'Continuar con Google'}
            </span>
          </button>

          <button
            type="button"
            className="auth-github-btn"
            onClick={() => void handleGitHubClick()}
            disabled={isBusy || !isSupabaseConfigured}
          >
            <GitHubLogoIcon size={18} />
            <span>
              {busyAction === 'github'
                ? 'Conectando con GitHub...'
                : 'Continuar con GitHub'}
            </span>
          </button>
        </div>

        {/* Subtle Divider */}
        <div className="auth-divider" role="separator">
          <span className="auth-divider-line" aria-hidden="true" />
          <span className="auth-divider-text">o con tu correo</span>
          <span className="auth-divider-line" aria-hidden="true" />
        </div>

        {/* Compact Email & Password Section */}
        <div className="auth-email-section">
          <div
            className="segmented-control auth-mode-toggle"
            role="tablist"
            aria-label="Modo de acceso con correo"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              className={`segmented-btn auth-mode-btn ${
                mode === 'signin' ? 'is-active' : ''
              }`}
              onClick={() => handleModeSwitch('signin')}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              className={`segmented-btn auth-mode-btn ${
                mode === 'signup' ? 'is-active' : ''
              }`}
              onClick={() => handleModeSwitch('signup')}
            >
              Crear cuenta
            </button>
          </div>

          <form
            className="auth-email-form"
            onSubmit={(e) => void handleEmailSubmit(e)}
            noValidate
          >
            {mode === 'signup' && (
              <div className="auth-field">
                <label htmlFor="auth-name" className="auth-field-label">
                  Tu nombre <span className="auth-field-optional">(opcional)</span>
                </label>
                <input
                  id="auth-name"
                  type="text"
                  className="auth-input"
                  placeholder="Ej. Sofía"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                  disabled={isBusy || !isSupabaseConfigured}
                />
              </div>
            )}

            <div className="auth-field">
              <label htmlFor="auth-email" className="auth-field-label">
                Correo electrónico
              </label>
              <input
                id="auth-email"
                type="email"
                className="auth-input"
                placeholder="tu@correo.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (authError) clearAuthError();
                }}
                autoComplete="email"
                required
                disabled={isBusy || !isSupabaseConfigured}
              />
            </div>

            <div className="auth-field">
              <label htmlFor="auth-password" className="auth-field-label">
                Contraseña
              </label>
              <div className="auth-password-wrap">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  className="auth-input auth-input-password"
                  placeholder={
                    mode === 'signup' ? 'Mínimo 6 caracteres' : 'Tu contraseña'
                  }
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (authError) clearAuthError();
                  }}
                  autoComplete={
                    mode === 'signup' ? 'new-password' : 'current-password'
                  }
                  required
                  disabled={isBusy || !isSupabaseConfigured}
                />
                <button
                  type="button"
                  className="auth-password-toggle"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'
                  }
                  title={showPassword ? 'Ocultar' : 'Mostrar'}
                  tabIndex={-1}
                >
                  {showPassword ? (
                    <EyeOff size={16} strokeWidth={1.8} />
                  ) : (
                    <Eye size={16} strokeWidth={1.8} />
                  )}
                </button>
              </div>
            </div>

            {authError && (
              <div className="auth-error-banner" role="alert">
                {authError}
              </div>
            )}

            {infoMessage && (
              <div className="auth-info-banner" role="status">
                {infoMessage}
              </div>
            )}

            <button
              type="submit"
              className="auth-submit-btn"
              disabled={isBusy || !isSupabaseConfigured}
            >
              {busyAction === 'email'
                ? mode === 'signin'
                  ? 'Ingresando...'
                  : 'Creando cuenta...'
                : mode === 'signin'
                ? 'Iniciar sesión'
                : 'Crear cuenta'}
            </button>
          </form>
        </div>

        {!isSupabaseConfigured && (
          <p className="auth-config-hint">
            Sincronización en la nube no configurada en este entorno.
          </p>
        )}

        <button
          type="button"
          className="auth-guest-link"
          onClick={continueAsGuest}
        >
          Probar sin cuenta (solo en este dispositivo)
        </button>
      </main>
    </div>
  );
}
