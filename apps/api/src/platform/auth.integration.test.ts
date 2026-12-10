import test from "node:test";
import assert from "node:assert/strict";
import {randomBytes,randomUUID} from "node:crypto";
import {MongoClient} from "mongodb";
import Fastify from "fastify";
import {provisionTenant,setTenantStatus,createUser,createMembership,runCoreMigrations,platformPermissionsForUser} from "@zuri/core-platform";
import {issueInvitation,acceptInvitation,login,beginMfaEnrollment,confirmMfaEnrollment,verifyMfaLogin,disableMfa,refreshLogin,issuePasswordReset,resetPassword,logout,selectWorkspace,switchWorkspace} from "./auth-service.js";
import {totpCode} from "./auth-crypto.js";
import {verifySessionAccessToken} from "./session-token.js";
import {authRoutes} from "./auth-routes.js";
import {adminRoutes} from "./admin-routes.js";
const uri=process.env.MONGODB_TEST_URI;
test("invitation acceptance and password login use active tenant membership", {skip:!uri}, async()=>{
 const client=new MongoClient(uri!);await client.connect();
 const db=client.db("zuri_auth_"+randomUUID().replaceAll("-",""));
 try{
  await runCoreMigrations(db);
  await db.collection("auth_rate_limits").createIndex({key:1},{unique:true});
  await db.collection("auth_challenges").createIndex({challengeId:1},{unique:true});
  const tenant=await provisionTenant(db,"test",{slug:"auth-test",legalName:"Auth Test Ltd",displayName:"Auth Test"});
  await setTenantStatus(db,tenant.tenantId,"active","test");
  const user=await createUser(db,"test",{email:"auth@example.test",displayName:"Auth User"});
  const invitation=await issueInvitation(db,user.userId);
  const password=randomBytes(24).toString("base64url");
  await acceptInvitation(db,user.userId,invitation,password);
  await createMembership(db,tenant.tenantId,"test",{userId:user.userId});
  const secondTenant=await provisionTenant(db,"test",{slug:"auth-test-second",legalName:"Second Auth Test Ltd",displayName:"Second Auth Workspace"});
  await setTenantStatus(db,secondTenant.tenantId,"active","test");
  const secondMembership=await createMembership(db,secondTenant.tenantId,"test",{userId:user.userId});
  const expiredTenant=await provisionTenant(db,"test",{slug:"auth-test-expired",legalName:"Expired Membership Ltd",displayName:"Expired Membership Workspace"});
  await setTenantStatus(db,expiredTenant.tenantId,"active","test");
  const expiredMembership=await createMembership(db,expiredTenant.tenantId,"test",{userId:user.userId});
  await db.collection("memberships").updateOne({membershipId:expiredMembership.membershipId},{$set:{validUntil:new Date(Date.now()-60_000)}});
  const futureTenant=await provisionTenant(db,"test",{slug:"auth-test-future",legalName:"Future Membership Ltd",displayName:"Future Membership Workspace"});
  await setTenantStatus(db,futureTenant.tenantId,"active","test");
  const futureMembership=await createMembership(db,futureTenant.tenantId,"test",{userId:user.userId});
  await db.collection("memberships").updateOne({membershipId:futureMembership.membershipId},{$set:{validFrom:new Date(Date.now()+60_000)}});
  const platformGrant={grantId:"pog-"+randomUUID(),userId:user.userId,permissionKeys:["platform.tenants.read","platform.tenants.provision"],status:"active",reason:"Integration test platform operator access grant",createdBy:"test",createdAt:new Date(),updatedAt:new Date(),validFrom:new Date()};
  await db.collection("platform_operator_grants").insertOne(platformGrant);
  await db.collection("policies").insertOne({tenantId:"platform",policyId:"platform-operator-"+platformGrant.grantId,key:"platform-operator:"+platformGrant.grantId,effect:"allow",priority:0,subject:{userId:user.userId},resource:{resourceType:"platform_admin"},actions:platformGrant.permissionKeys,conditions:{},status:"active"});
  const cfg={issuer:"https://identity.example.test",audience:"zuri-api-test",jwtSecret:randomBytes(32).toString("base64url"),accessTokenTtlSeconds:900,sessionTtlSeconds:3600,mfaEncryptionKey:randomBytes(32).toString("base64"),accessRequestsEnabled:true,accessRequestsPrivacyNoticeUrl:"https://example.test/privacy"};
  const workspaceLogin=await login(db,cfg,{email:"AUTH@example.test",password,ipHash:"integration"});
  assert.equal(workspaceLogin.mfaRequired,false);
  if(workspaceLogin.mfaRequired||!("workspaceSelectionRequired" in workspaceLogin)||!workspaceLogin.workspaceSelectionRequired)throw new Error("Expected workspace selection");
  assert.equal(workspaceLogin.workspaces.length,3);
  assert.equal(workspaceLogin.workspaces.some(choice=>choice.tenantId===expiredTenant.tenantId),false);
  await assert.rejects(()=>selectWorkspace(db,cfg,workspaceLogin.selectionToken,expiredTenant.tenantId),/WORKSPACE_ACCESS_DENIED/);
  assert.equal(workspaceLogin.workspaces.some(choice=>choice.tenantId===futureTenant.tenantId),false);
  await assert.rejects(()=>selectWorkspace(db,cfg,workspaceLogin.selectionToken,futureTenant.tenantId),/WORKSPACE_ACCESS_DENIED/);
  assert.equal("accessToken" in workspaceLogin,false);
  const secondChoice=workspaceLogin.workspaces.find(choice=>choice.tenantId===secondTenant.tenantId);
  assert.ok(secondChoice);
  const selected=await selectWorkspace(db,cfg,workspaceLogin.selectionToken,secondTenant.tenantId);
  assert.ok(selected.accessToken);
  const selectedSession=await db.collection("sessions").findOne({sessionId:selected.sessionId,tenantId:secondTenant.tenantId});
  assert.ok(selectedSession);
  await assert.rejects(()=>selectWorkspace(db,cfg,workspaceLogin.selectionToken,tenant.tenantId),/WORKSPACE_SELECTION_INVALID_OR_EXPIRED|WORKSPACE_SELECTION_REPLAYED/);
  await assert.rejects(()=>switchWorkspace(db,cfg,{userId:user.userId,tenantId:secondTenant.tenantId,membershipId:secondMembership.membershipId,sessionId:selected.sessionId},expiredTenant.tenantId),/WORKSPACE_ACCESS_DENIED/);
  const stillActiveSession=await db.collection("sessions").findOne({sessionId:selected.sessionId,tenantId:secondTenant.tenantId});
  assert.equal(stillActiveSession?.revokedAt,undefined);
  const switched=await switchWorkspace(db,cfg,{userId:user.userId,tenantId:secondTenant.tenantId,membershipId:secondMembership.membershipId,sessionId:selected.sessionId},tenant.tenantId);
  assert.ok(switched.accessToken);
  const priorWorkspaceSession=await db.collection("sessions").findOne({sessionId:selected.sessionId,tenantId:secondTenant.tenantId});
  assert.ok(priorWorkspaceSession?.revokedAt);
  const switchedSession=await db.collection("sessions").findOne({sessionId:switched.sessionId,tenantId:tenant.tenantId});
  assert.ok(switchedSession);
  await assert.rejects(()=>switchWorkspace(db,cfg,{userId:user.userId,tenantId:tenant.tenantId,membershipId:switchedSession.membershipId,sessionId:switched.sessionId},"tenant-not-authorized"),/WORKSPACE_ACCESS_DENIED/);
  const currentWorkspaceSession=await db.collection("sessions").findOne({sessionId:switched.sessionId,tenantId:tenant.tenantId});
  assert.equal(currentWorkspaceSession?.revokedAt,undefined);

  const platformSelectionLogin=await login(db,cfg,{email:"AUTH@example.test",password,ipHash:"integration"});
  assert.equal(platformSelectionLogin.mfaRequired,false);
  if(platformSelectionLogin.mfaRequired||!("workspaceSelectionRequired" in platformSelectionLogin)||!platformSelectionLogin.workspaceSelectionRequired)throw new Error("Expected a fresh workspace selection");
  const platformChoice=platformSelectionLogin.workspaces.find(choice=>choice.tenantId==="platform");
  assert.ok(platformChoice);
  const platformSession=await selectWorkspace(db,cfg,platformSelectionLogin.selectionToken,"platform");
  const platformSessionDoc=await db.collection("sessions").findOne({tenantId:"platform",sessionId:platformSession.sessionId,membershipId:"platform"});
  assert.ok(platformSessionDoc);
  const platformRefreshed=await refreshLogin(db,cfg,"platform",platformSession.sessionId,platformSession.refreshToken);
  assert.ok(platformRefreshed.accessToken);
  const switchedFromPlatform=await switchWorkspace(db,cfg,{userId:user.userId,tenantId:"platform",membershipId:"platform",sessionId:platformRefreshed.sessionId},secondTenant.tenantId);
  assert.ok(switchedFromPlatform.accessToken);
  const platformSessionRevoked=await db.collection("sessions").findOne({tenantId:"platform",sessionId:platformSession.sessionId});
  assert.ok(platformSessionRevoked?.revokedAt);

  await assert.rejects(()=>login(db,cfg,{email:"AUTH@example.test",password,tenantSlug:expiredTenant.slug,ipHash:"integration"}),/INVALID_CREDENTIALS/);
  const result=await login(db,cfg,{email:"AUTH@example.test",password,tenantSlug:tenant.slug,ipHash:"integration"});
  assert.equal(result.mfaRequired,false);
  if(result.mfaRequired)throw new Error("Unexpected MFA challenge");
  assert.ok(result.accessToken);
  const refreshed=await refreshLogin(db,cfg,tenant.tenantId,result.sessionId,result.refreshToken);
  assert.ok(refreshed.accessToken);assert.ok(refreshed.refreshToken);

  const enrollment=await beginMfaEnrollment(db,user.userId,password,cfg);
  const recovery=await confirmMfaEnrollment(db,user.userId,password,totpCode(enrollment.secret),cfg);
  assert.equal(recovery.recoveryCodes.length,10);
  const neutralMfaAttempt=await login(db,cfg,{email:"auth@example.test",password,ipHash:"integration"});
  if(!neutralMfaAttempt.mfaRequired)throw new Error("Expected workspace-neutral MFA challenge");
  const verifiedNeutralMfa=await verifyMfaLogin(db,cfg,neutralMfaAttempt.challengeToken,recovery.recoveryCodes[2]!);
  if(!("workspaceSelectionRequired" in verifiedNeutralMfa)||!verifiedNeutralMfa.workspaceSelectionRequired)throw new Error("MFA must complete before workspace selection");
  assert.equal(verifiedNeutralMfa.workspaces.length,3);
  const selectedAfterMfa=await selectWorkspace(db,cfg,verifiedNeutralMfa.selectionToken,tenant.tenantId);
  assert.ok(selectedAfterMfa.accessToken);

  const mfaAttempt=await login(db,cfg,{email:"auth@example.test",password,tenantSlug:tenant.slug,ipHash:"integration"});
  if(!mfaAttempt.mfaRequired)throw new Error("Expected MFA challenge");
  const second=await verifyMfaLogin(db,cfg,mfaAttempt.challengeToken,recovery.recoveryCodes[0]!);
  if(!("accessToken" in second))throw new Error("Expected tenant-bound login session after MFA");
  assert.ok(second.accessToken);
  await assert.rejects(()=>verifyMfaLogin(db,cfg,mfaAttempt.challengeToken,recovery.recoveryCodes[0]!));

  const totpAttempt=await login(db,cfg,{email:"auth@example.test",password,tenantSlug:tenant.slug,ipHash:"integration"});
  if(!totpAttempt.mfaRequired)throw new Error("Expected MFA challenge");
  const futureStep=Math.floor(Date.now()/30_000)+1;
  const third=await verifyMfaLogin(db,cfg,totpAttempt.challengeToken,totpCode(enrollment.secret,futureStep));
  if(!("accessToken" in third))throw new Error("Expected tenant-bound login session after MFA");
  assert.ok(third.accessToken);
  await disableMfa(db,user.userId,password,recovery.recoveryCodes[1]!,cfg);

  const reset=await issuePasswordReset(db,"auth@example.test");
  assert.ok(reset);
  const newPassword=randomBytes(24).toString("base64url");
  await assert.rejects(()=>resetPassword(db,user.userId,"invalid-"+reset!.token,newPassword),/PASSWORD_RESET_INVALID_OR_EXPIRED/);
  await resetPassword(db,user.userId,reset!.token,newPassword);
  const oldSession=await db.collection("sessions").findOne({tenantId:tenant.tenantId,sessionId:third.sessionId});
  assert.ok(oldSession?.revokedAt);
  const afterReset=await login(db,cfg,{email:"auth@example.test",password:newPassword,tenantSlug:tenant.slug,ipHash:"integration"});
  assert.equal(afterReset.mfaRequired,false);
  if(afterReset.mfaRequired)throw new Error("MFA should be disabled");
  await logout(db,tenant.tenantId,afterReset.sessionId,user.userId);
  const loggedOut=await db.collection("sessions").findOne({tenantId:tenant.tenantId,sessionId:afterReset.sessionId});
  assert.ok(loggedOut?.revokedAt);

  const noWorkspaceUser=await createUser(db,"test",{email:"no-workspace@example.test",displayName:"No Workspace User"});
  const noWorkspaceInvitation=await issueInvitation(db,noWorkspaceUser.userId);
  const noWorkspacePassword=randomBytes(24).toString("base64url");
  await acceptInvitation(db,noWorkspaceUser.userId,noWorkspaceInvitation,noWorkspacePassword);
  const noWorkspaceLogin=await login(db,cfg,{email:"no-workspace@example.test",password:noWorkspacePassword,ipHash:"integration"});
  assert.equal(noWorkspaceLogin.mfaRequired,false);
  if(noWorkspaceLogin.mfaRequired)throw new Error("Unexpected MFA challenge");
  assert.equal(noWorkspaceLogin.workspaceSelectionRequired,false);
  assert.equal(noWorkspaceLogin.workspaces.length,0);
  assert.equal(noWorkspaceLogin.accessRequestAvailable,true);

  await db.collection("platform_operator_grants").insertOne({grantId:"pog-"+randomUUID(),userId:noWorkspaceUser.userId,permissionKeys:["platform.tenants.read"],status:"active",reason:"Integration test platform-only access grant",createdBy:"test",createdAt:new Date(),updatedAt:new Date(),validFrom:new Date()});
  const platformOnlyLogin=await login(db,cfg,{email:"no-workspace@example.test",password:noWorkspacePassword,ipHash:"integration"});
  if(platformOnlyLogin.mfaRequired||!platformOnlyLogin.workspaceSelectionRequired)throw new Error("Platform-only user must receive a workspace selection");
  assert.equal(platformOnlyLogin.workspaces.length,1);
  assert.equal(platformOnlyLogin.workspaces[0]?.tenantId,"platform");
  const platformOnlySession=await selectWorkspace(db,cfg,platformOnlyLogin.selectionToken,"platform");
  assert.ok(platformOnlySession.accessToken);
  const platformOnlyRefresh=await refreshLogin(db,cfg,"platform",platformOnlySession.sessionId,platformOnlySession.refreshToken);
  assert.ok(platformOnlyRefresh.accessToken);
  await db.collection("platform_operator_grants").updateOne({userId:noWorkspaceUser.userId,status:"active"},{$set:{status:"revoked",updatedAt:new Date()}});
  await assert.rejects(()=>refreshLogin(db,cfg,"platform",platformOnlyRefresh.sessionId,platformOnlyRefresh.refreshToken),/PLATFORM_ACCESS_REVOKED/);


  const app=Fastify();
  await app.register(authRoutes(db,cfg));
  await app.register(adminRoutes(db,cfg));
  const usersBeforeAccessRequest=await db.collection("users").countDocuments({emailNormalized:"prospective@example.test"});
  const tenantsBeforeAccessRequest=await db.collection("tenants").countDocuments({});
  const membershipsBeforeAccessRequest=await db.collection("memberships").countDocuments({});
  const publicAuthConfig=await app.inject({method:"GET",url:"/auth/public-config"});
  assert.equal(publicAuthConfig.statusCode,200);
  assert.equal(publicAuthConfig.headers["cache-control"],"no-store");
  assert.equal(publicAuthConfig.json().accessRequestsEnabled,true);
  const accessRequest=await app.inject({method:"POST",url:"/auth/access-requests",payload:{email:"prospective@example.test",displayName:"Prospective User",organizationName:"Prospective Org Ltd",requestNote:"We need a shared operating workspace."}});
  assert.equal(accessRequest.statusCode,202);
  assert.equal(accessRequest.headers["cache-control"],"no-store");
  assert.equal(accessRequest.json().accepted,true);
  const storedAccessRequest=await db.collection("access_requests").findOne({emailNormalized:"prospective@example.test",status:"pending"});
  assert.ok(storedAccessRequest);
  assert.equal(await db.collection("users").countDocuments({emailNormalized:"prospective@example.test"}),usersBeforeAccessRequest);
  assert.equal(await db.collection("tenants").countDocuments({}),tenantsBeforeAccessRequest);
  assert.equal(await db.collection("memberships").countDocuments({}),membershipsBeforeAccessRequest);
  const repeatedAccessResponses=[];
  for(let attempt=0;attempt<3;attempt++){
    repeatedAccessResponses.push(await app.inject({method:"POST",url:"/auth/access-requests",payload:{email:"prospective@example.test",displayName:"Prospective User",organizationName:"Prospective Org Ltd"}}));
  }
  assert.ok(repeatedAccessResponses.every(response=>response.statusCode===202&&response.json().message===accessRequest.json().message));
  assert.equal(await db.collection("access_requests").countDocuments({emailNormalized:"prospective@example.test",status:"pending"}),3);
  const configuredPublicAuth=await app.inject({method:"GET",url:"/auth/public-config"});
  assert.equal(configuredPublicAuth.json().privacyNoticeUrl,"https://example.test/privacy");
  const disabledApp=Fastify();
  await disabledApp.register(authRoutes(db,{...cfg,accessRequestsEnabled:false,accessRequestsPrivacyNoticeUrl:undefined}));
  const disabledPublicAuth=await disabledApp.inject({method:"GET",url:"/auth/public-config"});
  assert.equal(disabledPublicAuth.json().accessRequestsEnabled,false);
  assert.equal(disabledPublicAuth.json().privacyNoticeUrl,null);
  const disabledAccessRequest=await disabledApp.inject({method:"POST",url:"/auth/access-requests",payload:{email:"disabled@example.test",displayName:"Disabled User",organizationName:"Disabled Org"}});
  assert.equal(disabledAccessRequest.statusCode,503);
  await disabledApp.close();



  const platformMfaEnrollment=await beginMfaEnrollment(db,user.userId,newPassword,cfg);
  const platformMfaConfirmation=await confirmMfaEnrollment(db,user.userId,newPassword,totpCode(platformMfaEnrollment.secret),cfg);
  const platformLogin=await login(db,cfg,{email:"auth@example.test",password:newPassword,ipHash:"integration"});
  if(!platformLogin.mfaRequired)throw new Error("Expected MFA challenge for privileged platform operator");
  const verifiedPlatformLogin=await verifyMfaLogin(db,cfg,platformLogin.challengeToken,platformMfaConfirmation.recoveryCodes[0]!);
  if(!("workspaceSelectionRequired" in verifiedPlatformLogin)||!verifiedPlatformLogin.workspaceSelectionRequired)throw new Error("Expected workspace selection after MFA");
  const platformLoginSession=await selectWorkspace(db,cfg,verifiedPlatformLogin.selectionToken,"platform");
  const verifiedPlatformAccess=await verifySessionAccessToken(platformLoginSession.accessToken,cfg).catch(error=>{
    throw new Error(`Platform access token verification failed: ${error instanceof Error?error.message:"unknown"}`);
  });
  const platformSessionForAuth=await db.collection("sessions").findOne({
    tenantId:"platform",sessionId:platformLoginSession.sessionId,userId:user.userId,membershipId:"platform",
    revokedAt:{$exists:false},expiresAt:{$gt:new Date()},
  });
  const platformPermissionsForAuth=await platformPermissionsForUser(db,user.userId,new Date());
  if(!platformSessionForAuth||!platformPermissionsForAuth.length||verifiedPlatformAccess.payload.sub!==user.userId||
    verifiedPlatformAccess.payload.tenantId!=="platform"||verifiedPlatformAccess.payload.membershipId!=="platform"||
    verifiedPlatformAccess.payload.sessionId!==platformLoginSession.sessionId){
    throw new Error(`Platform auth preconditions failed: session=${Boolean(platformSessionForAuth)} permissions=${platformPermissionsForAuth.length} claims=${JSON.stringify(verifiedPlatformAccess.payload)}`);
  }
  const platformMeBeforeStepUp=await app.inject({method:"GET",url:"/auth/me",headers:{authorization:"Bearer "+platformLoginSession.accessToken}});
  if(platformMeBeforeStepUp.statusCode!==200)throw new Error(`Platform auth middleware rejected a verified session: ${platformMeBeforeStepUp.statusCode} ${platformMeBeforeStepUp.body}`);
  const platformStepUp=await app.inject({method:"POST",url:"/auth/mfa/step-up",headers:{authorization:"Bearer "+platformLoginSession.accessToken},payload:{password:newPassword,code:platformMfaConfirmation.recoveryCodes[1]!}});
  if(platformStepUp.statusCode!==200){
    const failedStepUp=await db.collection("audit_events").find({tenantId:"platform",action:"auth.mfa.step_up.failed"}).sort({occurredAt:-1}).limit(1).next();
    throw new Error(`Platform MFA step-up failed: status=${platformStepUp.statusCode} body=${platformStepUp.body} auditReason=${JSON.stringify(failedStepUp?.metadata??null)}`);
  }
  const platformMe=await app.inject({method:"GET",url:"/auth/me",headers:{authorization:"Bearer "+platformLoginSession.accessToken}});
  assert.equal(platformMe.statusCode,200);
  assert.equal(platformMe.json().principal.tenantId,"platform");
  assert.equal(platformMe.json().principal.userId,user.userId);
  assert.ok(platformMe.json().principal.platformPermissions.includes("platform.tenants.read"));
  assert.ok(await db.collection("tenants").findOne({tenantId:tenant.tenantId,status:"active"}));
  assert.ok(await db.collection("memberships").findOne({tenantId:tenant.tenantId,userId:user.userId,status:"active"}));
  const steppedUpPlatformSession=await db.collection("sessions").findOne({tenantId:"platform",sessionId:platformLoginSession.sessionId,userId:user.userId});
  assert.ok(steppedUpPlatformSession?.mfaStepUpAt instanceof Date);
  assert.ok(steppedUpPlatformSession?.mfaStepUpExpiresAt instanceof Date);
  const macQueue=await app.inject({method:"GET",url:"/platform/admin/access-requests?status=pending",headers:{authorization:"Bearer "+platformLoginSession.accessToken}});
  assert.equal(macQueue.statusCode,200,macQueue.body);
  const queuedAccessRequest=macQueue.json().data.find((item:any)=>item.emailNormalized==="prospective@example.test");
  assert.ok(queuedAccessRequest);
  const membershipsBeforeReview=await db.collection("memberships").countDocuments({userId:user.userId});
  const reviewedAccessRequest=await app.inject({method:"PATCH",url:"/platform/admin/access-requests/"+queuedAccessRequest.requestId,headers:{authorization:"Bearer "+platformLoginSession.accessToken,"idempotency-key":"access-review-0001"},payload:{status:"approved",reason:"Approved for follow-up after organization verification."}});
  assert.equal(reviewedAccessRequest.statusCode,200,reviewedAccessRequest.body);
  assert.equal(await db.collection("memberships").countDocuments({userId:user.userId}),membershipsBeforeReview);
  const repeatedReview=await app.inject({method:"PATCH",url:"/platform/admin/access-requests/"+queuedAccessRequest.requestId,headers:{authorization:"Bearer "+platformLoginSession.accessToken,"idempotency-key":"access-review-0001"},payload:{status:"approved",reason:"Approved for follow-up after organization verification."}});
  assert.equal(repeatedReview.statusCode,200);
  assert.equal(await db.collection("memberships").countDocuments({userId:user.userId}),membershipsBeforeReview);

  const platformSwitch=await app.inject({method:"POST",url:"/auth/workspace/switch",headers:{authorization:"Bearer "+platformLoginSession.accessToken},payload:{tenantId:tenant.tenantId}});
  assert.equal(platformSwitch.statusCode,200,platformSwitch.body);
  const oldPlatformMe=await app.inject({method:"GET",url:"/auth/me",headers:{authorization:"Bearer "+platformLoginSession.accessToken}});
  assert.equal(oldPlatformMe.statusCode,401);
  const routeLogin=await app.inject({method:"POST",url:"/auth/login",payload:{email:"auth@example.test",password:newPassword,tenantSlug:tenant.slug}});
  assert.equal(routeLogin.statusCode,200);
  const routeLoginChallenge=routeLogin.json() as {mfaRequired:boolean;challengeToken:string};
  assert.equal(routeLoginChallenge.mfaRequired,true);
  assert.ok(routeLoginChallenge.challengeToken);
  const routeMfaVerify=await app.inject({method:"POST",url:"/auth/mfa/verify",payload:{
    challengeToken:routeLoginChallenge.challengeToken,
    code:platformMfaConfirmation.recoveryCodes[2]!,
  }});
  assert.equal(routeMfaVerify.statusCode,200,routeMfaVerify.body);
  const routeBody=routeMfaVerify.json() as {accessToken:string;sessionId:string};
  assert.ok(routeBody.accessToken);
  const me=await app.inject({method:"GET",url:"/auth/me",headers:{authorization:"Bearer "+routeBody.accessToken}});
  assert.equal(me.statusCode,200);
  assert.equal(me.json().principal.userId,user.userId);
  const routeLogout=await app.inject({method:"POST",url:"/auth/logout",headers:{authorization:"Bearer "+routeBody.accessToken}});
  assert.equal(routeLogout.statusCode,204);
  const meAfterLogout=await app.inject({method:"GET",url:"/auth/me",headers:{authorization:"Bearer "+routeBody.accessToken}});
  assert.equal(meAfterLogout.statusCode,401);
  await app.close();
 }finally{await db.dropDatabase();await client.close();}
});
