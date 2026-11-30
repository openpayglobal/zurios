import {useCallback,useEffect,useMemo,useRef,useState,type FormEvent,type ReactNode} from "react";
import {DemoCredentials} from "./DemoCredentials.js";
import {
 ArrowDownToLine,ArrowRight,Blocks,Building2,Check,ChevronDown,Command,FileSearch,Grid2X2,
 KeyRound,Layers3,LockKeyhole,LogOut,Menu,RefreshCw,Settings2,ShieldCheck,UserPlus,Users,
 X,AlertTriangle,Mail,CheckCircle2
} from "lucide-react";

declare global {
 interface ImportMetaEnv { readonly VITE_API_BASE_URL?: string; readonly VITE_DEMO_MODE?: string; readonly VITE_VERCEL_ENV?: string; readonly VITE_DEMO_PASSWORD?: string }
 interface ImportMeta { readonly env: ImportMetaEnv }
}

function isExactHttpsOrigin(value:unknown):value is string{
 if(typeof value!=="string"||value.length>512)return false;
 try{const url=new URL(value);return url.protocol==="https:"&&url.origin===value&&!url.username&&!url.password&&url.pathname==="/"&&!url.search&&!url.hash;}catch{return false;}
}
const DEFAULT_API_BOOTSTRAP_BASE="https://zurios-api-openpayglobal-5300s-projects.vercel.app";
const deploymentEnvironment=import.meta.env.VITE_VERCEL_ENV??(import.meta.env.DEV?"development":"production");
const configuredApiBase=isExactHttpsOrigin(import.meta.env.VITE_API_BASE_URL)?import.meta.env.VITE_API_BASE_URL:"";
const API_BOOTSTRAP_BASE=DEFAULT_API_BOOTSTRAP_BASE;
let API_BASE=import.meta.env.DEV?"http://localhost:4000":deploymentEnvironment==="preview"?configuredApiBase:(configuredApiBase||DEFAULT_API_BOOTSTRAP_BASE);
let apiBasePromise:Promise<string>|null=null;
let apiBaseCachedAt=0;
async function getApiBase():Promise<string>{
 if(apiBasePromise&&Date.now()-apiBaseCachedAt<30_000)return apiBasePromise;
 apiBaseCachedAt=Date.now();
 apiBasePromise=(async()=>{try{const response=await fetch(API_BOOTSTRAP_BASE+"/platform/public/runtime-config",{cache:"no-store",signal:AbortSignal.timeout(5_000)});if(response.ok){const runtime=await response.json();const origin=runtime?.apiOrigins?.zuriOs;const approvedOrigins=runtime?.allowedOrigins;if(deploymentEnvironment==="production"&&isExactHttpsOrigin(origin)&&Array.isArray(approvedOrigins)&&approvedOrigins.includes(window.location.origin))API_BASE=origin;}}catch{}if(!API_BASE)throw new Error("ZURI_OS_PREVIEW_API_ORIGIN_NOT_CONFIGURED");return API_BASE;})();
 return apiBasePromise;
}
type View="overview"|"organizations"|"identity"|"governance"|"audit"|"breakglass"|"configuration"|"infrastructure"|"tenants"|"access";
type Principal={userId:string;tenantId:string;membershipId:string;roleKeys:string[];permissions:string[];platformPermissions?:string[]};
type Session={accessToken:string;refreshToken:string;sessionId:string};
type WorkspaceOption={tenantId:string;slug:string;displayName:string;legalName:string;membershipId:string;roleKeys:string[];organizationIds:string[];locationIds:string[]};
type OrganizationRow={organizationId:string;name:string;code:string;type:string;status:string};
type LocationRow={locationId:string;name:string;code:string;type:string;organizationId:string;status:string};
type MembershipRow={membershipId:string;status:string};
type UserRow={userId:string;displayName:string;emailNormalized:string;memberships?:MembershipRow[];status:string};
type ApprovalRow={requestId:string;action:string;targetType:string;targetId:string;reason:string;requestedBy:string;createdAt:string;status:string};
type AuditEventRow={eventId:string;action:string;resourceType:string;resourceId?:string;actor?:{userId?:string;service?:string};occurredAt?:string;outcome:string};
type BreakGlassGrantRow={grantId:string;userId:string;permissionKeys?:string[];expiresAt:string;approvedBy:string;status:string};
type ConfigRow={key:string;value:string|number|boolean|null};
type TenantRow={tenantId:string;displayName:string;slug:string;status:string};
type AccessRequestRow={requestId:string;displayName:string;organizationName:string;emailNormalized:string;requestNote?:string;requestedAt:string};
type OverviewData={scope:string;generatedAt:string;counts?:Record<string,number|null>;governance?:{pendingApprovals:number;recentAuditEvents:number};events?:{pending:number;deadLettered:number}};
type ManagedSigningKey={id:string;name:string;status:string;purpose:string;algorithm:string;environment:string;keyId:string;projectId:string};
type ProviderStatus={status?:string;configured?:boolean};
type InfrastructureInventory={
 generatedAt:string;
 environment:string;
 database:{configured:boolean;topology:{replicaSet:boolean;writablePrimary:boolean;transactionsAvailable:boolean};source:string;note:string};
 keyrings:{
  workloadIdentity:{managedSigning:ManagedSigningKey[];status:string};
  userSessionJwt:{managedSigning:ManagedSigningKey[];status:string;legacyConfigured:boolean;legacyAlgorithm:string};
  auditSigning:{managedSigning:ManagedSigningKey[];status:string;configured:boolean};
  mfaEncryption:{configured:boolean;status:string;source:string};
 };
 apiOrigins:{items:string[];status:string;apiOrigins:{zuriOs:string;mebumip:string};revision:number;source:string};
 providers:Record<string,ProviderStatus>;
 secretStore:{status:string;reason:string};
};
type RuntimeConfig={revision:number;allowedOrigins:string[];apiOrigins:{zuriOs:string;mebumip:string};publicSettings:{accessRequestsEnabled:boolean;privacyNoticeUrl:string|null;[key:string]:unknown}};
type MacSecretMetadata={secretId:string;version:number;allowedServices:string[];environment:string;updatedAt?:string;revokedAt?:string};
type InfrastructureViewData={data?:InfrastructureInventory;runtimeConfig?:RuntimeConfig|null;secrets?:MacSecretMetadata[]};
type ViewPayload={
 data?:unknown;
 organizations?:{data?:OrganizationRow[]};
 locations?:{data?:LocationRow[]};
 runtimeConfig?:RuntimeConfig|null;
};
type InfrastructureEnvelope={data:InfrastructureInventory};
type RuntimeConfigEnvelope={data:RuntimeConfig};
type SecretListEnvelope={data:MacSecretMetadata[]};
type RuntimeConfigUpdateResult={revision:number};
type SecretMutationResult={version:number};

