import { useState, type FormEvent } from 'react';
import { ArrowLeft, Eye, EyeOff, KeyRound, Moon, Sun } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { ThemeMode } from '../types/exam';
import { CactusMascot } from './CactusMascot';

interface AuthScreenProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
}

type EmailAuthMode = 'signin' | 'signup';
type BusyAction = 'google' | 'github' | 'email' | 'reset' | 'update-password' | null;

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
    user,
    isPasswordRecovery,
    signInWithGoogle,
    signInWithGitHub,
    signInWithEmail,
    signUpWithEmail,
    requestPasswordReset,
    updatePassword,
    finishPasswordRecovery,
    continueAsGuest,
    signOut,
    isSupabaseConfigured,
    authError,
    clearAuthError,
  } = useAuth();

  const [mode, setMode] = useState<EmailAuthMode>('signin');
  const [isForgotView, setIsForgotView] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [recoveryComplete, setRecoveryComplete] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<BusyAction>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const isDark = theme === 'dark';
  const isBusy = busyAction !== null;
  const displayedError = localError ?? authError;

  const handleModeSwitch = (nextMode: EmailAuthMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    setInfoMessage(null);
    setLocalError(null);
    clearAuthError();
  };

  const handleOpenForgotView = () => {
    setIsForgotView(true);
    setInfoMessage(null);
    setLocalError(null);
    clearAuthError();
  };

  const handleBackToSignIn = () => {
    setIsForgotView(false);
    setMode('signin');
    setInfoMessage(null);
    setLocalError(null);
    clearAuthError();
  };

  const handleGoogleClick = async () => {
    setInfoMessage(null);
    setLocalError(null);
    setBusyAction('google');
    try {
      await signInWithGoogle();
    } finally {
      setBusyAction(null);
    }
  };

  const handleGitHubClick = async () => {
    setInfoMessage(null);
    setLocalError(null);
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
    setLocalError(null);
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

  const handleResetSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setInfoMessage(null);
    setLocalError(null);
    setBusyAction('reset');
    try {
      const result = await requestPasswordReset(email);
      if (result.info) {
        setInfoMessage(result.info);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleUpdatePasswordSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setInfoMessage(null);
    setLocalError(null);
    clearAuthError();

    if (newPassword.length < 6) {
      setLocalError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setLocalError('Las contraseñas no coinciden.');
      return;
    }

    setBusyAction('update-password');
    try {
      const result = await updatePassword(newPassword);
      if (!result.error) {
        setRecoveryComplete(true);
        setNewPassword('');
        setConfirmPassword('');
        setInfoMessage(
          result.info ?? '¡Tu contraseña se actualizó con éxito!'
        );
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
        {isPasswordRecovery ? (
          <>
            <div className="auth-brand-badge" aria-hidden="true">
              <KeyRound size={26} strokeWidth={1.85} />
            </div>

            <h1 id="auth-title" className="auth-title">
              Nueva contraseña
            </h1>

            <p className="auth-subtitle">
              {recoveryComplete
                ? 'Tu contraseña quedó actualizada. Ya podés volver a tu espacio de estudio.'
                : 'Elegí una contraseña nueva para volver a acceder a tu cuenta de Brotea.'}
            </p>

            {recoveryComplete ? (
              <div className="auth-recovery-section">
                {infoMessage && (
                  <div className="auth-info-banner" role="status">
                    {infoMessage}
                  </div>
                )}

                <button
                  type="button"
                  className="auth-primary-submit-btn"
                  onClick={finishPasswordRecovery}
                >
                  {user ? 'Entrar a Brotea' : 'Volver a iniciar sesión'}
                </button>
              </div>
            ) : (
              <form
                className="auth-email-form auth-recovery-form"
                onSubmit={(e) => void handleUpdatePasswordSubmit(e)}
                noValidate
              >
                <div className="auth-field">
                  <label htmlFor="auth-new-password" className="auth-field-label">
                    Nueva contraseña
                  </label>
                  <div className="auth-password-wrap">
                    <input
                      id="auth-new-password"
                      type={showNewPassword ? 'text' : 'password'}
                      className="auth-input auth-input-password"
                      placeholder="Mínimo 6 caracteres"
                      value={newPassword}
                      onChange={(e) => {
                        setNewPassword(e.target.value);
                        if (localError) setLocalError(null);
                        if (authError) clearAuthError();
                      }}
                      autoComplete="new-password"
                      required
                      disabled={isBusy}
                    />
                    <button
                      type="button"
                      className="auth-password-toggle"
                      onClick={() => setShowNewPassword((prev) => !prev)}
                      aria-label={
                        showNewPassword
                          ? 'Ocultar contraseña'
                          : 'Mostrar contraseña'
                      }
                      tabIndex={-1}
                    >
                      {showNewPassword ? (
                        <EyeOff size={16} strokeWidth={1.8} />
                      ) : (
                        <Eye size={16} strokeWidth={1.8} />
                      )}
                    </button>
                  </div>
                </div>

                <div className="auth-field">
                  <label
                    htmlFor="auth-confirm-password"
                    className="auth-field-label"
                  >
                    Confirmar contraseña
                  </label>
                  <input
                    id="auth-confirm-password"
                    type={showNewPassword ? 'text' : 'password'}
                    className="auth-input"
                    placeholder="Repetí tu nueva contraseña"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (localError) setLocalError(null);
                      if (authError) clearAuthError();
                    }}
                    autoComplete="new-password"
                    required
                    disabled={isBusy}
                  />
                </div>

                {displayedError && (
                  <div className="auth-error-banner" role="alert">
                    {displayedError}
                  </div>
                )}

                <button
                  type="submit"
                  className="auth-primary-submit-btn"
                  disabled={isBusy}
                >
                  {busyAction === 'update-password'
                    ? 'Guardando contraseña...'
                    : 'Guardar nueva contraseña'}
                </button>
              </form>
            )}

            {!recoveryComplete && (
              <button
                type="button"
                className="auth-back-link"
                onClick={() => void signOut()}
                disabled={isBusy}
              >
                <ArrowLeft size={14} strokeWidth={1.85} />
                <span>Volver a iniciar sesión</span>
              </button>
            )}
          </>
        ) : isForgotView ? (
          <>
            <div className="auth-brand-badge" aria-hidden="true">
              <KeyRound size={26} strokeWidth={1.85} />
            </div>

            <h1 id="auth-title" className="auth-title">
              Recuperar contraseña
            </h1>

            <p className="auth-subtitle">
              Ingresá tu correo electrónico y te enviaremos un enlace para restablecer tu contraseña.
            </p>

            <form
              className="auth-email-form auth-recovery-form"
              onSubmit={(e) => void handleResetSubmit(e)}
              noValidate
            >
              <div className="auth-field">
                <label htmlFor="auth-reset-email" className="auth-field-label">
                  Correo electrónico
                </label>
                <input
                  id="auth-reset-email"
                  type="email"
                  className="auth-input"
                  placeholder="tu@correo.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (localError) setLocalError(null);
                    if (authError) clearAuthError();
                  }}
                  autoComplete="email"
                  autoFocus
                  required
                  disabled={isBusy || !isSupabaseConfigured}
                />
              </div>

              {displayedError && (
                <div className="auth-error-banner" role="alert">
                  {displayedError}
                </div>
              )}

              {infoMessage && (
                <div className="auth-info-banner" role="status">
                  {infoMessage}
                </div>
              )}

              <button
                type="submit"
                className="auth-primary-submit-btn"
                disabled={isBusy || !isSupabaseConfigured}
              >
                {busyAction === 'reset' ? 'Enviando enlace...' : 'Enviar enlace'}
              </button>
            </form>

            <button
              type="button"
              className="auth-back-link"
              onClick={handleBackToSignIn}
              disabled={isBusy}
            >
              <ArrowLeft size={14} strokeWidth={1.85} />
              <span>Volver a iniciar sesión</span>
            </button>
          </>
        ) : (
          <>
            <div className="auth-brand-mascot" aria-hidden="true">
              <CactusMascot size={80} />
            </div>

            <h1 id="auth-title" className="auth-title">
              Brotea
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

                  {mode === 'signin' && (
                    <div className="auth-forgot-row">
                      <button
                        type="button"
                        className="auth-forgot-link"
                        onClick={handleOpenForgotView}
                        disabled={isBusy || !isSupabaseConfigured}
                      >
                        ¿Olvidaste tu contraseña?
                      </button>
                    </div>
                  )}
                </div>

                {displayedError && (
                  <div className="auth-error-banner" role="alert">
                    {displayedError}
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
          </>
        )}
      </main>
    </div>
  );
}
