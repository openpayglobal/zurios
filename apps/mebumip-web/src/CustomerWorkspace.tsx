import { useEffect, useState, type FormEvent } from "react";
import { getMeBuMIPApiBase } from "./runtime-api";

type Membership = { tenantId: string; role: string; status: string };
type MetaConnection = { id: string; provider: string; status: string; expiresAt?: string | null; scopes: string[] };
type MetaAsset = { providerAssetId: string; name: string; tasks: string[]; status: string; instagramBusinessAccount?: { id: string; username?: string } };
type Onboarding = {
  tenantId: string;
  connections: MetaConnection[];
  businessProfile: null | { legalName?: string; displayName?: string; industry?: string; countryCode?: string; timezone?: string; website?: string; contactEmail?: string };
  steps: Array<{ id: string; label: string; status: string; phase?: number; objective?: string }>;
  providerReadiness: { metaOAuth: string; message: string; graphApiVersion?: string | null; businessLoginConfigured?: boolean };
  memberCount: number;
};
function csrf(): Record<string, string> {
  const value = document.cookie.split("; ").find((part) => part.startsWith("mebumip_csrf="))?.split("=").slice(1).join("=");
  return value ? { "x-csrf-token": decodeURIComponent(value) } : {};
}
export function CustomerWorkspace() {
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [tenantId, setTenantId] = useState("");
  const [data, setData] = useState<Onboarding | null>(null);
  const [members, setMembers] = useState<Array<{ id: string; userId: string; role: string; status: string }>>([]);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("viewer");
  const [stepUpCode, setStepUpCode] = useState("");
  const [metaStepUpCode, setMetaStepUpCode] = useState("");
  const [assets, setAssets] = useState<MetaAsset[]>([]);
  const [selectedConnectionId, setSelectedConnectionId] = useState("");
  const [teamMessage, setTeamMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [profile, setProfile] = useState({ legalName: "", displayName: "", industry: "", countryCode: "UG", timezone: "Africa/Kampala", website: "", contactEmail: "" });

  async function load(tenant: string) {
    const response = await fetch((await getMeBuMIPApiBase()) + "/v1/workspace/onboarding?tenantId=" + encodeURIComponent(tenant), { credentials: "include" });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error ?? "Unable to load workspace onboarding.");
    setData(body);
    setProfile({ legalName: "", displayName: "", industry: "", countryCode: "UG", timezone: "Africa/Kampala", website: "", contactEmail: "", ...(body.businessProfile ?? {}) });
    const activeConnection = (body.connections ?? []).find((item: MetaConnection) => item.status === "connected");
    setSelectedConnectionId(activeConnection?.id ?? "");
    if (activeConnection?.id) {
      const assetResponse = await fetch((await getMeBuMIPApiBase()) + "/v1/tenants/" + encodeURIComponent(tenant) + "/meta/connections/" + encodeURIComponent(activeConnection.id) + "/assets", { credentials: "include" });
      const assetBody = await assetResponse.json();
      setAssets(assetResponse.ok ? assetBody.items ?? [] : []);
    } else {
      setAssets([]);
    }
    const memberResponse = await fetch((await getMeBuMIPApiBase()) + "/v1/tenants/" + encodeURIComponent(tenant) + "/members", { credentials: "include" });
    const memberBody = await memberResponse.json();
    if (memberResponse.ok) setMembers(memberBody.members ?? []);
  }
  useEffect(() => {
    let active = true;
    void getMeBuMIPApiBase().then((base) => fetch(base + "/v1/auth/me", { credentials: "include" }))
      .then(async (response) => {
        if (!response.ok) throw new Error("Sign in with a customer workspace account to continue.");
        const body = await response.json();
        const list = (body.tenantMemberships ?? []).filter((item: Membership) => item.status === "active");
        if (!active) return;
        setMemberships(list);
        const requestedTenant = new URLSearchParams(window.location.search).get("tenantId");
        const requestedMembership = list.find((item: Membership) => item.tenantId === requestedTenant);
        if (requestedMembership) setTenantId(requestedMembership.tenantId);
        else if (list.length === 1) setTenantId(list[0].tenantId);
        else setTenantId("");
        const metaStatus = new URLSearchParams(window.location.search).get("meta_connection");
        if (metaStatus === "connected") setNotice("Meta account connected. Review the discovered business assets below.");
        else if (metaStatus === "denied") setNotice("Meta authorization was declined; no connection was created.");
        else if (metaStatus === "failed") setNotice("Meta connection could not be completed. Review provider configuration and retry.");
        if (metaStatus || requestedTenant) window.history.replaceState({}, "", window.location.pathname);
      })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Sign in required."); });
    return () => { active = false; };
  }, []);
  useEffect(() => { if (tenantId) { setData(null); setMembers([]); void load(tenantId).catch((cause) => setError(cause instanceof Error ? cause.message : "Unable to load onboarding.")); } }, [tenantId]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch((await getMeBuMIPApiBase()) + "/v1/workspace/onboarding/business-profile", {
        method: "PUT", credentials: "include", headers: { ...csrf(), "content-type": "application/json" },
        body: JSON.stringify({ tenantId, ...profile }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Business profile could not be saved.");
      setNotice("Business profile saved and audited.");
      await load(tenantId);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Save failed."); }
    finally { setBusy(false); }
  }
  async function inviteMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setTeamMessage(""); setError("");
    try {
      const stepUp = await fetch((await getMeBuMIPApiBase()) + "/v1/auth/step-up", {
        method: "POST", credentials: "include", headers: { ...csrf(), "content-type": "application/json" },
        body: JSON.stringify({ code: stepUpCode }),
      });
      const stepUpBody = await stepUp.json();
      if (!stepUp.ok) throw new Error(stepUpBody.error ?? "MFA step-up verification failed.");
      const response = await fetch((await getMeBuMIPApiBase()) + "/v1/tenants/" + encodeURIComponent(tenantId) + "/invitations", {
        method: "POST", credentials: "include", headers: { ...csrf(), "content-type": "application/json" },
        body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Team invitation failed.");
      setTeamMessage("Invitation sent to " + body.email + ". It expires in 72 hours.");
      setInviteEmail(""); setStepUpCode("");
      const latest = await fetch((await getMeBuMIPApiBase()) + "/v1/tenants/" + encodeURIComponent(tenantId) + "/members", { credentials: "include" });
      if (latest.ok) { const result = await latest.json(); setMembers(result.members ?? []); }
    } catch (cause) { setTeamMessage(cause instanceof Error ? cause.message : "Team invitation failed."); }
    finally { setBusy(false); }
  }

  async function verifyMetaStepUp(base: string): Promise<void> {
    if (!metaStepUpCode) throw new Error("Enter your authenticator code to continue.");
    const stepUp = await fetch(base + "/v1/auth/step-up", {
      method: "POST", credentials: "include", headers: { ...csrf(), "content-type": "application/json" },
      body: JSON.stringify({ code: metaStepUpCode }),
    });
    const body = await stepUp.json();
    if (!stepUp.ok) throw new Error(body.error ?? "MFA step-up verification failed.");
  }

  async function connectMeta() {
    setBusy(true); setError(""); setNotice("");
    try {
      if (!tenantId) throw new Error("Choose a business workspace first.");
      const base = await getMeBuMIPApiBase();
      await verifyMetaStepUp(base);
      const response = await fetch(base + "/v1/tenants/" + encodeURIComponent(tenantId) + "/meta/oauth/start", {
        method: "POST", credentials: "include", headers: { ...csrf(), "content-type": "application/json" },
        body: JSON.stringify({}),
      });
      const body = await response.json();
      if (!response.ok || typeof body.authorizationUrl !== "string") throw new Error(body.error ?? "Meta connection is unavailable.");
      window.location.assign(body.authorizationUrl);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Meta connection is unavailable."); }
    finally { setBusy(false); }
  }

  async function discoverMetaAssets(connectionId: string) {
    setBusy(true); setError(""); setNotice("");
    try {
      const base = await getMeBuMIPApiBase();
      await verifyMetaStepUp(base);
      const response = await fetch(base + "/v1/tenants/" + encodeURIComponent(tenantId) + "/meta/connections/" + encodeURIComponent(connectionId) + "/assets/discover", {
        method: "POST", credentials: "include", headers: { ...csrf(), "content-type": "application/json" },
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Meta asset discovery failed.");
      setAssets(body.items ?? []);
      setNotice("Meta assets refreshed. " + (body.discovered ?? 0) + " Facebook Pages discovered.");
      setMetaStepUpCode("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Meta asset discovery failed."); }
    finally { setBusy(false); }
  }

  async function disconnectMeta(connectionId: string) {
    setBusy(true); setError(""); setNotice("");
    try {
      const base = await getMeBuMIPApiBase();
      await verifyMetaStepUp(base);
      const response = await fetch(base + "/v1/tenants/" + encodeURIComponent(tenantId) + "/meta/connections/" + encodeURIComponent(connectionId), {
        method: "DELETE", credentials: "include", headers: { ...csrf() },
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Meta disconnection failed.");
      setMetaStepUpCode("");
      setNotice("Meta connection removed. Remote revocation: " + (body.remoteRevocation ?? "not_attempted") + ".");
      await load(tenantId);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Meta disconnection failed."); }
    finally { setBusy(false); }
  }

  return <section className="customer-workflow">
    <div className="welcome"><div><div className="eyebrow">CUSTOMER WORKSPACE · ONBOARDING</div><h1>Set up your business workspace</h1><p>Complete your business profile, invite your team and connect approved business assets. Each step is recorded against your workspace.</p></div></div>
    {error && <p className="api-error" role="alert">{error}</p>}
    {notice && <p className="api-online" role="status">{notice}</p>}
    {!memberships.length ? <div className="empty-panel"><h2>Workspace access required</h2><p>Sign in with an invited customer account. If you do not yet have access, request it through the Zuri OS access workflow. Platform administration does not automatically grant a customer membership.</p></div> : <>
      <div className="panel">
        <label>Active business workspace <select value={tenantId} onChange={(event) => setTenantId(event.target.value)} required><option value="">Choose a workspace…</option>{memberships.map((membership) => <option key={membership.tenantId} value={membership.tenantId}>{membership.tenantId} · {membership.role}</option>)}</select></label>
        <p>Membership-based access only. Changing this selection reloads the workspace-scoped onboarding record.</p>
      </div>
      {data && <div className="panel"><div className="panel-head"><div><h3>Onboarding checklist</h3><p>{data.steps.filter((step) => step.status === "complete").length} of {data.steps.length} steps complete</p></div></div>
        {data.steps.map((step) => <div className="phase-row" key={step.id}><div className="phase-number">{step.phase ?? "•"}</div><div className="phase-copy"><strong>{step.label}</strong><small>{step.objective ? "Objective " + step.objective : step.id}</small></div><span className={"status " + (step.status === "complete" ? "complete" : step.status === "blocked" ? "blocked" : "planned")}>{step.status.replaceAll("_", " ")}</span></div>)}
      </div>}
      <div className="panel">
        <div className="panel-head"><div><h3>Business profile</h3><p>Required workspace information. Changes are validated and audited.</p></div></div>
        <form className="api-auth" onSubmit={saveProfile}>
          {(["legalName","displayName","industry","countryCode","timezone","website","contactEmail"] as const).map((key) => <label key={key}>{key.replace(/([A-Z])/g, " $1")}<input value={profile[key]} required={key !== "website"} onChange={(event) => setProfile((current) => ({ ...current, [key]: key === "countryCode" ? event.target.value.toUpperCase() : event.target.value }))} /></label>)}
          <button type="submit" disabled={busy || !tenantId}>{busy ? "Saving…" : "Save business profile"}</button>
        </form>
      </div>
      <div className="panel">
        <div className="panel-head"><div><h3>Team and access</h3><p>Invite team members with least-privilege roles. Sensitive changes require a fresh MFA step-up.</p></div></div>
        <div className="api-table-wrap"><table><thead><tr><th>Member</th><th>Role</th><th>Status</th></tr></thead><tbody>{members.map((member) => <tr key={member.id}><td>{member.userId}</td><td>{member.role}</td><td>{member.status}</td></tr>)}</tbody></table></div>
        <form className="api-auth" onSubmit={inviteMember}>
          <label>Invitee email<input type="email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} required /></label>
          <label>Role<select value={inviteRole} onChange={(event) => setInviteRole(event.target.value)}><option value="viewer">Viewer</option><option value="publisher">Publisher</option><option value="advertiser">Advertiser</option><option value="support_agent">Support agent</option><option value="tenant_admin">Tenant administrator</option></select></label>
          <label>Authenticator code<input inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={stepUpCode} onChange={(event) => setStepUpCode(event.target.value)} required /></label>
          <button type="submit" disabled={busy || !tenantId}>{busy ? "Sending…" : "Verify MFA and invite"}</button>
        </form>
        {teamMessage && <p role="status">{teamMessage}</p>}
      </div>
      <div className="panel">
        <div className="panel-head"><div><h3>Connect Meta Business</h3><p>Connect a Facebook Business identity and discover its Pages and linked Instagram Professional accounts.</p></div></div>
        <p>{data?.providerReadiness.message ?? "Checking provider readiness…"}</p>
        {data?.providerReadiness.graphApiVersion && <p>Configured Graph API version: {data.providerReadiness.graphApiVersion}</p>}
        <label>Authenticator code for Meta actions<input inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={metaStepUpCode} onChange={(event) => setMetaStepUpCode(event.target.value)} /></label>
        <button type="button" disabled={busy || !tenantId || data?.providerReadiness.metaOAuth !== "ready" || metaStepUpCode.length !== 6} onClick={() => void connectMeta()}>Verify MFA and connect Meta</button>
        {(data?.connections ?? []).filter((connection) => connection.status === "connected").map((connection) => <div className="phase-row" key={connection.id}>
          <div className="phase-copy"><strong>Meta business connection</strong><small>{connection.scopes.join(", ") || "Permissions not returned"}</small></div>
          <span className="status complete">connected</span>
          <button type="button" disabled={busy || metaStepUpCode.length !== 6} onClick={() => { setSelectedConnectionId(connection.id); void discoverMetaAssets(connection.id); }}>Discover assets</button>
          <button type="button" disabled={busy || metaStepUpCode.length !== 6} onClick={() => void disconnectMeta(connection.id)}>Disconnect</button>
        </div>)}
        {assets.length > 0 && <div className="api-table-wrap"><table><thead><tr><th>Facebook Page</th><th>Instagram Business</th><th>Availability</th></tr></thead><tbody>{assets.map((asset) => <tr key={asset.providerAssetId}><td>{asset.name}<small>{asset.tasks.join(", ")}</small></td><td>{asset.instagramBusinessAccount?.username ?? (asset.instagramBusinessAccount?.id ? "Linked account" : "Not linked")}</td><td>{asset.status}</td></tr>)}</tbody></table></div>}
        {data?.providerReadiness.metaOAuth !== "ready" && <button type="button" disabled>Meta connection unavailable until MAC provider prerequisites are complete</button>}
      </div>
    </>}
  </section>;
}