const navigation:Array<{id:View;label:string;icon:typeof Grid2X2;permission?:string;platform?:string}>= [
 {id:"overview",label:"Overview",icon:Grid2X2,permission:"platform.admin.overview.read"},
 {id:"organizations",label:"Organizations",icon:Building2,permission:"platform.organizations.read"},
 {id:"identity",label:"Identity & users",icon:Users,permission:"platform.users.read"},
 {id:"governance",label:"Governance & approvals",icon:ShieldCheck,permission:"platform.approvals.read"},
 {id:"audit",label:"Audit centre",icon:FileSearch,permission:"platform.audit.read"},
 {id:"breakglass",label:"Break-glass",icon:KeyRound,permission:"platform.breakglass.read"},
 {id:"configuration",label:"Configuration",icon:Settings2,permission:"platform.configuration.read"},
 {id:"infrastructure",label:"Infrastructure & secrets",icon:KeyRound,platform:"platform.configuration.read"},
 {id:"tenants",label:"Tenant directory",icon:Layers3,platform:"platform.tenants.read"},
 {id:"access",label:"Access requests",icon:Mail,platform:"platform.tenants.read"}
];
function cn(...values:Array<string|false|undefined>){return values.filter(Boolean).join(" ");}
function Panel({children,className=""}:{children:ReactNode;className?:string}){
 return <section className={cn("rounded-2xl border border-white/[0.08] bg-[#111d2e]/85 shadow-[0_18px_55px_rgba(0,0,0,.12)]",className)}>{children}</section>;
}
function SectionTitle({eyebrow,title,description,action}:{eyebrow:string;title:string;description:string;action?:ReactNode}){
 return <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><p className="text-[10px] font-semibold uppercase tracking-[.2em] text-cyan-200/80">{eyebrow}</p><h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-100 md:text-3xl">{title}</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">{description}</p></div>{action}</div>;
}
function Button({children,onClick,disabled=false,variant="primary",type="button"}:{children:ReactNode;onClick?:()=>void;disabled?:boolean;variant?:"primary"|"secondary"|"danger";type?:"button"|"submit"}){
 const styles={primary:"border-cyan-200/20 bg-cyan-200/[0.12] text-cyan-100 hover:bg-cyan-200/[0.18]",secondary:"border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]",danger:"border-rose-300/20 bg-rose-300/[0.08] text-rose-200 hover:bg-rose-300/[0.14]"};
 return <button type={type} onClick={onClick} disabled={disabled} className={cn("inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40",styles[variant])}>{children}</button>;
}
function Input({label,value,onChange,placeholder="",type="text",required=false}:{label:string;value:string;onChange:(value:string)=>void;placeholder?:string;type?:string;required?:boolean}){
 return <label className="block"><span className="mb-2 block text-xs font-medium text-slate-400">{label}</span><input type={type} required={required} value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder} className="w-full rounded-xl border border-white/10 bg-[#0a1422] px-3.5 py-3 text-sm text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-cyan-200/40 focus:ring-2 focus:ring-cyan-200/10"/></label>;
}
function Status({value}:{value:string}){
 const good=["active","executed","approved","sent","published"].includes(value.toLowerCase());
 const bad=["failed","rejected","revoked","dead_letter","suspended","expired"].includes(value.toLowerCase());
 return <span className={cn("inline-flex rounded-full border px-2.5 py-1 text-[10px] font-medium",good?"border-emerald-300/20 bg-emerald-300/[0.07] text-emerald-200":bad?"border-rose-300/20 bg-rose-300/[0.07] text-rose-200":"border-amber-200/15 bg-amber-200/[0.06] text-amber-100")}>{value.replaceAll("_"," ")}</span>;
}
function Empty({label}:{label:string}){return <div className="rounded-xl border border-dashed border-white/10 px-5 py-10 text-center text-sm text-slate-500">{label}</div>;}
function ErrorBanner({message}:{message:string}){return message?<div className="mb-5 flex items-start gap-2 rounded-xl border border-rose-300/20 bg-rose-300/[0.06] px-4 py-3 text-xs leading-5 text-rose-200"><AlertTriangle size={15} className="mt-0.5 shrink-0"/>{message}</div>:null;}
function Loading(){return <div className="flex items-center gap-2 py-10 text-sm text-slate-500"><RefreshCw size={15} className="animate-spin"/> Loading platform data…</div>;}
export default function App(){
 const [session,setSession]=useState<Session|null>(null);
 const [principal,setPrincipal]=useState<Principal|null>(null);
 const [view,setView]=useState<View>("overview");
 const [loading,setLoading]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [viewData,setViewData]=useState<Record<string,unknown>>({});
 const [workspaceOptions,setWorkspaceOptions]=useState<WorkspaceOption[]>([]);
 const [workspaceSelectionToken,setWorkspaceSelectionToken]=useState("");
 const [availableWorkspaces,setAvailableWorkspaces]=useState<WorkspaceOption[]>([]);
 const [workspaceMenuOpen,setWorkspaceMenuOpen]=useState(false);
 const [email,setEmail]=useState("");
 const [password,setPassword]=useState("");
 const [challengeToken,setChallengeToken]=useState("");
 const [mfaCode,setMfaCode]=useState("");
 const [accessRequestOpen,setAccessRequestOpen]=useState(false);
 const [publicConfig,setPublicConfig]=useState<{accessRequestsEnabled:boolean;privacyNoticeUrl:string|null}>({accessRequestsEnabled:false,privacyNoticeUrl:null});
 const [accessRequestSubmitted,setAccessRequestSubmitted]=useState(false);
 const [accessRequestName,setAccessRequestName]=useState("");
 const [accessRequestOrganization,setAccessRequestOrganization]=useState("");
 const [accessRequestNote,setAccessRequestNote]=useState("");
 const [busy,setBusy]=useState(false);
 const [mobileNav,setMobileNav]=useState(false);
 const [allowedOriginsDraft,setAllowedOriginsDraft]=useState<string[]>([]);
 const [originInput,setOriginInput]=useState("");
 const [zuriApiOriginDraft,setZuriApiOriginDraft]=useState("");
 const [mebumipApiOriginDraft,setMebumipApiOriginDraft]=useState("");
 const [privacyNoticeUrlDraft,setPrivacyNoticeUrlDraft]=useState("");
 const [accessRequestsEnabledDraft,setAccessRequestsEnabledDraft]=useState(false);
 const [runtimeSaveMessage,setRuntimeSaveMessage]=useState("");
 const [secretIdDraft,setSecretIdDraft]=useState("");
 const [secretValueDraft,setSecretValueDraft]=useState("");
 const [secretServicesDraft,setSecretServicesDraft]=useState<string[]>(["zuri-mebumip-api"]);
 const [secretReasonDraft,setSecretReasonDraft]=useState("Provisioned through MAC secret vault after owner review");
 const [secretActionMessage,setSecretActionMessage]=useState("");
 const [secretBusy,setSecretBusy]=useState(false);
 const [stepUpOpen,setStepUpOpen]=useState(false);
 const [stepUpPassword,setStepUpPassword]=useState("");
 const [stepUpCode,setStepUpCode]=useState("");
 const [stepUpBusy,setStepUpBusy]=useState(false);
 const [stepUpEnrollment,setStepUpEnrollment]=useState<{secret:string;otpauthUrl:string;recoveryCodes?:string[];confirmed:boolean}|null>(null);
 const [enrollmentCode,setEnrollmentCode]=useState("");
 const refreshPromise=useRef<Promise<string>|null>(null);
 const stepUpResolver=useRef<((approved:boolean)=>void)|null>(null);
 const stepUpPromise=useRef<Promise<boolean>|null>(null);
 useEffect(()=>{let active=true;void getApiBase().then(base=>fetch(base+"/auth/public-config",{credentials:"include"})).then(response=>response.ok?response.json():null).then(value=>{if(active&&value)setPublicConfig({accessRequestsEnabled:value.accessRequestsEnabled===true,privacyNoticeUrl:typeof value.privacyNoticeUrl==="string"?value.privacyNoticeUrl:null});}).catch(()=>{});return()=>{active=false;};},[]);


 const saveSession=useCallback((value:Session)=>{setSession(value);setError("");setNotice("");setWorkspaceOptions([]);setWorkspaceSelectionToken("");setAccessRequestOpen(false);setAccessRequestSubmitted(false);},[]);
 const clearSession=useCallback(()=>{stepUpResolver.current?.(false);stepUpResolver.current=null;stepUpPromise.current=null;setStepUpOpen(false);setStepUpPassword("");setStepUpCode("");setStepUpEnrollment(null);setEnrollmentCode("");setSession(null);setPrincipal(null);setViewData({});setChallengeToken("");setPassword("");setWorkspaceOptions([]);setWorkspaceSelectionToken("");setAvailableWorkspaces([]);setWorkspaceMenuOpen(false);setAccessRequestOpen(false);setAccessRequestSubmitted(false);setAccessRequestName("");setAccessRequestOrganization("");setAccessRequestNote("");},[]);
 const refreshAccessToken=useCallback(async()=>{
  if(!session)throw new Error("Your session has expired. Sign in again.");
  if(!refreshPromise.current){
   refreshPromise.current=(async()=>{
    const response=await fetch((await getApiBase())+"/auth/refresh",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({sessionId:session.sessionId,refreshToken:session.refreshToken})});
    if(!response.ok)throw new Error("Your session has expired. Sign in again.");
    const value=await response.json() as Session;
    saveSession(value);return value.accessToken;
   })().finally(()=>{refreshPromise.current=null;});
  }
  return refreshPromise.current;
 },[session,saveSession]);
 const requestMfaStepUp=useCallback(()=>{
  if(!stepUpPromise.current){
   stepUpPromise.current=new Promise<boolean>(resolve=>{stepUpResolver.current=resolve;setStepUpOpen(true);}).finally(()=>{stepUpPromise.current=null;});
  }
  return stepUpPromise.current;
 },[]);
 const api=useCallback(async <T = Record<string,unknown>,>(path:string,init:RequestInit={}):Promise<T>=>{
  if(!session)throw new Error("Sign in to continue.");
  const send=async(token:string)=>fetch((await getApiBase())+path,{...init,headers:{...(init.body?{"content-type":"application/json"}:{}),...(init.headers??{}),authorization:"Bearer "+token}});
  let accessToken=session.accessToken,response=await send(accessToken);
  if(response.status===401){
   try{accessToken=await refreshAccessToken();response=await send(accessToken);}catch{clearSession();throw new Error("Your session expired. Please sign in again.");}
  }
  if(response.status===403){
   const body=await response.clone().json().catch(()=>null);
   if(body?.error==="MFA_STEP_UP_REQUIRED"){
    const approved=await requestMfaStepUp();
    if(!approved)throw new Error("MFA_STEP_UP_CANCELLED");
    response=await send(accessToken);
   }
  }
  if(!response.ok){
   let message="Request failed ("+response.status+")";
   try{const body=await response.json();if(body.error)message=String(body.error);}catch{}
   throw new Error(message);
  }
  if(response.status===204)return null as T;
  return await response.json() as T;
 },[session,refreshAccessToken,clearSession,requestMfaStepUp]);

 const loadPrincipal=useCallback(async()=>{
  try{
   const result=await api<{principal:Principal}>("/auth/me");
   setPrincipal(result.principal);
   const workspaceResult=await api<{workspaces:WorkspaceOption[]}>("/auth/workspaces");
   setAvailableWorkspaces(workspaceResult.workspaces);
  }catch(e){setError(e instanceof Error?e.message:"Unable to load identity.");}
 },[api]);
 useEffect(()=>{if(session&&!principal)void loadPrincipal();},[session,principal,loadPrincipal]);

 const loadView=useCallback(async(target:View)=>{
  if(!session)return;
  setLoading(true);setError("");
  try{
   let result:unknown;
   if(target==="overview")result=await api("/v1/platform/admin/overview");
   if(target==="organizations"){
    const [organizations,locations]=await Promise.all([api("/v1/platform/organizations"),api("/v1/platform/locations")]);
    result={organizations,locations};
   }
   if(target==="identity")result=await api("/v1/platform/admin/users");
   if(target==="governance")result=await api("/v1/platform/admin/approvals");
   if(target==="audit")result=await api("/v1/platform/admin/audit-events");
   if(target==="breakglass")result=await api("/v1/platform/admin/break-glass");
   if(target==="configuration")result=await api("/v1/platform/admin/configuration");
   if(target==="infrastructure"){
    const [inventory,runtime,secrets]=await Promise.all([api<InfrastructureEnvelope>("/platform/admin/infrastructure"),api<RuntimeConfigEnvelope>("/platform/admin/runtime-config"),api<SecretListEnvelope>("/platform/admin/secrets")]);
    result={...inventory,runtimeConfig:runtime.data,secrets:secrets.data??[]};
   }
   if(target==="tenants")result=await api("/v1/platform/admin/tenants");
   if(target==="access")result=await api("/platform/admin/access-requests?status=pending");
   setViewData(previous=>({...previous,[target]:result}));
  }catch(e){setError(e instanceof Error?e.message:"Unable to load this workspace.");}
  finally{setLoading(false);}
 },[api,session]);
 useEffect(()=>{if(session&&principal)void loadView(view);},[session,principal,view,loadView]);

 const login=async(event:FormEvent)=>{
  event.preventDefault();setBusy(true);setError("");
  try{
   const response=await fetch((await getApiBase())+"/auth/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({email,password})});
   const result=await response.json();
   if(!response.ok)throw new Error(result.error??"Sign-in failed.");
   if(result.mfaRequired){setChallengeToken(result.challengeToken);setNotice("Enter the current authenticator code to finish signing in.");}
   else if(result.workspaceSelectionRequired){setWorkspaceOptions(result.workspaces??[]);setWorkspaceSelectionToken(result.selectionToken??"");}
   else if(result.accessRequestAvailable&&publicConfig.accessRequestsEnabled){setAccessRequestOpen(true);setNotice("Your identity is verified, but no active workspace is assigned. You can request access here.");}
   else if(result.accessRequestAvailable){setNotice("Your identity is verified, but no active workspace is assigned. Public access requests are currently disabled.");}
   else saveSession(result as Session);
  }catch(e){setError(e instanceof Error?e.message:"Sign-in failed.");}
  finally{setBusy(false);}
 };
 const verifyMfa=async(event:FormEvent)=>{
  event.preventDefault();setBusy(true);setError("");
  try{
   const response=await fetch((await getApiBase())+"/auth/mfa/verify",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({challengeToken,code:mfaCode})});
   const result=await response.json();if(!response.ok)throw new Error(result.error??"MFA verification failed.");
   if(result.workspaceSelectionRequired){setWorkspaceOptions(result.workspaces??[]);setWorkspaceSelectionToken(result.selectionToken??"");}
   else if(result.accessRequestAvailable){setAccessRequestOpen(true);setNotice("Your identity is verified, but no active workspace is assigned. You can request access here.");}
   else saveSession(result as Session);
   setChallengeToken("");setMfaCode("");
  }catch(e){setError(e instanceof Error?e.message:"MFA verification failed.");}
  finally{setBusy(false);}
 };
 const submitMfaStepUp=async(event:FormEvent)=>{
  event.preventDefault();if(!session)return;setStepUpBusy(true);setError("");
  try{
   const response=await fetch((await getApiBase())+"/auth/mfa/step-up",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+session.accessToken},body:JSON.stringify({password:stepUpPassword,code:stepUpCode})});
   const result=await response.json();
   if(!response.ok&&result.error==="MFA_ENROLLMENT_REQUIRED"){
    const enrollmentResponse=await fetch((await getApiBase())+"/auth/mfa/enroll",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+session.accessToken},body:JSON.stringify({password:stepUpPassword})});
    const enrollment=await enrollmentResponse.json();if(!enrollmentResponse.ok)throw new Error(enrollment.error??"Unable to begin MFA enrollment.");
    setStepUpEnrollment({secret:enrollment.secret,otpauthUrl:enrollment.otpauthUrl,confirmed:false});
    setStepUpCode("");setEnrollmentCode("");setError("MFA enrollment is required before privileged administration. Add this account to your authenticator app.");
    return;
   }
   if(!response.ok)throw new Error(result.error??"MFA step-up failed.");
   setStepUpOpen(false);setStepUpPassword("");setStepUpCode("");setStepUpEnrollment(null);setEnrollmentCode("");setError("");setNotice("Identity re-verified. Privileged administration is enabled for five minutes.");
   stepUpResolver.current?.(true);stepUpResolver.current=null;
  }catch(e){setError(e instanceof Error?e.message:"MFA step-up failed.");}
  finally{setStepUpBusy(false);}
 };
 const confirmStepUpEnrollment=async(event:FormEvent)=>{
  event.preventDefault();if(!session||!stepUpEnrollment)return;setStepUpBusy(true);setError("");
  try{
   const response=await fetch((await getApiBase())+"/auth/mfa/confirm",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+session.accessToken},body:JSON.stringify({password:stepUpPassword,code:enrollmentCode})});
   const result=await response.json();if(!response.ok)throw new Error(result.error??"MFA enrollment confirmation failed.");
   setStepUpEnrollment({...stepUpEnrollment,recoveryCodes:result.recoveryCodes??[],confirmed:true});setEnrollmentCode("");
   setNotice("MFA enrolled. Save your one-time recovery codes, then use a fresh authenticator code for this action.");
  }catch(e){setError(e instanceof Error?e.message:"MFA enrollment confirmation failed.");}
  finally{setStepUpBusy(false);}
 };
 const cancelMfaStepUp=()=>{
  setStepUpOpen(false);setStepUpPassword("");setStepUpCode("");setStepUpEnrollment(null);setEnrollmentCode("");stepUpResolver.current?.(false);stepUpResolver.current=null;
 };
 const submitAccessRequest=async(event:FormEvent)=>{
  event.preventDefault();setBusy(true);setError("");
  try{
   const response=await fetch((await getApiBase())+"/auth/access-requests",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({email,displayName:accessRequestName,organizationName:accessRequestOrganization,...(accessRequestNote.trim()?{requestNote:accessRequestNote.trim()}:{})})});
   const result=await response.json();if(!response.ok)throw new Error(result.error??"Unable to submit access request.");
   setAccessRequestSubmitted(true);setNotice(result.message??"Your request has been received.");
  }catch(e){setError(e instanceof Error?e.message:"Unable to submit access request.");}
  finally{setBusy(false);}
 };
 const selectWorkspace=async(tenantId:string)=>{
  if(!workspaceSelectionToken)return;
  setBusy(true);setError("");
  try{
   const response=await fetch((await getApiBase())+"/auth/workspace/select",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({selectionToken:workspaceSelectionToken,tenantId})});
   const result=await response.json();
   if(!response.ok)throw new Error(result.error??"Workspace selection failed.");
   saveSession(result as Session);
  }catch(e){setError(e instanceof Error?e.message:"Workspace selection failed.");}
  finally{setBusy(false);}
 };
 const switchToWorkspace=async(tenantId:string)=>{
  if(!session||tenantId===principal?.tenantId){setWorkspaceMenuOpen(false);return;}
  setBusy(true);setError("");
  try{
   const result=await api<Session>("/auth/workspace/switch",{method:"POST",body:JSON.stringify({tenantId})});
   setPrincipal(null);setViewData({});setView("overview");setWorkspaceMenuOpen(false);saveSession(result);
  }catch(e){setError(e instanceof Error?e.message:"Unable to switch workspace.");}
  finally{setBusy(false);}
 };
 const logout=async()=>{
  try{if(session)await api("/auth/logout",{method:"POST"});}catch{}
  clearSession();setNotice("You have signed out.");
 };

 const allowedNavigation=useMemo(()=>navigation.filter(item=>item.platform?principal?.platformPermissions?.includes(item.platform):!item.permission||principal?.permissions?.includes(item.permission)),[principal]);
 const title=navigation.find(item=>item.id===view)?.label??"Overview";
 const refresh=()=>void loadView(view);
 const idempotency=()=>crypto.randomUUID();
 const infrastructureState=(viewData.infrastructure??{}) as InfrastructureViewData;
 const runtimeConfigState=infrastructureState.runtimeConfig??null;
 useEffect(()=>{
  if(runtimeConfigState){
   setAllowedOriginsDraft(runtimeConfigState.allowedOrigins??[]);
   setZuriApiOriginDraft(runtimeConfigState.apiOrigins?.zuriOs??"");
   setMebumipApiOriginDraft(runtimeConfigState.apiOrigins?.mebumip??"");
   setPrivacyNoticeUrlDraft(runtimeConfigState.publicSettings?.privacyNoticeUrl??"");
   setAccessRequestsEnabledDraft(runtimeConfigState.publicSettings?.accessRequestsEnabled===true);
  }
 },[runtimeConfigState?.revision]);
 const addAllowedOrigin=()=>{
  const value=originInput.trim();
  if(value&&!allowedOriginsDraft.includes(value))setAllowedOriginsDraft(current=>[...current,value]);
  setOriginInput("");
 };
 const saveRuntimeConfig=async()=>{
  if(!runtimeConfigState)return;
  setBusy(true);setRuntimeSaveMessage("");setError("");
  try{
   const result=await api<RuntimeConfigUpdateResult>("/platform/admin/runtime-config",{method:"PUT",headers:{"idempotency-key":idempotency()},body:JSON.stringify({
    allowedOrigins:allowedOriginsDraft,
    apiOrigins:{zuriOs:zuriApiOriginDraft,mebumip:mebumipApiOriginDraft},
    publicSettings:{...runtimeConfigState.publicSettings,accessRequestsEnabled:accessRequestsEnabledDraft,privacyNoticeUrl:privacyNoticeUrlDraft||null},
    reason:"Updated approved origins and public runtime controls through Zuri OS MAC"
   })});
   setRuntimeSaveMessage("Saved revision "+result.revision+". Running API instances refresh their approved-origin cache within five seconds; no redeployment is required.");
   await loadView("infrastructure");
  }catch(cause){setRuntimeSaveMessage(cause instanceof Error?cause.message:"Unable to save runtime configuration.");}
  finally{setBusy(false);}
 };


 const macSecrets=infrastructureState.secrets??[];
 const toggleSecretService=(service:string,checked:boolean)=>setSecretServicesDraft(current=>checked?[...new Set([...current,service])]:current.filter(value=>value!==service));
 const saveMacSecret=async(event:FormEvent)=>{
  event.preventDefault();
  if(secretReasonDraft.trim().length<20||!secretServicesDraft.length)return;
  setSecretBusy(true);setSecretActionMessage("");setError("");
  try{
   const result=await api<SecretMutationResult>("/platform/admin/secrets/"+encodeURIComponent(secretIdDraft.trim()),{
    method:"PUT",headers:{"idempotency-key":idempotency()},
    body:JSON.stringify({value:secretValueDraft,allowedServices:secretServicesDraft,reason:secretReasonDraft.trim()})
   });
   setSecretValueDraft("");setSecretActionMessage("Secret encrypted and stored as version "+result.version+". The plaintext is not available for read-back.");
   await loadView("infrastructure");
  }catch(cause){setSecretActionMessage(cause instanceof Error?cause.message:"Unable to store MAC secret.");}
  finally{setSecretBusy(false);}
 };
 const rotateMacSecret=async(secretId:string)=>{
  if(secretReasonDraft.trim().length<20){setSecretActionMessage("Enter a rotation reason of at least 20 characters first.");return;}
  setSecretBusy(true);setSecretActionMessage("");setError("");
  try{
   const result=await api<SecretMutationResult>("/platform/admin/secrets/"+encodeURIComponent(secretId)+"/rotate",{
    method:"POST",headers:{"idempotency-key":idempotency()},body:JSON.stringify({reason:secretReasonDraft.trim()})
   });
   setSecretActionMessage("Secret "+secretId+" rotated to version "+result.version+".");
   await loadView("infrastructure");
  }catch(cause){setSecretActionMessage(cause instanceof Error?cause.message:"Unable to rotate MAC secret.");}
  finally{setSecretBusy(false);}
 };
 const revokeMacSecret=async(secretId:string)=>{
  if(!window.confirm("Revoke "+secretId+" for all authorized workloads? Existing encrypted history will be retained."))return;
  if(secretReasonDraft.trim().length<20){setSecretActionMessage("Enter a revocation reason of at least 20 characters first.");return;}
  setSecretBusy(true);setSecretActionMessage("");setError("");
  try{
   await api("/platform/admin/secrets/"+encodeURIComponent(secretId),{
    method:"DELETE",headers:{"idempotency-key":idempotency()},body:JSON.stringify({reason:secretReasonDraft.trim()})
   });
   setSecretActionMessage("Secret "+secretId+" revoked. Workload delivery will no longer return it.");
   await loadView("infrastructure");
  }catch(cause){setSecretActionMessage(cause instanceof Error?cause.message:"Unable to revoke MAC secret.");}
  finally{setSecretBusy(false);}
 };

 if(!session||!principal){
  return <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#091321] px-4 py-10 text-slate-100">
   <div className="pointer-events-none absolute -left-28 top-0 h-96 w-96 rounded-full bg-cyan-400/[0.08] blur-3xl"/><div className="pointer-events-none absolute -right-28 bottom-0 h-96 w-96 rounded-full bg-blue-500/[0.08] blur-3xl"/>
   <div className="relative w-full max-w-md">
    <div className="mb-8 flex items-center justify-center gap-3"><div className="rounded-2xl border border-cyan-200/20 bg-cyan-200/10 p-3 text-cyan-100"><Command size={25}/></div><div><p className="text-lg font-semibold tracking-[.18em]">ZURI OS</p><p className="text-[10px] uppercase tracking-[.22em] text-slate-500">Unified operating platform</p></div></div>
    <Panel className="p-7 md:p-8">
     {challengeToken? <><div className="mb-6"><p className="text-[10px] font-semibold uppercase tracking-[.2em] text-cyan-200">Multi-factor authentication</p><h1 className="mt-2 text-2xl font-semibold">Verify your identity</h1><p className="mt-2 text-sm leading-6 text-slate-400">Enter the current code from your authenticator app.</p></div><ErrorBanner message={error}/><form onSubmit={verifyMfa} className="space-y-4"><Input label="Authenticator code or recovery code" value={mfaCode} onChange={setMfaCode} placeholder="000000" required/><Button type="submit" disabled={busy}>{busy?"Verifying…":"Verify and continue"} <ArrowRight size={15}/></Button><button type="button" onClick={()=>{setChallengeToken("");setMfaCode("");}} className="ml-3 text-xs text-slate-500 hover:text-slate-300">Back to sign in</button></form></>:
     accessRequestOpen? <><div className="mb-6"><p className="text-[10px] font-semibold uppercase tracking-[.2em] text-cyan-200">Workspace access</p><h1 className="mt-2 text-2xl font-semibold">{accessRequestSubmitted?"Request received":"Request Zuri OS access"}</h1><p className="mt-2 text-sm leading-6 text-slate-400">{accessRequestSubmitted?"Your request has been recorded for review. This does not create an account, workspace or membership, and does not grant access.":"Tell us how to contact you and which organization needs Zuri OS. We use these details only to assess this request. Requests are reviewed; submitting this form does not create an account or grant access."}{publicConfig.privacyNoticeUrl?"Read our privacy notice before submitting.":"A full privacy notice must be published before production access requests are enabled."}</p>{publicConfig.privacyNoticeUrl&&<a href={publicConfig.privacyNoticeUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs text-cyan-200 underline">Read privacy notice</a>}</div><ErrorBanner message={error}/>{!accessRequestSubmitted? <form onSubmit={submitAccessRequest} className="space-y-4"><Input label="Work email address" value={email} onChange={setEmail} type="email" placeholder="you@organization.com" required/><Input label="Your name" value={accessRequestName} onChange={setAccessRequestName} placeholder="Full name" required/><Input label="Organization or business name" value={accessRequestOrganization} onChange={setAccessRequestOrganization} placeholder="Organization name" required/><Input label="Additional context (optional)" value={accessRequestNote} onChange={setAccessRequestNote} placeholder="What do you need Zuri OS for?"/><Button type="submit" disabled={busy}>{busy?"Submitting…":"Submit access request"} <ArrowRight size={15}/></Button></form>:<div className="rounded-xl border border-cyan-200/20 bg-cyan-200/[0.05] p-4 text-sm text-slate-300">An administrator must review and approve access separately. No workspace or membership has been created automatically.</div>}<button type="button" onClick={()=>{setAccessRequestOpen(false);setAccessRequestSubmitted(false);setError("");}} className="mt-5 text-xs text-slate-500 hover:text-slate-300">Back to sign in</button></>:
     workspaceSelectionToken? <><div className="mb-6"><p className="text-[10px] font-semibold uppercase tracking-[.2em] text-cyan-200">Workspace access</p><h1 className="mt-2 text-2xl font-semibold">Choose your workspace</h1><p className="mt-2 text-sm leading-6 text-slate-400">Your Zuri identity can belong to more than one workspace. Choose where you want to continue.</p></div><ErrorBanner message={error}/>{workspaceOptions.length? <div className="space-y-3">{workspaceOptions.map(workspace=><button key={workspace.membershipId} type="button" disabled={busy} onClick={()=>void selectWorkspace(workspace.tenantId)} className="w-full rounded-xl border border-white/10 bg-white/[0.035] p-4 text-left transition hover:border-cyan-200/30 hover:bg-cyan-200/[0.06] disabled:opacity-50"><span className="flex items-center justify-between gap-3"><span className="font-semibold text-slate-100">{workspace.displayName||workspace.legalName}</span><ArrowRight size={16} className="text-cyan-200"/></span><span className="mt-1 block text-xs text-slate-500">{workspace.roleKeys.join(" · ")||"Workspace member"}</span></button>)}</div>:<div className="rounded-xl border border-dashed border-white/10 px-5 py-8 text-center text-sm leading-6 text-slate-400">Your Zuri identity does not have an active workspace membership yet. Accept a workspace invitation or ask a workspace administrator to grant access.<div className="mt-4"><button type="button" disabled={!publicConfig.accessRequestsEnabled} onClick={()=>{setAccessRequestOpen(true);setAccessRequestSubmitted(false);setError("");}} className="rounded-xl border border-white/10 px-4 py-2.5 text-xs text-slate-300 enabled:hover:border-cyan-200/30 disabled:cursor-not-allowed disabled:opacity-50">Request Zuri OS access{!publicConfig.accessRequestsEnabled?" — not yet enabled":""}</button>{!publicConfig.accessRequestsEnabled&&<p className="mt-2 text-[11px] text-slate-500">Access requests are paused until the privacy notice is published and enabled in MAC.</p>}</div></div>}<button type="button" onClick={()=>{setWorkspaceSelectionToken("");setWorkspaceOptions([]);setPassword("");}} className="mt-5 text-xs text-slate-500 hover:text-slate-300">Back to sign in</button></> : <><div className="mb-6"><p className="text-[10px] font-semibold uppercase tracking-[.2em] text-cyan-200">Secure workspace access</p><h1 className="mt-2 text-2xl font-semibold">Sign in to Zuri OS</h1><p className="mt-2 text-sm leading-6 text-slate-400">Use your Zuri OS identity. You can choose among all workspaces you are authorized to access after signing in.</p></div><ErrorBanner message={error}/><form onSubmit={login} className="space-y-4"><Input label="Email address" value={email} onChange={setEmail} type="email" placeholder="you@organization.com" required/><Input label="Password" value={password} onChange={setPassword} type="password" placeholder="Your password" required/><Button type="submit" disabled={busy}>{busy?"Signing in…":"Sign in securely"} <ArrowRight size={15}/></Button></form><DemoCredentials onSelect={(demoEmail,demoPassword)=>{setEmail(demoEmail);setPassword(demoPassword);setError("");setNotice("Demo credentials filled. Select Sign in securely to continue.");}} /><div className="mt-6 flex items-center gap-2 border-t border-white/[0.07] pt-5 text-[11px] text-slate-500"><LockKeyhole size={14}/> Credentials are sent only to your configured Zuri OS API.</div><button type="button" disabled={!publicConfig.accessRequestsEnabled} onClick={()=>{setAccessRequestOpen(true);setAccessRequestSubmitted(false);setError("");}} className="mt-4 w-full rounded-xl border border-white/10 px-4 py-3 text-sm text-slate-300 transition enabled:hover:border-cyan-200/30 enabled:hover:text-cyan-100 disabled:cursor-not-allowed disabled:opacity-50">Request Zuri OS access{!publicConfig.accessRequestsEnabled?" — not yet enabled":""}</button>{!publicConfig.accessRequestsEnabled&&<p className="mt-2 text-center text-[11px] text-slate-500">The platform administrator must publish an HTTPS privacy notice and enable access requests in MAC.</p>}</>}
    </Panel>
    <p className="mt-5 text-center text-[10px] text-slate-600">OIPTECH / ODEL Developers · Governed by default</p>
   </div>
  </div>;
 }

 const data=(viewData[view]??{}) as ViewPayload;
 const overview=(data.data??undefined) as OverviewData|undefined;
 const orgRows=data.organizations?.data??[];
 const locationRows=data.locations?.data??[];
 const users=(data.data??[]) as UserRow[];
 const approvals=(data.data??[]) as ApprovalRow[];
 const auditEvents=(data.data??[]) as AuditEventRow[];
 const grants=(data.data??[]) as BreakGlassGrantRow[];
 const configRows=(data.data??[]) as ConfigRow[];
 const infrastructure=(data.data as InfrastructureInventory|undefined)??{generatedAt:"",environment:"unknown",database:{configured:false,topology:{replicaSet:false,writablePrimary:false,transactionsAvailable:false},source:"unknown",note:""},keyrings:{workloadIdentity:{managedSigning:[],status:"unknown"},userSessionJwt:{managedSigning:[],status:"unknown",legacyConfigured:false,legacyAlgorithm:"unknown"},auditSigning:{managedSigning:[],status:"unknown",configured:false},mfaEncryption:{configured:false,status:"unknown",source:"unknown"}},apiOrigins:{items:[],status:"unknown",apiOrigins:{zuriOs:"",mebumip:""},revision:0,source:"unknown"},providers:{},secretStore:{status:"unknown",reason:""}};
 const runtimeConfig=data.runtimeConfig??null;
 const tenants=(data.data??[]) as TenantRow[];
 const accessRequests=(data.data??[]) as AccessRequestRow[];

 const submitInvitation=async(event:FormEvent<HTMLFormElement>)=>{
  event.preventDefault();const form=new FormData(event.currentTarget);
  try{
   await api("/v1/platform/admin/users/invitations",{method:"POST",headers:{"idempotency-key":idempotency()},body:JSON.stringify({email:form.get("email"),displayName:form.get("displayName"),organizationIds:[form.get("organizationId")],locationIds:form.get("locationId")?[form.get("locationId")]:[],roleIds:[],reason:form.get("reason")})});
   setNotice("Membership invitation queued for secure delivery.");event.currentTarget.reset();void loadView("identity");
  }catch(e){setError(e instanceof Error?e.message:"Invitation failed.");}
 };
 const decideApproval=async(requestId:string,decision:"approve"|"reject",reason:string)=>{
  try{await api("/v1/platform/admin/approvals/"+requestId+"/"+decision,{method:"POST",headers:{"idempotency-key":idempotency()},body:JSON.stringify({reason})});setNotice(decision==="approve"?"Approval request approved.":"Approval request rejected.");void loadView("governance");}
  catch(e){setError(e instanceof Error?e.message:"Approval action failed.");}
 };
 const reviewAccessRequest=async(requestId:string,status:"reviewed"|"approved"|"declined")=>{
  const reason=window.prompt("Reason for this access-request decision (20+ characters):");
  if(!reason||reason.trim().length<20)return;
  try{
   await api("/platform/admin/access-requests/"+requestId,{method:"PATCH",headers:{"idempotency-key":idempotency()},body:JSON.stringify({status,reason:reason.trim()})});
   setNotice(status==="approved"?"Access request approved for follow-up. No workspace or membership was created.":status==="declined"?"Access request declined.":"Access request marked as reviewed.");
   void loadView("access");
  }catch(e){setError(e instanceof Error?e.message:"Access request review failed.");}
 };
 const revokeGrant=async(grantId:string,reason:string)=>{
  try{await api("/v1/platform/admin/break-glass/"+grantId+"/revoke",{method:"POST",headers:{"idempotency-key":idempotency()},body:JSON.stringify({reason})});setNotice("Emergency grant revoked.");void loadView("breakglass");}
  catch(e){setError(e instanceof Error?e.message:"Grant revocation failed.");}
 };
 const updateConfig=async(event:FormEvent<HTMLFormElement>)=>{
  event.preventDefault();const form=new FormData(event.currentTarget),key=String(form.get("key")),value=form.get("value");
  try{await api("/v1/platform/admin/configuration/"+key,{method:"PUT",headers:{"idempotency-key":idempotency()},body:JSON.stringify({value,reason:form.get("reason")})});setNotice("Tenant configuration updated.");void loadView("configuration");}
  catch(e){setError(e instanceof Error?e.message:"Configuration update failed.");}
 };
 const resendInvitation=async(membershipId:string)=>{
  const reason=window.prompt("Reason for reissuing this invitation (20+ characters):");
  if(!reason||reason.length<20)return;
  try{await api("/v1/platform/admin/users/invitations/"+membershipId+"/resend",{method:"POST",headers:{"idempotency-key":idempotency()},body:JSON.stringify({reason})});setNotice("A new invitation was queued; the previous token is invalid.");void loadView("identity");}
  catch(e){setError(e instanceof Error?e.message:"Invitation resend failed.");}
 };
 const requestMembershipChange=async(event:FormEvent<HTMLFormElement>)=>{
  event.preventDefault();const form=new FormData(event.currentTarget);
  try{await api("/v1/platform/admin/approvals",{method:"POST",headers:{"idempotency-key":idempotency()},body:JSON.stringify({action:"membership.suspend",targetType:"membership",targetId:form.get("membershipId"),payload:{},reason:form.get("reason")})});setNotice("Membership suspension request submitted for independent approval.");event.currentTarget.reset();void loadView("governance");}
  catch(e){setError(e instanceof Error?e.message:"Approval request failed.");}
 };
 const requestStructureChange=async(event:FormEvent<HTMLFormElement>)=>{
  event.preventDefault();const form=new FormData(event.currentTarget),kind=String(form.get("kind")),targetId=String(form.get("targetId"));
  try{await api("/v1/platform/admin/"+kind+"/"+targetId+"/lifecycle-requests",{method:"POST",headers:{"idempotency-key":idempotency()},body:JSON.stringify({reason:form.get("reason")})});setNotice("Structure lifecycle request submitted for independent approval.");event.currentTarget.reset();void loadView("governance");}
  catch(e){setError(e instanceof Error?e.message:"Lifecycle request failed.");}
 };
 const requestTenantLifecycle=async(event:FormEvent<HTMLFormElement>)=>{
  event.preventDefault();const form=new FormData(event.currentTarget),tenantId=String(form.get("tenantId"));
  try{await api("/v1/platform/admin/tenants/"+tenantId+"/lifecycle-requests",{method:"POST",headers:{"idempotency-key":idempotency()},body:JSON.stringify({action:form.get("action"),reason:form.get("reason")})});setNotice("Platform tenant lifecycle request submitted for independent approval.");event.currentTarget.reset();void loadView("governance");}
  catch(e){setError(e instanceof Error?e.message:"Tenant lifecycle request failed.");}
 };
 const createTenant=async(event:FormEvent<HTMLFormElement>)=>{
  event.preventDefault();const form=new FormData(event.currentTarget);
  try{await api("/v1/platform/admin/tenants",{method:"POST",headers:{"idempotency-key":idempotency()},body:JSON.stringify({slug:form.get("slug"),legalName:form.get("legalName"),displayName:form.get("displayName"),defaultLocale:"en",defaultCurrency:"UGX",timezone:"Africa/Kampala",owner:{email:form.get("ownerEmail"),displayName:form.get("ownerName")},reason:form.get("reason")})});setNotice("Tenant provisioned. Initial owner invitation is queued.");event.currentTarget.reset();void loadView("tenants");}
  catch(e){setError(e instanceof Error?e.message:"Tenant provisioning failed.");}
 };

 return <div className="min-h-screen bg-[#091321] text-slate-100">
  <aside className={cn("fixed inset-y-0 left-0 z-30 flex w-72 flex-col border-r border-white/[0.07] bg-[#0d1929] transition-transform xl:translate-x-0",mobileNav?"translate-x-0":"-translate-x-full")}>
   <div className="flex h-[76px] items-center gap-3 border-b border-white/[0.07] px-6"><div className="rounded-xl border border-cyan-300/20 bg-cyan-300/10 p-2 text-cyan-200"><Command size={21}/></div><div><p className="font-semibold tracking-[.16em]">ZURI OS</p><p className="text-[10px] uppercase tracking-[.2em] text-slate-500">Operating platform</p></div><button className="ml-auto text-slate-500 xl:hidden" onClick={()=>setMobileNav(false)}><X size={18}/></button></div>
   <div className="px-4 pt-6"><p className="px-3 text-[10px] font-semibold uppercase tracking-[.2em] text-slate-500">Active workspace</p><button type="button" onClick={()=>setWorkspaceMenuOpen(value=>!value)} aria-expanded={workspaceMenuOpen} className="mt-3 flex w-full items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.035] p-3 text-left hover:border-cyan-200/20"><div className="grid h-9 w-9 place-items-center rounded-lg bg-gradient-to-br from-cyan-300/20 to-blue-500/20 text-cyan-200"><Blocks size={18}/></div><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{availableWorkspaces.find(w=>w.tenantId===principal.tenantId)?.displayName??principal.tenantId}</p><p className="text-[11px] text-slate-500">{principal.platformPermissions?.length?"Platform operator":"Tenant workspace"}</p></div><ChevronDown size={15} className={cn("text-slate-500 transition",workspaceMenuOpen&&"rotate-180")}/></button>{workspaceMenuOpen&&<div className="mt-2 space-y-1 rounded-xl border border-white/[0.08] bg-[#101e30] p-2">{availableWorkspaces.map(workspace=><button key={workspace.membershipId} type="button" disabled={busy} onClick={()=>void switchToWorkspace(workspace.tenantId)} className={cn("w-full rounded-lg px-3 py-2 text-left text-xs transition hover:bg-white/[0.06]",workspace.tenantId===principal.tenantId?"text-cyan-100":"text-slate-300")}><span className="block truncate font-medium">{workspace.displayName||workspace.legalName}</span><span className="mt-1 block text-[10px] text-slate-500">{workspace.roleKeys.join(" · ")||"Member"}</span></button>)}</div>}</div>
   <nav className="mt-7 flex-1 space-y-1 overflow-y-auto px-4"><p className="px-3 pb-3 text-[10px] font-semibold uppercase tracking-[.2em] text-slate-500">Administration</p>{allowedNavigation.map(item=>{const Icon=item.icon;return <button key={item.id} onClick={()=>{setView(item.id);setMobileNav(false);}} className={cn("flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition",view===item.id?"border-cyan-300/15 bg-cyan-300/[0.08] text-cyan-100":"border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-slate-200")}><Icon size={17}/>{item.label}</button>;})}</nav>
   <div className="m-4 rounded-xl border border-white/[0.07] bg-white/[0.025] p-4"><div className="flex items-center gap-2 text-xs text-slate-300"><ShieldCheck size={15}/> Governed workspace</div><p className="mt-2 break-all text-[11px] leading-5 text-slate-500">{principal.userId}</p><button onClick={logout} className="mt-3 flex items-center gap-2 text-xs text-slate-400 hover:text-rose-200"><LogOut size={14}/> Sign out</button></div>
  </aside>
  {mobileNav&&<button aria-label="Close navigation" className="fixed inset-0 z-20 bg-black/60 xl:hidden" onClick={()=>setMobileNav(false)}/>}
  <div className="xl:pl-72">
   <header className="sticky top-0 z-10 flex h-[76px] items-center justify-between border-b border-white/[0.07] bg-[#091321]/90 px-4 backdrop-blur-xl md:px-8">
    <div className="flex items-center gap-3"><button onClick={()=>setMobileNav(true)} className="rounded-lg border border-white/10 p-2 text-slate-400 xl:hidden"><Menu size={17}/></button><div><p className="text-[11px] text-slate-500">Zuri OS / <span className="text-slate-300">{title}</span></p><p className="mt-1 text-sm font-medium">Shared platform administration</p></div></div>
    <div className="flex items-center gap-3"><span className="hidden text-[11px] text-slate-500 md:inline">{principal.roleKeys.join(" · ")||"Platform identity"}</span><button onClick={refresh} className="rounded-lg border border-white/10 p-2 text-slate-400 hover:text-cyan-100" title="Refresh data"><RefreshCw size={16}/></button><div className="grid h-9 w-9 place-items-center rounded-full border border-cyan-200/20 bg-cyan-200/10 text-xs font-semibold text-cyan-100">{principal.userId.slice(0,2).toUpperCase()}</div></div>
   </header>
   <main className="mx-auto max-w-[1500px] px-4 py-7 md:px-8 md:py-10">
    <ErrorBanner message={error}/>{notice&&<div className="mb-5 flex items-center justify-between rounded-xl border border-emerald-300/15 bg-emerald-300/[0.06] px-4 py-3 text-xs text-emerald-200"><span className="flex items-center gap-2"><CheckCircle2 size={15}/>{notice}</span><button onClick={()=>setNotice("")}><X size={14}/></button></div>}
    {loading&&!viewData[view]?<Loading/>:null}
    {view==="overview"&&<><SectionTitle eyebrow="Platform foundation" title="Operations overview" description="Live tenant-scoped metrics from Zuri OS shared platform services." action={<Button variant="secondary" onClick={refresh}><RefreshCw size={14}/> Refresh</Button>}/>{overview&&<><div className="mb-5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500"><span className="rounded-full border border-cyan-200/15 bg-cyan-200/[0.05] px-2.5 py-1 text-cyan-200">{overview.scope}</span><span>Generated {new Date(overview.generatedAt).toLocaleString()}</span></div><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Object.entries(overview.counts??{}).map(([label,value])=><Panel key={label} className="p-5"><p className="text-xs capitalize text-slate-500">{label.replaceAll(/([A-Z])/g," $1")}</p><p className="mt-3 text-3xl font-semibold tracking-tight">{value===null?"—":String(value)}</p><p className="mt-1 text-[10px] text-slate-600">Current workspace</p></Panel>)}</div><div className="mt-5 grid gap-4 lg:grid-cols-2"><Panel className="p-5"><h2 className="text-sm font-semibold">Governance activity</h2>{overview.governance?<div className="mt-5 grid grid-cols-2 gap-4"><div><p className="text-2xl font-semibold">{overview.governance.pendingApprovals}</p><p className="mt-1 text-xs text-slate-500">Pending approvals</p></div><div><p className="text-2xl font-semibold">{overview.governance.recentAuditEvents}</p><p className="mt-1 text-xs text-slate-500">Audit events · 24h</p></div></div>:<p className="mt-4 text-xs text-slate-500">Tenant-wide governance metrics require the corresponding overview permission.</p>}</Panel><Panel className="p-5"><h2 className="text-sm font-semibold">Event delivery</h2>{overview.events?<div className="mt-5 grid grid-cols-2 gap-4"><div><p className="text-2xl font-semibold">{overview.events.pending}</p><p className="mt-1 text-xs text-slate-500">Pending / processing</p></div><div><p className="text-2xl font-semibold">{overview.events.deadLettered}</p><p className="mt-1 text-xs text-slate-500">Dead-letter events</p></div></div>:<p className="mt-4 text-xs text-slate-500">Event delivery metrics are not exposed at this scope.</p>}</Panel></div></>}</>}
    {view==="organizations"&&<><SectionTitle eyebrow="Structure" title="Organizations & locations" description="View the organization hierarchy and physical or operational locations within your authorized scope."/><div className="grid gap-5 xl:grid-cols-2"><Panel className="p-5"><h2 className="mb-4 text-sm font-semibold">Organizations <span className="ml-2 text-xs font-normal text-slate-500">{orgRows.length}</span></h2>{orgRows.length?orgRows.map((org:OrganizationRow)=><div key={org.organizationId} className="flex items-center justify-between border-t border-white/[0.06] py-3"><div><p className="text-sm font-medium">{org.name}</p><p className="mt-1 text-[11px] text-slate-500">{org.code} · {org.type}</p></div><Status value={org.status}/></div>):<Empty label="No organizations in your assigned scope."/ >}</Panel><Panel className="p-5"><h2 className="mb-4 text-sm font-semibold">Locations <span className="ml-2 text-xs font-normal text-slate-500">{locationRows.length}</span></h2>{locationRows.length?locationRows.map((loc:LocationRow)=><div key={loc.locationId} className="flex items-center justify-between border-t border-white/[0.06] py-3"><div><p className="text-sm font-medium">{loc.name}</p><p className="mt-1 text-[11px] text-slate-500">{loc.code} · {loc.type} · {loc.organizationId}</p></div><Status value={loc.status}/></div>):<Empty label="No locations in your assigned scope."/ >}</Panel></div><Panel className="mt-5 p-5"><h2 className="mb-4 text-sm font-semibold">Request structure deactivation</h2><form onSubmit={requestStructureChange} className="grid gap-3 md:grid-cols-3"><label className="block"><span className="mb-2 block text-xs text-slate-400">Resource type</span><select name="kind" className="w-full rounded-xl border border-white/10 bg-[#0a1422] px-3 py-3 text-sm"><option value="organizations">Organization</option><option value="locations">Location</option></select></label><label className="block"><span className="mb-2 block text-xs text-slate-400">Resource ID</span><input name="targetId" required className="w-full rounded-xl border border-white/10 bg-[#0a1422] px-3 py-3 text-sm"/></label><label className="block"><span className="mb-2 block text-xs text-slate-400">Reason</span><input name="reason" required minLength={20} className="w-full rounded-xl border border-white/10 bg-[#0a1422] px-3 py-3 text-sm"/></label><div className="md:col-span-3"><Button type="submit">Request deactivation approval</Button></div></form></Panel></>}
    {view==="identity"&&<><SectionTitle eyebrow="Identity lifecycle" title="Users & memberships" description="Tenant-scoped directory. Credentials, recovery material and authentication secrets are never displayed."/><div className="grid gap-5 xl:grid-cols-[1.25fr_.75fr]"><Panel className="p-5"><div className="mb-4 flex items-center justify-between"><h2 className="text-sm font-semibold">People</h2><span className="text-xs text-slate-500">{users.length} shown</span></div>{users.length?users.map((user:UserRow)=><div key={user.userId} className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] py-3"><div className="min-w-0"><p className="truncate text-sm font-medium">{user.displayName}</p><p className="mt-1 truncate text-xs text-slate-500">{user.emailNormalized}</p><div className="mt-2 flex flex-wrap gap-2">{user.memberships?.map((m:MembershipRow)=><span key={m.membershipId} className="inline-flex items-center gap-2 rounded-lg border border-white/[0.07] bg-white/[0.025] px-2 py-1 text-[10px] text-slate-500">{m.membershipId} · {m.status}{m.status==="invited"&&<button type="button" onClick={()=>void resendInvitation(m.membershipId)} className="text-cyan-200 hover:text-cyan-100">Resend</button>}</span>)}</div></div><Status value={user.status}/></div>):<Empty label="No users are available in this scope."/ >}</Panel><Panel className="p-5"><div className="mb-4 flex items-center gap-2"><UserPlus size={16} className="text-cyan-200"/><h2 className="text-sm font-semibold">Invite a member</h2></div><form onSubmit={submitInvitation} className="space-y-3"><label className="block"><span className="mb-2 block text-xs text-slate-400">Email address</span><input name="email" type="email" required placeholder="person@organization.com" className="w-full rounded-xl border border-white/10 bg-[#0a1422] px-3.5 py-3 text-sm outline-none focus:border-cyan-200/40"/></label><label className="block"><span className="mb-2 block text-xs text-slate-400">Display name</span><input name="displayName" required minLength={2} className="w-full rounded-xl border border-white/10 bg-[#0a1422] px-3.5 py-3 text-sm outline-none focus:border-cyan-200/40"/></label><label className="block"><span className="mb-2 block text-xs text-slate-400">Organization ID</span><input name="organizationId" required placeholder="org_…" className="w-full rounded-xl border border-white/10 bg-[#0a1422] px-3.5 py-3 text-sm outline-none focus:border-cyan-200/40"/></label><label className="block"><span className="mb-2 block text-xs text-slate-400">Location ID (optional)</span><input name="locationId" placeholder="loc_…" className="w-full rounded-xl border border-white/10 bg-[#0a1422] px-3.5 py-3 text-sm outline-none focus:border-cyan-200/40"/></label><label className="block"><span className="mb-2 block text-xs text-slate-400">Reason</span><textarea name="reason" required minLength={20} rows={3} placeholder="Why is this membership being created?" className="w-full rounded-xl border border-white/10 bg-[#0a1422] px-3.5 py-3 text-sm outline-none focus:border-cyan-200/40"/></label><Button type="submit"><Mail size={14}/> Queue invitation</Button></form><p className="mt-4 text-[10px] leading-5 text-slate-500">Delivery is queued through the notification event stream. An email provider must be configured for actual delivery.</p></Panel></div></>}
    {view==="governance"&&<><SectionTitle eyebrow="Access control" title="Governance & approvals" description="Review pending changes. Approval requires a different identity from the requester."/><div className="grid gap-5 xl:grid-cols-[.8fr_1.2fr]"><Panel className="p-5"><h2 className="mb-4 text-sm font-semibold">Request membership suspension</h2><form onSubmit={requestMembershipChange} className="space-y-3"><label className="block"><span className="mb-2 block text-xs text-slate-400">Membership ID</span><input name="membershipId" required className="w-full rounded-xl border border-white/10 bg-[#0a1422] px-3.5 py-3 text-sm"/></label><label className="block"><span className="mb-2 block text-xs text-slate-400">Reason</span><textarea name="reason" required minLength={20} rows={3} className="w-full rounded-xl border border-white/10 bg-[#0a1422] px-3.5 py-3 text-sm"/></label><Button type="submit">Submit approval request</Button></form><p className="mt-4 text-[10px] leading-5 text-slate-500">The requester cannot approve their own request. Changes execute only after independent approval.</p></Panel><Panel className="p-5"><h2 className="mb-4 text-sm font-semibold">Approval queue</h2>{approvals.length?approvals.map((item:ApprovalRow)=><ApprovalCard key={item.requestId} item={item} onDecide={decideApproval}/>):<Empty label="No approval requests are available."/ >}</Panel></div></>}
    {view==="audit"&&<><SectionTitle eyebrow="Accountability" title="Audit centre" description="Tenant-scoped event history with actor, outcome and correlation context."/><Panel className="p-5"><div className="mb-4 flex items-center justify-between"><h2 className="text-sm font-semibold">Recent events</h2><Button variant="secondary" onClick={async()=>{try{await api("/v1/platform/admin/audit-exports",{method:"POST",headers:{"idempotency-key":idempotency()},body:JSON.stringify({filters:{limit:10000},reason:"Export requested by authorized tenant administrator for compliance review."})});setNotice("Audit export job queued.");}catch(e){setError(e instanceof Error?e.message:"Export request failed.");}}}><ArrowDownToLine size={14}/> Request export</Button></div>{auditEvents.length?auditEvents.map((event:AuditEventRow)=><div key={event.eventId} className="grid gap-2 border-t border-white/[0.06] py-3 md:grid-cols-[1fr_1fr_auto] md:items-center"><div><p className="text-xs font-medium">{event.action}</p><p className="mt-1 text-[10px] text-slate-500">{event.resourceType} {event.resourceId??""} · {event.actor?.userId??event.actor?.service??"system"}</p></div><p className="text-[10px] text-slate-500">{event.occurredAt?new Date(event.occurredAt).toLocaleString():"—"}</p><Status value={event.outcome}/></div>):<Empty label="No audit events returned."/ >}</Panel></>}
    {view==="breakglass"&&<><SectionTitle eyebrow="Emergency controls" title="Break-glass access" description="Time-bound emergency permissions, constrained to explicit organizations and locations. Every action is audited."/><Panel className="p-5">{grants.length?grants.map((grant:BreakGlassGrantRow)=><div key={grant.grantId} className="flex flex-col justify-between gap-3 border-t border-white/[0.06] py-4 md:flex-row md:items-center"><div><p className="text-sm font-medium">{grant.userId}</p><p className="mt-1 text-xs text-slate-500">{grant.permissionKeys?.join(", ")}</p><p className="mt-1 text-[10px] text-slate-600">Expires {new Date(grant.expiresAt).toLocaleString()} · Approved by {grant.approvedBy}</p></div><div className="flex items-center gap-3"><Status value={grant.status}/>{grant.status==="active"&&<Button variant="danger" onClick={()=>{const reason=window.prompt("Reason for emergency grant revocation (20+ characters):");if(reason&&reason.length>=20)void revokeGrant(grant.grantId,reason);}}><X size={14}/> Revoke</Button>}</div></div>):<Empty label="No emergency grants found."/ >}</Panel></>}
    {view==="configuration"&&<><SectionTitle eyebrow="Tenant settings" title="Configuration" description="Controlled tenant-level defaults. Sensitive secrets and provider credentials are managed outside this workspace."/><div className="grid gap-5 xl:grid-cols-[1fr_.8fr]"><Panel className="p-5"><h2 className="mb-4 text-sm font-semibold">Current configuration</h2>{configRows.length?configRows.map((row:ConfigRow)=><div key={row.key} className="flex items-center justify-between border-t border-white/[0.06] py-3"><p className="text-xs text-slate-400">{row.key}</p><p className="text-xs font-medium text-slate-200">{String(row.value)}</p></div>):<Empty label="No tenant overrides are configured."/ >}</Panel><Panel className="p-5"><h2 className="mb-4 text-sm font-semibold">Update a setting</h2><form onSubmit={updateConfig} className="space-y-3"><label className="block"><span className="mb-2 block text-xs text-slate-400">Setting</span><select name="key" className="w-full rounded-xl border border-white/10 bg-[#0a1422] px-3.5 py-3 text-sm"><option value="displayName">Display name</option><option value="defaultLocale">Default locale</option><option value="defaultCurrency">Default currency</option><option value="timezone">Timezone</option></select></label><label className="block"><span className="mb-2 block text-xs text-slate-400">Value</span><input name="value" required className="w-full rounded-xl border border-white/10 bg-[#0a1422] px-3.5 py-3 text-sm"/></label><label className="block"><span className="mb-2 block text-xs text-slate-400">Reason</span><textarea name="reason" required minLength={20} rows={3} className="w-full rounded-xl border border-white/10 bg-[#0a1422] px-3.5 py-3 text-sm"/></label><Button type="submit"><Check size={14}/> Save configuration</Button></form></Panel></div></>}
    {view==="infrastructure"&&<><SectionTitle eyebrow="Platform control plane" title="Infrastructure & secrets" description="Central MAC inventory for Vercel-managed signing keys, database topology, API origins and provider readiness. Secret values are never returned." action={<Button variant="secondary" onClick={refresh}><RefreshCw size={14}/> Refresh inventory</Button>}/>
     {infrastructure.database&&<div className="mb-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      <Panel className="p-5"><p className="text-xs text-slate-500">Production database connection</p><div className="mt-3"><Status value={infrastructure.database.configured?"configured":"missing"}/></div><p className="mt-3 text-xs text-slate-400">Replica set: {String(infrastructure.database.topology.replicaSet)} · Primary: {String(infrastructure.database.topology.writablePrimary)} · Transactions: {String(infrastructure.database.topology.transactionsAvailable)}</p></Panel>
      <Panel className="p-5"><p className="text-xs text-slate-500">JWT signing</p><div className="mt-3"><Status value={infrastructure.keyrings.userSessionJwt.status}/></div><p className="mt-3 text-xs text-slate-400">Legacy HS256 configured: {String(infrastructure.keyrings.userSessionJwt.legacyConfigured)}</p></Panel>
      <Panel className="p-5"><p className="text-xs text-slate-500">Vercel workload identity</p><div className="mt-3"><Status value={infrastructure.keyrings.workloadIdentity?.status??"not_configured"}/></div><p className="mt-3 text-xs text-slate-400">{infrastructure.keyrings.workloadIdentity?.managedSigning?.length??0} project-scoped OIDC issuers provisioned.</p></Panel>
      <Panel className="p-5"><p className="text-xs text-slate-500">MFA encryption</p><div className="mt-3"><Status value={infrastructure.keyrings?.mfaEncryption?.configured?"configured":"blocked"}/></div><p className="mt-3 text-xs text-slate-400">Dedicated encryption KMS/HSM required for MAC-managed rotation.</p></Panel>
      <Panel className="p-5"><p className="text-xs text-slate-500">Audit signing</p><div className="mt-3"><Status value={infrastructure.keyrings?.auditSigning?.status??"unknown"}/></div><p className="mt-3 text-xs text-slate-400">Historical verification must be preserved during migration.</p></Panel>
     </div>}
     {(infrastructure.keyrings.workloadIdentity?.managedSigning?.length||infrastructure.keyrings.userSessionJwt.managedSigning?.length||infrastructure.keyrings.auditSigning.managedSigning?.length)&&<Panel className="mb-5 p-5">
      <h2 className="mb-3 text-sm font-semibold">Vercel KMS key inventory</h2>
      <div className="grid gap-3 md:grid-cols-2">
       {[...(infrastructure.keyrings.workloadIdentity?.managedSigning??[]),...(infrastructure.keyrings?.userSessionJwt?.managedSigning??[]),...(infrastructure.keyrings?.auditSigning?.managedSigning??[])].map((key:ManagedSigningKey)=><div key={key.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-4"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-semibold text-slate-200">{key.name}</p><Status value={key.status}/></div><p className="mt-2 text-[11px] text-slate-400">{key.purpose} · {key.algorithm} · {key.environment}</p><p className="mt-2 break-all font-mono text-[10px] text-slate-500">Issuer {key.id}</p><p className="break-all font-mono text-[10px] text-slate-500">Key {key.keyId}</p><p className="break-all font-mono text-[10px] text-slate-500">Project {key.projectId}</p></div>)}
      </div>
     </Panel>}
     <Panel className="mb-5 p-5">
       <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-sm font-semibold">Live MAC runtime configuration</h2><p className="mt-1 text-xs text-slate-500">Version {runtimeConfig?.revision??0}. Approved origins and public settings update at runtime without a Vercel redeployment.</p></div><Status value="live runtime store"/></div>
       <div className="grid gap-4 md:grid-cols-2">
        <Input label="Zuri OS API origin" value={zuriApiOriginDraft} onChange={setZuriApiOriginDraft} placeholder="https://..." required/>
        <Input label="MeBuMIP API origin" value={mebumipApiOriginDraft} onChange={setMebumipApiOriginDraft} placeholder="https://..." required/>
       </div>
       <div className="mt-4"><p className="mb-2 text-xs font-medium text-slate-400">Approved browser origins (verified Vercel domains only)</p>
        <div className="mb-3 flex flex-wrap gap-2">{allowedOriginsDraft.map(origin=><span key={origin} className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-slate-300">{origin}<button type="button" onClick={()=>setAllowedOriginsDraft(current=>current.filter(item=>item!==origin))} className="text-slate-500 hover:text-rose-200" aria-label={"Remove "+origin}>×</button></span>)}</div>
        <div className="flex flex-wrap gap-2"><div className="min-w-[240px] flex-1"><Input label="Add verified origin" value={originInput} onChange={setOriginInput} placeholder="https://your-verified-domain.example"/></div><div className="self-end"><Button variant="secondary" onClick={addAllowedOrigin} disabled={!originInput.trim()}>Add origin</Button></div></div>
       </div>
       <div className="mt-5 grid gap-4 md:grid-cols-2">
        <Input label="Privacy notice URL (HTTPS)" value={privacyNoticeUrlDraft} onChange={setPrivacyNoticeUrlDraft} placeholder="https://..."/>
        <label className="flex items-center gap-3 self-end rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-xs text-slate-300"><input type="checkbox" checked={accessRequestsEnabledDraft} onChange={event=>setAccessRequestsEnabledDraft(event.target.checked)} disabled={!privacyNoticeUrlDraft.startsWith("https://")}/> Enable public access requests (requires published HTTPS privacy notice)</label>
       </div>
       <div className="mt-5 flex flex-wrap items-center justify-between gap-3"><p className="max-w-xl text-[11px] leading-5 text-slate-500">Only verified Vercel project domains are accepted. Custom domains must be verified before approval. MAC secret delivery requires the separately provisioned Production AWS KMS OIDC role and symmetric key.</p><Button onClick={saveRuntimeConfig} disabled={busy||!zuriApiOriginDraft||!mebumipApiOriginDraft||allowedOriginsDraft.length===0}>{busy?"Saving…":"Save MAC runtime configuration"}</Button></div>
       {runtimeSaveMessage&&<p role="status" className="mt-3 text-xs text-cyan-200">{runtimeSaveMessage}</p>}
      </Panel>
      <div className="grid gap-5 xl:grid-cols-2">
      <Panel className="p-5"><div className="mb-4 flex items-center justify-between"><h2 className="text-sm font-semibold">Vercel KMS signing issuers</h2><Status value="provisioned"/></div>{(infrastructure.keyrings?.userSessionJwt?.managedSigning??[]).map((key:ManagedSigningKey)=><div key={key.id} className="border-t border-white/[0.06] py-4"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium">{key.name}</p><Status value={key.status}/></div><p className="mt-1 text-xs text-slate-500">{key.purpose} · {key.algorithm} · {key.environment}</p><p className="mt-1 break-all text-[10px] text-slate-600">Issuer {key.id}</p><p className="mt-1 text-[10px] text-slate-600">Key {key.keyId} · project {key.projectId}</p></div>)}</Panel>
      <Panel className="p-5"><h2 className="mb-4 text-sm font-semibold">Approved API origins</h2>{(infrastructure.apiOrigins?.items??[]).length?(infrastructure.apiOrigins.items.map((origin:string)=><div key={origin} className="border-t border-white/[0.06] py-3 text-xs text-slate-300">{origin}</div>)):<Empty label="No API origins configured."/ >}<div className="mt-3"><Status value={infrastructure.apiOrigins?.status??"unknown"}/></div><p className="mt-3 text-xs leading-5 text-slate-500">Approved browser origins are read from the versioned MAC runtime registry and applied to CORS within five seconds without redeployment.</p></Panel>
      <Panel className="p-5"><h2 className="mb-4 text-sm font-semibold">Provider authorization</h2>{Object.entries(infrastructure.providers??{}).map(([name,value])=><div key={name} className="flex items-center justify-between border-t border-white/[0.06] py-3"><span className="text-xs capitalize text-slate-400">{name}</span><Status value={value.status??(value.configured?"configured":"not_configured")}/></div>)}</Panel>
      <Panel className="p-5">
       <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="text-sm font-semibold">MAC encrypted secret vault</h2><Status value={infrastructure.secretStore?.status??"unknown"}/></div>
       <p className="mb-4 text-xs leading-6 text-slate-400">{infrastructure.secretStore?.reason??"Secret delivery remains disabled until AWS KMS OIDC federation is provisioned."}</p>
       <form onSubmit={saveMacSecret} className="space-y-4 border-t border-white/[0.06] pt-4">
        <div className="grid gap-3 md:grid-cols-2">
         <Input label="Secret identifier" value={secretIdDraft} onChange={setSecretIdDraft} placeholder="resend-api-key" required/>
         <Input label="Secret value (write-only)" value={secretValueDraft} onChange={setSecretValueDraft} type="password" placeholder="Paste secret value; never shown again" required/>
        </div>
        <div><p className="mb-2 text-xs font-medium text-slate-400">Authorized Production workloads</p><div className="flex flex-wrap gap-4 text-xs text-slate-300">
         <label className="flex items-center gap-2"><input type="checkbox" checked={secretServicesDraft.includes("zurios-api")} onChange={event=>toggleSecretService("zurios-api",event.target.checked)}/> Zuri OS API</label>
         <label className="flex items-center gap-2"><input type="checkbox" checked={secretServicesDraft.includes("zuri-mebumip-api")} onChange={event=>toggleSecretService("zuri-mebumip-api",event.target.checked)}/> MeBuMIP API</label>
        </div></div>
        <Input label="Reason for storing, rotating or revoking" value={secretReasonDraft} onChange={setSecretReasonDraft} placeholder="Document the operational reason (20+ characters)" required/>
        <div className="flex flex-wrap items-center gap-3"><Button type="submit" disabled={secretBusy||!secretIdDraft.trim()||!secretValueDraft||secretReasonDraft.trim().length<20||!secretServicesDraft.length}>{secretBusy?"Working…":"Encrypt and store secret"}</Button><p className="text-[10px] leading-5 text-slate-500">Write-only input. The console never reads plaintext back. Zuri OS IDs: <code>zuri-os-jwt-secret</code>, <code>zuri-os-mfa-encryption-key</code> (base64 32-byte legacy key), <code>zuri-os-mfa-encryption-keyring</code> (JSON of base64 keys), <code>zuri-os-mfa-encryption-active-key-id</code>. MeBuMIP IDs: <code>mebumip-mfa-encryption-key</code> (64-hex legacy key), <code>mebumip-mfa-encryption-keyring</code>, <code>mebumip-mfa-encryption-active-key-id</code>, <code>mebumip-audit-signing-key</code>, <code>mebumip-audit-signing-keyring</code>, <code>mebumip-audit-signing-active-key-id</code>, <code>resend-api-key</code> and <code>mail-from</code>. Meta IDs: <code>meta-app-id</code>, <code>meta-app-secret</code>, <code>meta-redirect-uri</code>, <code>meta-webhook-verify-token</code>, <code>meta-graph-api-version</code>, <code>meta-login-config-id</code>, <code>meta-marketing-api-version</code>, <code>meta-token-encryption-keyring</code> and <code>meta-token-encryption-active-key-id</code>. Keep the Meta token keyring distinct from MFA and audit keys. Add new key material to the keyring before switching the active key; retain legacy keys until historical records have been re-encrypted or retired.</p></div>
       </form>
       {secretActionMessage&&<p role="status" className="mt-4 text-xs text-cyan-200">{secretActionMessage}</p>}
       <div className="mt-5 border-t border-white/[0.06] pt-4"><div className="mb-3 flex items-center justify-between"><h3 className="text-xs font-semibold text-slate-200">Stored secret metadata</h3><Button variant="secondary" onClick={()=>void loadView("infrastructure")} disabled={secretBusy}><RefreshCw size={13}/> Refresh</Button></div>
        {macSecrets.length?macSecrets.map(secret=><div key={secret.secretId} className="border-t border-white/[0.06] py-3 first:border-0"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold text-slate-200">{secret.secretId}</p><p className="mt-1 text-[10px] text-slate-500">Version {secret.version} · {secret.environment} · {secret.allowedServices.join(", ")}</p><p className="mt-1 text-[10px] text-slate-600">{secret.updatedAt?new Date(secret.updatedAt).toLocaleString():"Update time unavailable"}</p></div><div className="flex flex-wrap gap-2"><Button variant="secondary" disabled={secretBusy||Boolean(secret.revokedAt)} onClick={()=>void rotateMacSecret(secret.secretId)}>Rotate</Button>{!secret.revokedAt&&<Button variant="danger" disabled={secretBusy} onClick={()=>void revokeMacSecret(secret.secretId)}>Revoke</Button>}<Status value={secret.revokedAt?"revoked":"active"}/></div></div></div>):<Empty label="No MAC-managed secrets have been stored."/ >}
       </div>
       <p className="mt-4 text-[10px] leading-5 text-slate-600">Values are encrypted with AES-256-GCM and KMS-wrapped data keys. Workloads receive only active secrets explicitly scoped to their verified Production identity. Revoked encrypted history is retained; no plaintext export is provided.</p>
      </Panel>
     </div>
     <p className="mt-5 text-[10px] text-slate-600">Last checked {infrastructure.generatedAt?new Date(infrastructure.generatedAt).toLocaleString():"—"} · {infrastructure.environment??"unknown"} · Metadata only</p>
    </>}
    {view==="access"&&<><SectionTitle eyebrow="Platform governance" title="Workspace access requests" description="Review requests for Zuri OS access. Approval records a decision only; workspace provisioning and membership assignment remain separate privileged operations."/><Panel className="p-5"><div className="mb-4 flex items-center justify-between"><h2 className="text-sm font-semibold">Pending requests</h2><Button variant="secondary" onClick={()=>void loadView("access")}><RefreshCw size={14}/> Refresh</Button></div>{accessRequests.length?accessRequests.map((request:AccessRequestRow)=><div key={request.requestId} className="border-t border-white/[0.06] py-4 first:border-0 first:pt-0"><div className="flex flex-wrap items-start justify-between gap-4"><div className="min-w-0"><p className="text-sm font-semibold">{request.displayName} · {request.organizationName}</p><p className="mt-1 text-xs text-cyan-100">{request.emailNormalized}</p>{request.requestNote&&<p className="mt-2 max-w-2xl text-xs leading-5 text-slate-400">{request.requestNote}</p>}<p className="mt-2 text-[10px] text-slate-600">Received {new Date(request.requestedAt).toLocaleString()}</p></div>{principal?.platformPermissions?.includes("platform.tenants.provision")?<div className="flex flex-wrap gap-2"><Button variant="secondary" onClick={()=>void reviewAccessRequest(request.requestId,"reviewed")}>Mark reviewed</Button><Button onClick={()=>void reviewAccessRequest(request.requestId,"approved")}>Approve</Button><Button variant="danger" onClick={()=>void reviewAccessRequest(request.requestId,"declined")}>Decline</Button></div>:<span className="text-xs text-slate-500">Read-only access</span>}</div></div>):<Empty label="There are no pending workspace access requests."/>}</Panel></>}
    {view==="tenants"&&<><SectionTitle eyebrow="Platform operations" title="Tenant directory" description="Cross-tenant provisioning and lifecycle operations are restricted to separately provisioned platform operators."/><div className="grid gap-5 xl:grid-cols-[1fr_.9fr]"><Panel className="p-5"><h2 className="mb-4 text-sm font-semibold">Tenants</h2>{tenants.length?tenants.map((tenant:TenantRow)=><div key={tenant.tenantId} className="flex items-center justify-between border-t border-white/[0.06] py-3"><div><p className="text-sm font-medium">{tenant.displayName}</p><p className="mt-1 text-[10px] text-slate-500">{tenant.slug} · {tenant.tenantId}</p></div><Status value={tenant.status}/></div>):<Empty label="No tenant records returned."/ >}</Panel><Panel className="p-5"><h2 className="mb-4 text-sm font-semibold">Provision a tenant</h2><form onSubmit={createTenant} className="space-y-3"><label className="block"><span className="mb-2 block text-xs text-slate-400">Tenant slug</span><input name="slug" required pattern="[a-z0-9-]{2,64}" className="w-full rounded-xl border border-white/10 bg-[#0a1422] px-3.5 py-3 text-sm"/></label><label className="block"><span className="mb-2 block text-xs text-slate-400">Legal name</span><input name="legalName" required minLength={2} className="w-full rounded-xl border border-white/10 bg-[#0a1422] px-3.5 py-3 text-sm"/></label><label className="block"><span className="mb-2 block text-xs text-slate-400">Display name</span><input name="displayName" required minLength={2} className="w-full rounded-xl border border-white/10 bg-[#0a1422] px-3.5 py-3 text-sm"/></label><div className="grid gap-3 sm:grid-cols-2"><label className="block"><span className="mb-2 block text-xs text-slate-400">Owner name</span><input name="ownerName" required minLength={2} className="w-full rounded-xl border border-white/10 bg-[#0a1422] px-3.5 py-3 text-sm"/></label><label className="block"><span className="mb-2 block text-xs text-slate-400">Owner email</span><input name="ownerEmail" type="email" required className="w-full rounded-xl border border-white/10 bg-[#0a1422] px-3.5 py-3 text-sm"/></label></div><label className="block"><span className="mb-2 block text-xs text-slate-400">Reason</span><textarea name="reason" required minLength={20} rows={3} className="w-full rounded-xl border border-white/10 bg-[#0a1422] px-3.5 py-3 text-sm"/></label><Button type="submit"><Building2 size={14}/> Provision tenant</Button></form><div className="mt-8 border-t border-white/[0.07] pt-5"><h3 className="mb-3 text-sm font-semibold">Request tenant lifecycle change</h3><form onSubmit={requestTenantLifecycle} className="space-y-3"><label className="block"><span className="mb-2 block text-xs text-slate-400">Tenant ID</span><input name="tenantId" required className="w-full rounded-xl border border-white/10 bg-[#0a1422] px-3.5 py-3 text-sm"/></label><label className="block"><span className="mb-2 block text-xs text-slate-400">Action</span><select name="action" className="w-full rounded-xl border border-white/10 bg-[#0a1422] px-3.5 py-3 text-sm"><option value="tenant.activate">Activate</option><option value="tenant.suspend">Suspend</option><option value="tenant.close">Close</option></select></label><label className="block"><span className="mb-2 block text-xs text-slate-400">Reason</span><textarea name="reason" required minLength={20} rows={3} className="w-full rounded-xl border border-white/10 bg-[#0a1422] px-3.5 py-3 text-sm"/></label><Button type="submit">Request lifecycle approval</Button></form></div></Panel></div></>}
    <footer className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-5 text-[10px] text-slate-600"><span>ZURI OS · One foundation · Many governed ecosystems</span><span>OIPTECH / ODEL Developers</span></footer>
   </main>
   {stepUpOpen&&<div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"><Panel className="w-full max-w-md p-7"><p className="text-[10px] font-semibold uppercase tracking-[.2em] text-cyan-200">Privileged action verification</p><h2 className="mt-2 text-xl font-semibold text-slate-100">Confirm your identity</h2><p className="mt-2 text-sm leading-6 text-slate-400">This MAC operation requires your password and a current authenticator or one-time recovery code. Verification remains valid for five minutes.</p><ErrorBanner message={error}/>
    {stepUpEnrollment? <div className="mt-5 space-y-4">
     <div className="rounded-xl border border-cyan-200/20 bg-cyan-200/[0.05] p-4"><p className="text-xs font-semibold text-cyan-100">Authenticator setup secret</p><p className="mt-2 break-all font-mono text-sm text-slate-100">{stepUpEnrollment.secret}</p><p className="mt-3 text-[10px] leading-5 text-slate-400">Add this secret manually to your authenticator app, or copy the provisioning URI below. It is displayed only during this enrollment flow.</p><p className="mt-2 break-all font-mono text-[10px] text-slate-400">{stepUpEnrollment.otpauthUrl}</p></div>
     {stepUpEnrollment.confirmed? <div className="rounded-xl border border-amber-200/20 bg-amber-200/[0.05] p-4"><p className="text-xs font-semibold text-amber-100">Save your one-time recovery codes</p><div className="mt-3 grid grid-cols-2 gap-2">{(stepUpEnrollment.recoveryCodes??[]).map(code=><code key={code} className="rounded-lg bg-black/20 px-2 py-2 text-center text-xs text-slate-200">{code}</code>)}</div><p className="mt-3 text-[10px] leading-5 text-slate-400">Each code can be used once. Store them securely. The confirmation code cannot be reused for the privileged action; wait for a fresh authenticator code.</p><Button onClick={()=>{setStepUpEnrollment(null);setStepUpCode("");setError("");}}>I've saved them — continue</Button></div>:
      <form onSubmit={confirmStepUpEnrollment} className="space-y-4"><Input label="Current authenticator code" value={enrollmentCode} onChange={setEnrollmentCode} placeholder="000000" required/><Button type="submit" disabled={stepUpBusy||!enrollmentCode}>{stepUpBusy?"Confirming…":"Confirm MFA enrollment"}</Button></form>}
    </div>:<form onSubmit={submitMfaStepUp} className="mt-5 space-y-4"><Input label="Current password" value={stepUpPassword} onChange={setStepUpPassword} type="password" required/><Input label="Authenticator code or one-time recovery code" value={stepUpCode} onChange={setStepUpCode} placeholder="000000" required/><div className="flex flex-wrap gap-2"><Button type="submit" disabled={stepUpBusy||!stepUpPassword||!stepUpCode}>{stepUpBusy?"Verifying…":"Verify and continue"}</Button><Button variant="secondary" onClick={cancelMfaStepUp} disabled={stepUpBusy}>Cancel</Button></div></form>}</Panel></div>}
  </div>
 </div>;
}

function ApprovalCard({item,onDecide}:{item:ApprovalRow;onDecide:(id:string,decision:"approve"|"reject",reason:string)=>void}){
 const [reason,setReason]=useState("");
 return <div className="border-t border-white/[0.06] py-4 first:border-0 first:pt-0"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-sm font-semibold">{item.action}</p><p className="mt-1 text-xs text-slate-500">{item.targetType} · {item.targetId}</p><p className="mt-2 max-w-2xl text-xs leading-5 text-slate-400">{item.reason}</p><p className="mt-2 text-[10px] text-slate-600">Requested by {item.requestedBy} · {new Date(item.createdAt).toLocaleString()}</p></div><Status value={item.status}/></div>{item.status==="pending"&&<div className="mt-4 flex flex-col gap-2 md:flex-row"><input value={reason} onChange={e=>setReason(e.target.value)} placeholder="Independent decision reason (10+ characters)" className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#0a1422] px-3 py-2.5 text-xs outline-none focus:border-cyan-200/40"/><Button disabled={reason.length<10} onClick={()=>onDecide(item.requestId,"approve",reason)}><Check size={14}/> Approve</Button><Button variant="danger" disabled={reason.length<10} onClick={()=>onDecide(item.requestId,"reject",reason)}><X size={14}/> Reject</Button></div>}</div>;
}
