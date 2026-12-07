import EmailVerification from "./EmailVerification";
import { useState } from "react";
import { api, useStore } from "./store";
import { useDesktop } from "./desktop";
import { L, t } from "./locale";
export function Accounts({
  mode,
  onMode,
  onDone,
}: {
  mode: "login" | "register";
  onMode: (mode: "login" | "register") => void;
  onDone: () => void;
}) {
  const user = useStore((s) => s.user);
  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [recovery, setRecovery] = useState(false);
  const [checkEmail, setCheckEmail] = useState(false);
  const register = mode === "register";
  if (checkEmail)
    return (
      <div className="account-app">
        <EmailVerification key={user?.id} autoSend onDone={onDone} />
      </div>
    );
  return (
    <div className="account-app">
      <h2>
        {recovery
          ? L("Восстановление пароля", "Password recovery")
          : register
            ? user?.guest
              ? L("Сохранить гостевой профиль", "Keep your guest profile")
              : L("Регистрация", "Create an account")
            : L("Войти", "Sign in")}
      </h2>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          if (recovery) return;
          if (register && password !== confirmation) {
            setError(L("Пароли не совпадают", "Passwords do not match"));
            return;
          }
          setBusy(true);
          try {
            const path = register
              ? user?.guest
                ? "/auth/upgrade"
                : "/auth/register"
              : "/auth/login";
            let res = await api(
              path,
              "POST",
              register
                ? { name, email, password, confirmPassword: confirmation }
                : { identifier: name, password, remember },
            );
            if (register)
              res = await api("/me", "PATCH", {
                settings: useDesktop.getState().preferences,
              });
            useStore.getState().setUser(res.user);
            useStore.getState().connect();
            setPassword("");
            setConfirmation("");
            if (register) {
              const status = await api("/auth/email/status").catch(() => null);
              if (status?.available && !status.verified) {
                setCheckEmail(true);
                return;
              }
            }
            onDone();
          } catch (e) {
            setError(t((e as Error).message));
          } finally {
            setBusy(false);
          }
        }}
      >
        {recovery ? (
          <>
            <p className="notice">
              {L(
                "Восстановление пароля пока недоступно. С этого экрана письма не отправляются.",
                "Password recovery is unavailable; no email is sent from this screen.",
              )}
            </p>
            <button
              type="button"
              className="secondary"
              onClick={() => setRecovery(false)}
            >
              {L("Назад к входу", "Back to sign in")}
            </button>
          </>
        ) : (
          <>
            <label>
              {register
                ? L("Никнейм", "Username")
                : L("Email или никнейм", "Email or username")}
              <input
                aria-label={register ? "Username" : "Email or username"}
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="username"
                required
                minLength={register ? 3 : 1}
                maxLength={register ? 20 : 254}
              />
            </label>
            {register && (
              <label>
                {L("Эл. почта", "Email")}
                <input
                  aria-label="Email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  maxLength={254}
                  autoComplete="email"
                />
              </label>
            )}
            <label>
              {L("Пароль", "Password")}
              <input
                aria-label="Password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={register ? 10 : 1}
                maxLength={128}
                autoComplete={register ? "new-password" : "current-password"}
              />
            </label>
            {register && (
              <>
                <label>
                  {L("Подтверждение пароля", "Confirm Password")}
                  <input
                    aria-label="Confirm Password"
                    type="password"
                    value={confirmation}
                    onChange={(e) => setConfirmation(e.target.value)}
                    required
                    minLength={10}
                    maxLength={128}
                    autoComplete="new-password"
                  />
                </label>
                <small>
                  {L(
                    "От 10 символов, буква и цифра. Не используйте пароль от других сервисов.",
                    "At least 10 characters, a letter and a number. Use a unique password.",
                  )}
                </small>
              </>
            )}
            {!register && (
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                />
                {L("Запомнить сессию", "Remember this session")}
              </label>
            )}
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            <button disabled={busy} className="primary full" type="submit">
              {busy
                ? L("Подождите…", "Please wait…")
                : register
                  ? L("Создать аккаунт", "Create account")
                  : L("Войти", "Sign in")}
            </button>
            <div className="account-links">
              <button
                className="text-btn"
                type="button"
                onClick={() => {
                  onMode(register ? "login" : "register");
                  setError("");
                }}
              >
                {register ? "Login.exe" : "Register.exe"}
              </button>
              {!register && (
                <button
                  className="text-btn"
                  type="button"
                  onClick={() => setRecovery(true)}
                >
                  {L("Забыли пароль?", "Forgot your password?")}
                </button>
              )}
            </div>
          </>
        )}
      </form>
    </div>
  );
}
