import { useState } from "react";
import { ShieldCheck, Lock, User } from "lucide-react";
import { useRole } from "@/contexts/RoleContext";

export default function Login() {
  const { login } = useRole();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await login(username.trim(), password);
      setPassword("");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Dang nhap that bai. Vui long thu lai.";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md glass-card border border-border/70 rounded-2xl p-6 shadow-xl">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center">
            <ShieldCheck size={20} />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-foreground">FoxScore UA Dashboard</h1>
            <p className="text-xs text-muted-foreground">Đăng nhập để tiếp tục</p>
          </div>
        </div>

        <form className="space-y-4" onSubmit={handleSubmit}>
          <label className="block">
            <span className="text-xs text-muted-foreground mb-1 block">Username</span>
            <div className="flex items-center gap-2 bg-secondary border border-border rounded-lg px-3">
              <User size={15} className="text-muted-foreground" />
              <input
                className="bg-transparent w-full py-2.5 text-sm text-foreground outline-none"
                value={username}
                onChange={event => setUsername(event.target.value)}
                autoComplete="username"
                required
              />
            </div>
          </label>

          <label className="block">
            <span className="text-xs text-muted-foreground mb-1 block">Password</span>
            <div className="flex items-center gap-2 bg-secondary border border-border rounded-lg px-3">
              <Lock size={15} className="text-muted-foreground" />
              <input
                type="password"
                className="bg-transparent w-full py-2.5 text-sm text-foreground outline-none"
                value={password}
                onChange={event => setPassword(event.target.value)}
                autoComplete="current-password"
                required
              />
            </div>
          </label>

          {error && <p className="text-xs text-red-400">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition disabled:opacity-60"
          >
            {submitting ? "Đang đăng nhập..." : "Đăng nhập"}
          </button>
        </form>

        <p className="text-[11px] text-muted-foreground mt-4 leading-relaxed">
          Tài khoản khởi tạo mặc định: admin, editor, viewer. Hãy đổi mật khẩu khi vào môi trường production.
        </p>
      </div>
    </div>
  );
}
