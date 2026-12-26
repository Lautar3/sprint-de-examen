import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { User } from '@supabase/supabase-js';
import {
  clearCachedUser,
  clearUserOfflineData,
  isNavigatorOnline,
  isNetworkError,
  readCachedUser,
  saveCachedUser,
} from '../lib/offlineStorage';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

const GUEST_STORAGE_KEY = 'sprint_examen_guest_mode';

function hasRecoveryParamsInUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const hash = window.location.hash.toLowerCase();
  const search = window.location.search.toLowerCase();
  return hash.includes('type=recovery') || search.includes('type=recovery');
}

function clearRecoveryParamsFromUrl(): void {
  if (typeof window === 'undefined') return;
  if (hasRecoveryParamsInUrl()) {
    window.history.replaceState(null, '', window.location.pathname);
  }
}

function readStoredGuest(): boolean {
  try {
    return localStorage.getItem(GUEST_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function writeStoredGuest(value: boolean): void {
  try {
    if (value) {
      localStorage.setItem(GUEST_STORAGE_KEY, 'true');
    } else {
      localStorage.removeItem(GUEST_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function translateAuthError(message?: string, code?: string): string {
  const normalized = `${code ?? ''} ${message ?? ''}`.toLowerCase();

  if (
    normalized.includes('invalid login credentials') ||
    normalized.includes('invalid_credentials') ||
    normalized.includes('invalid email or password')
  ) {
    return 'Correo o contraseña incorrectos.';
  }

  if (
    normalized.includes('email not confirmed') ||
    normalized.includes('email_not_confirmed')
  ) {
    return 'Confirmá tu correo electrónico antes de iniciar sesión (revisá tu bandeja o spam).';
  }

  if (
    normalized.includes('password should be at least') ||
    normalized.includes('weak_password') ||
    normalized.includes('at least 6 characters')
  ) {
    return 'La contraseña debe tener al menos 6 caracteres.';
  }

  if (
    normalized.includes('user already registered') ||
    normalized.includes('already been registered') ||
    normalized.includes('user_already_exists') ||
    normalized.includes('email_exists')
  ) {
    return 'Ese correo ya está registrado.';
  }

  if (
    normalized.includes('unable to validate email') ||
    normalized.includes('invalid email') ||
    normalized.includes('email_address_invalid') ||
    normalized.includes('invalid format')
  ) {
    return 'Ingresá un correo válido.';
  }

  if (
    normalized.includes('rate limit') ||
    normalized.includes('too many requests') ||
    normalized.includes('over_email_send_rate_limit') ||
    normalized.includes('over_request_rate_limit')
  ) {
    return 'Demasiados intentos seguidos. Esperá un momento e intentá de nuevo.';
  }

  if (
    normalized.includes('signup is disabled') ||
    normalized.includes('signup_disabled')
  ) {
    return 'El registro con correo no está habilitado en este momento.';
  }

  if (
    normalized.includes('provider is not enabled') ||
    normalized.includes('unsupported provider')
  ) {
    return 'Este proveedor de inicio de sesión todavía no está habilitado.';
  }

  if (
    normalized.includes('same_password') ||
    normalized.includes('different from the old password')
  ) {
    return 'La nueva contraseña debe ser diferente a la anterior.';
  }

  if (
    normalized.includes('otp_expired') ||
    normalized.includes('expired')
  ) {
    return 'El enlace de recuperación venció. Solicitá uno nuevo.';
  }

  if (
    normalized.includes('failed to fetch') ||
    normalized.includes('network')
  ) {
    return 'No pudimos conectar con el servidor. Revisá tu conexión a internet.';
  }

  return 'No pudimos completar el acceso. Intentá nuevamente.';
}

export interface AuthActionResult {
  error: string | null;
  info?: string | null;
}

export interface AuthContextValue {
  user: User | null;
  loading: boolean;
  isGuest: boolean;
  isPasswordRecovery: boolean;
  isSupabaseConfigured: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<AuthActionResult>;
  signInWithGitHub: () => Promise<AuthActionResult>;
  signInWithEmail: (email: string, password: string) => Promise<AuthActionResult>;
  signUpWithEmail: (
    email: string,
    password: string,
    name?: string
  ) => Promise<AuthActionResult>;
  requestPasswordReset: (email: string) => Promise<AuthActionResult>;
  updatePassword: (newPassword: string) => Promise<AuthActionResult>;
  finishPasswordRecovery: () => void;
  continueAsGuest: () => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [isGuest, setIsGuest] = useState<boolean>(readStoredGuest);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(
    hasRecoveryParamsInUrl
  );
  const [authError, setAuthError] = useState<string | null>(null);
  const lastUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let isMounted = true;
    const cachedUser = readCachedUser();

    // If launching offline with a cached user, enter the workspace immediately without redirecting to AuthScreen
    if (!isNavigatorOnline() && cachedUser) {
      lastUserIdRef.current = cachedUser.id;
      setUser(cachedUser);
      setIsGuest(false);
      writeStoredGuest(false);
      setLoading(false);
    }

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!isMounted) return;
        if (error) {
          console.error('[Auth] Error obteniendo sesión inicial:', error.message);
          if (isNetworkError(error) && cachedUser) {
            lastUserIdRef.current = cachedUser.id;
            setUser(cachedUser);
            setIsGuest(false);
            writeStoredGuest(false);
            setLoading(false);
            return;
          }
        }
        const sessionUser = data.session?.user ?? null;
        if (sessionUser) {
          lastUserIdRef.current = sessionUser.id;
          saveCachedUser(sessionUser);
          setUser(sessionUser);
          setIsGuest(false);
          writeStoredGuest(false);
        } else if (!isNavigatorOnline() && cachedUser) {
          lastUserIdRef.current = cachedUser.id;
          setUser(cachedUser);
          setIsGuest(false);
          writeStoredGuest(false);
        } else {
          lastUserIdRef.current = null;
          clearCachedUser();
          setUser(null);
        }
        setLoading(false);
      })
      .catch((err) => {
        if (!isMounted) return;
        console.error('[Auth] Error inesperado obteniendo sesión:', err);
        if (cachedUser) {
          lastUserIdRef.current = cachedUser.id;
          setUser(cachedUser);
          setIsGuest(false);
          writeStoredGuest(false);
        }
        setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!isMounted) return;
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      }
      const nextUser = session?.user ?? null;
      if (nextUser) {
        lastUserIdRef.current = nextUser.id;
        saveCachedUser(nextUser);
        setUser(nextUser);
        setAuthError(null);
        setIsGuest(false);
        writeStoredGuest(false);
      } else if (event === 'SIGNED_OUT') {
        const prevUserId = lastUserIdRef.current ?? readCachedUser()?.id ?? null;
        lastUserIdRef.current = null;
        setIsPasswordRecovery(false);
        setUser(null);
        void clearUserOfflineData(prevUserId);
      } else if (!isNavigatorOnline()) {
        const offlineUser = readCachedUser();
        if (offlineUser) {
          lastUserIdRef.current = offlineUser.id;
          setUser(offlineUser);
        }
      } else {
        lastUserIdRef.current = null;
        setUser(null);
      }
      setLoading(false);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<AuthActionResult> => {
    setAuthError(null);
    if (!supabase) {
      const msg =
        'La sincronización en la nube no está configurada en este entorno. Podés continuar en modo local.';
      setAuthError(msg);
      return { error: msg };
    }

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
      },
    });

    if (error) {
      console.error('[Auth] Error al iniciar sesión con Google:', error.message);
      const friendly = translateAuthError(error.message, error.code);
      setAuthError(friendly);
      return { error: friendly };
    }

    return { error: null };
  }, []);

  const signInWithGitHub = useCallback(async (): Promise<AuthActionResult> => {
    setAuthError(null);
    if (!supabase) {
      const msg =
        'La sincronización en la nube no está configurada en este entorno. Podés continuar en modo local.';
      setAuthError(msg);
      return { error: msg };
    }

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'github',
      options: {
        redirectTo: window.location.origin,
      },
    });

    if (error) {
      console.error('[Auth] Error al iniciar sesión con GitHub:', error.message);
      const friendly = translateAuthError(error.message, error.code);
      setAuthError(friendly);
      return { error: friendly };
    }

    return { error: null };
  }, []);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      setAuthError(null);
      const trimmedEmail = email.trim();

      if (!EMAIL_REGEX.test(trimmedEmail)) {
        const msg = 'Ingresá un correo válido.';
        setAuthError(msg);
        return { error: msg };
      }

      if (!password) {
        const msg = 'Ingresá tu contraseña.';
        setAuthError(msg);
        return { error: msg };
      }

      if (!supabase) {
        const msg =
          'La sincronización en la nube no está configurada en este entorno. Podés continuar en modo local.';
        setAuthError(msg);
        return { error: msg };
      }

      const { error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (error) {
        console.error('[Auth] Error al iniciar sesión con correo:', error.message);
        const friendly = translateAuthError(error.message, error.code);
        setAuthError(friendly);
        return { error: friendly };
      }

      return { error: null };
    },
    []
  );

  const signUpWithEmail = useCallback(
    async (
      email: string,
      password: string,
      name?: string
    ): Promise<AuthActionResult> => {
      setAuthError(null);
      const trimmedEmail = email.trim();
      const trimmedName = name?.trim() || undefined;

      if (!EMAIL_REGEX.test(trimmedEmail)) {
        const msg = 'Ingresá un correo válido.';
        setAuthError(msg);
        return { error: msg };
      }

      if (password.length < 6) {
        const msg = 'La contraseña debe tener al menos 6 caracteres.';
        setAuthError(msg);
        return { error: msg };
      }

      if (!supabase) {
        const msg =
          'La sincronización en la nube no está configurada en este entorno. Podés continuar en modo local.';
        setAuthError(msg);
        return { error: msg };
      }

      const { data, error } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: {
          emailRedirectTo: window.location.origin,
          data: {
            full_name: trimmedName,
          },
        },
      });

      if (error) {
        console.error('[Auth] Error al crear cuenta con correo:', error.message);
        const friendly = translateAuthError(error.message, error.code);
        setAuthError(friendly);
        return { error: friendly };
      }

      // Supabase returns a user with empty identities if the email is already registered
      if (
        data.user &&
        Array.isArray(data.user.identities) &&
        data.user.identities.length === 0
      ) {
        const msg = 'Ese correo ya está registrado.';
        setAuthError(msg);
        return { error: msg };
      }

      if (!data.session) {
        return {
          error: null,
          info: '¡Cuenta creada! Revisá tu correo para confirmarla y luego iniciá sesión.',
        };
      }

      return { error: null };
    },
    []
  );

  const requestPasswordReset = useCallback(
    async (email: string): Promise<AuthActionResult> => {
      setAuthError(null);
      const trimmedEmail = email.trim();

      if (!EMAIL_REGEX.test(trimmedEmail)) {
        const msg = 'Ingresá un correo válido.';
        setAuthError(msg);
        return { error: msg };
      }

      if (!supabase) {
        const msg =
          'La sincronización en la nube no está configurada en este entorno.';
        setAuthError(msg);
        return { error: msg };
      }

      const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
        redirectTo: window.location.origin,
      });

      if (error) {
        console.error(
          '[Auth] Error al solicitar recuperación de contraseña:',
          error.message
        );
        const friendly = translateAuthError(error.message, error.code);
        setAuthError(friendly);
        return { error: friendly };
      }

      return {
        error: null,
        info: 'Te enviamos un enlace a tu correo para restablecer tu contraseña. Revisá tu bandeja de entrada o la carpeta de spam.',
      };
    },
    []
  );

  const updatePassword = useCallback(
    async (newPassword: string): Promise<AuthActionResult> => {
      setAuthError(null);

      if (newPassword.length < 6) {
        const msg = 'La contraseña debe tener al menos 6 caracteres.';
        setAuthError(msg);
        return { error: msg };
      }

      if (!supabase) {
        const msg =
          'La sincronización en la nube no está configurada en este entorno.';
        setAuthError(msg);
        return { error: msg };
      }

      const { data, error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) {
        console.error('[Auth] Error al actualizar contraseña:', error.message);
        const friendly = translateAuthError(error.message, error.code);
        setAuthError(friendly);
        return { error: friendly };
      }

      if (data.user) {
        lastUserIdRef.current = data.user.id;
        saveCachedUser(data.user);
        setUser(data.user);
      }
      clearRecoveryParamsFromUrl();

      return {
        error: null,
        info: '¡Tu contraseña se actualizó con éxito! Ya podés entrar a Brotea.',
      };
    },
    []
  );

  const finishPasswordRecovery = useCallback(() => {
    clearRecoveryParamsFromUrl();
    setAuthError(null);
    setIsPasswordRecovery(false);
  }, []);

  const continueAsGuest = useCallback(() => {
    setAuthError(null);
    setIsPasswordRecovery(false);
    setIsGuest(true);
    writeStoredGuest(true);
  }, []);

  const signOut = useCallback(async () => {
    setAuthError(null);
    setIsPasswordRecovery(false);
    clearRecoveryParamsFromUrl();
    setIsGuest(false);
    writeStoredGuest(false);

    const currentUserId =
      user?.id ?? lastUserIdRef.current ?? readCachedUser()?.id ?? null;
    lastUserIdRef.current = null;
    await clearUserOfflineData(currentUserId);

    if (supabase) {
      if (isNavigatorOnline()) {
        try {
          const { error } = await supabase.auth.signOut();
          if (error) {
            console.error('[Auth] Error al cerrar sesión:', error.message);
            await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
          }
        } catch (err) {
          console.error('[Auth] Error inesperado al cerrar sesión:', err);
          await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
        }
      } else {
        try {
          const { error } = await supabase.auth.signOut({ scope: 'local' });
          if (error) {
            console.error(
              '[Auth] Error al cerrar sesión localmente:',
              error.message
            );
          }
        } catch (err) {
          console.error(
            '[Auth] Error inesperado al cerrar sesión localmente:',
            err
          );
        }
      }
    }
    setUser(null);
  }, [user?.id]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      isGuest,
      isPasswordRecovery,
      isSupabaseConfigured,
      authError,
      clearAuthError,
      signInWithGoogle,
      signInWithGitHub,
      signInWithEmail,
      signUpWithEmail,
      requestPasswordReset,
      updatePassword,
      finishPasswordRecovery,
      continueAsGuest,
      signOut,
    }),
    [
      user,
      loading,
      isGuest,
      isPasswordRecovery,
      authError,
      clearAuthError,
      signInWithGoogle,
      signInWithGitHub,
      signInWithEmail,
      signUpWithEmail,
      requestPasswordReset,
      updatePassword,
      finishPasswordRecovery,
      continueAsGuest,
      signOut,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe usarse dentro de un AuthProvider');
  }
  return ctx;
}
