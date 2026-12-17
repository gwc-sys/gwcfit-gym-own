import { Lock, ShieldCheck } from "lucide-react";
import { Badge } from "../components/ui";
import type { User } from "../types";

export function ProfilePage({ user }: { user: User }) {
  return (
    <div className="two-col">
      <section className="panel" style={{ textAlign: "center", padding: "36px 24px" }}>
        <div className="brand-mark" style={{ margin: "0 auto 16px" }}>
          <ShieldCheck size={28} />
        </div>
        <h2 style={{ margin: "0 0 4px", fontSize: 22 }}>{user.full_name}</h2>
        <p className="muted" style={{ margin: "0 0 14px" }}>
          {user.email}
        </p>
        <div className="actions-row" style={{ justifyContent: "center" }}>
          <Badge value="super_admin" />
          <Badge value="protected" />
        </div>
        <div className="login-boundary-note" style={{ textAlign: "left", marginTop: 24 }}>
          <Lock size={16} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>
            Super Admin profile and password mutations are blocked in both UI and API by design. Credentials can only
            be rotated through controlled backend deployment scripts.
          </span>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Effective Platform Permissions</h2>
            <p>RBAC capabilities bound to this isolated Super Admin session</p>
          </div>
        </div>
        <div className="actions-row" style={{ gap: 8 }}>
          {user.permissions.map((perm) => (
            <Badge key={perm} value={perm} />
          ))}
        </div>
      </section>
    </div>
  );
}
