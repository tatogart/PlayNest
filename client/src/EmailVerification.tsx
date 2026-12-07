import { useEffect, useRef, useState } from "react";
import { api, useStore } from "./store";
import { L, t } from "./locale";
type Status = {
  available: boolean;
  email: string;
  verified: boolean;
  retryAfter: number;
  expiresAt: number | null;
};
export default function EmailVerification({
  autoSend = false,
  onDone,
}: {
  autoSend?: boolean;
  onDone?: () => void;
}) {
  const user = useStore((s) => s.user);
  const [status, setStatus] = useState<Status | null>(null),
    [code, setCode] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [retryAt, setRetryAt] = useState(0),
    [now, setNow] = useState(Date.now());
  const started = useRef(false);
  const apply = (s: Status) => {
    setStatus(s);
    setRetryAt(Date.now() + s.retryAfter * 1000);
  };
  const send = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const s = await api<Status>("/auth/email/send", "POST", {});
      apply(s);
      setNotice(
        L(
          "Код отправлен. Проверьте входящие и папку «Спам».",
          "Code sent. Check your inbox and spam folder.",
        ),
      );
    } catch (e) {
      setError(t((e as Error).message));
      try {
        apply(await api("/auth/email/status"));
      } catch {}
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void api<Status>("/auth/email/status")
      .then((s) => {
        apply(s);
        if (
          autoSend &&
          s.available &&
          !s.verified &&
          !s.expiresAt &&
          !s.retryAfter
        )
          void send();
      })
      .catch((e) => setError(t(e.message)));
  }, []);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  if (!user || user.guest || !user.email) return null;
  const verified = user.emailVerified || status?.verified;
  const remaining = Math.max(0, Math.ceil((retryAt - now) / 1000));
  return (
    <section className="email-verification">
      <h3>{L("Подтверждение почты", "Verify email")}</h3>
      <p>{user.email}</p>
      {verified ? (
        <p role="status">✓ {L("Почта подтверждена", "Email verified")}</p>
      ) : (
        <>
          {status && !status.available ? (
            <p className="notice">
              {L(
                "Отправка писем пока недоступна. Вы сможете подтвердить почту позже в настройках.",
                "Email delivery is unavailable. You can verify your address later in Settings.",
              )}
            </p>
          ) : (
            <>
              <p>
                {L(
                  "Введите шестизначный код из письма. Он действует 10 минут.",
                  "Enter the six-digit code from the email. It expires in 10 minutes.",
                )}
              </p>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setBusy(true);
                  setError("");
                  try {
                    const { user } = await api("/auth/email/verify", "POST", {
                      code,
                    });
                    useStore.getState().setUser(user);
                    setCode("");
                    setNotice("");
                  } catch (e) {
                    setError(t((e as Error).message));
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <label>
                  {L("Код из письма", "Email code")}
                  <input
                    aria-label="Verification code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                    required
                  />
                </label>
                <button
                  className="primary"
                  disabled={busy || !status?.available}
                >
                  {L("Подтвердить", "Verify")}
                </button>
              </form>
              <button
                className="text-btn"
                type="button"
                disabled={busy || remaining > 0 || !status?.available}
                onClick={() => void send()}
              >
                {remaining
                  ? L(
                      `Повторить через ${remaining} с`,
                      `Resend in ${remaining}s`,
                    )
                  : L("Отправить код", "Send code")}
              </button>
            </>
          )}
        </>
      )}
      {notice && <p role="status">{notice}</p>}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {onDone && (
        <button type="button" className="secondary" onClick={onDone}>
          {verified
            ? L("Продолжить", "Continue")
            : L("Подтвердить позже", "Verify later")}
        </button>
      )}
    </section>
  );
}
