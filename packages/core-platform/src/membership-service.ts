import type {ClientSession,Db} from "mongodb";
import {z} from "zod";
import {newId} from "./ids.js";
import {coreCollections} from "./repositories.js";
import {upsertPolicy,deactivatePolicy} from "./policy-service.js";
import type {MembershipDocument} from "./types.js";

const schema=z.object({
 userId:z.string().min(1),
 organizationIds:z.array(z.string().min(1)).max(50).default([]),
 locationIds:z.array(z.string().min(1)).max(100).default([]),
 roleIds:z.array(z.string().min(1)).max(50).default([])
});
function assertUnique(values:string[],code:string){if(new Set(values).size!==values.length)throw new Error(code);}

async function deactivateMembershipPolicy(db:Db,tenantId:string,membershipId:string,actorId:string,session?:ClientSession){
 const key="membership-role:"+membershipId;
 const policy=await coreCollections(db).policies.findOne({tenantId,key},session?{session}:{});
 if(policy)await deactivatePolicy(db,tenantId,key,actorId,session);
}

async function provisionMembershipPolicy(db:Db,tenantId:string,actorId:string,membership:MembershipDocument,session?:ClientSession){
 const c=coreCollections(db);
 const roles=membership.roleIds.length?await c.roles.find(
  {tenantId,roleId:{$in:membership.roleIds},status:"active"},
  {projection:{_id:0,permissionKeys:1},...(session?{session}:{})}
 ).toArray():[];
 const actions=[...new Set(roles.flatMap(role=>role.permissionKeys??[]))].sort();
 if(!actions.length){
  await deactivateMembershipPolicy(db,tenantId,membership.membershipId,actorId,session);
  return;
 }
 await upsertPolicy(db,tenantId,actorId,{
  key:"membership-role:"+membership.membershipId,effect:"allow",priority:0,
  subject:{userId:membership.userId,membershipId:membership.membershipId},
  resource:{},actions,conditions:{}
 },session);
}

export async function createMembership(db:Db,tenantId:string,actorId:string,input:unknown,session?:ClientSession,options?:{allowInvitedUser?:boolean;forceInvited?:boolean;allowProvisioningTenant?:boolean}){
 if(!session){
  const transaction=db.client.startSession();
  try{
   let created:MembershipDocument|undefined;
   await transaction.withTransaction(async()=>{created=await createMembership(db,tenantId,actorId,input,transaction,options);});
   if(!created)throw new Error("MEMBERSHIP_CREATE_TRANSACTION_FAILED");
   return created;
  }finally{await transaction.endSession();}
 }
 const d=schema.parse(input),c=coreCollections(db);
 assertUnique(d.organizationIds,"DUPLICATE_ORGANIZATION_SCOPE");
 assertUnique(d.locationIds,"DUPLICATE_LOCATION_SCOPE");
 assertUnique(d.roleIds,"DUPLICATE_ROLE_ASSIGNMENT");
 if(!await c.tenants.findOne({tenantId,status:options?.allowProvisioningTenant?{$in:["active","provisioning"]}:"active"},{session}))throw new Error("TENANT_NOT_ACTIVE");
 const user=await c.users.findOne({userId:d.userId,status:options?.allowInvitedUser?{$in:["active","invited"]}:"active"},{session});
 if(!user)throw new Error("ACTIVE_USER_REQUIRED");
 if(d.organizationIds.length&&await c.organizations.countDocuments({tenantId,organizationId:{$in:d.organizationIds},status:"active"},{session})!==d.organizationIds.length)throw new Error("INVALID_ORGANIZATION_SCOPE");
 if(d.locationIds.length){
  const locations=await c.locations.find({tenantId,locationId:{$in:d.locationIds},status:"active"},{projection:{_id:0,locationId:1,organizationId:1},session}).toArray();
  if(locations.length!==d.locationIds.length)throw new Error("INVALID_LOCATION_SCOPE");
  const allowedOrganizations=new Set(d.organizationIds);
  if(locations.some(location=>!allowedOrganizations.has(location.organizationId)))throw new Error("INVALID_LOCATION_ORGANIZATION_SCOPE");
 }
 if(d.roleIds.length&&await c.roles.countDocuments({tenantId,roleId:{$in:d.roleIds},status:"active"},{session})!==d.roleIds.length)throw new Error("INVALID_ROLE_ASSIGNMENT");
 if(await c.memberships.findOne({tenantId,userId:d.userId,status:{$in:["invited","active","suspended"]}},{session}))throw new Error("MEMBERSHIP_ALREADY_EXISTS");
 const now=new Date();
 const doc:MembershipDocument={
  tenantId,membershipId:newId("mem"),userId:d.userId,organizationIds:d.organizationIds,
  locationIds:d.locationIds,roleIds:d.roleIds,
  status:(options?.forceInvited||user.status==="invited"?"invited":"active"),
  createdAt:now,updatedAt:now,createdBy:actorId,updatedBy:actorId
 };
 await c.memberships.insertOne(doc,{session});
 await provisionMembershipPolicy(db,tenantId,actorId,doc,session);
 return doc;
}

export async function revokeMembership(db:Db,tenantId:string,membershipId:string,actorId:string,session?:ClientSession){
 if(!session){
  const transaction=db.client.startSession();
  try{await transaction.withTransaction(async()=>revokeMembership(db,tenantId,membershipId,actorId,transaction));}
  finally{await transaction.endSession();}
  return;
 }
 const now=new Date(),c=coreCollections(db);
 const r=await c.memberships.updateOne({tenantId,membershipId,status:{$ne:"revoked"}},{$set:{status:"revoked",updatedAt:now,updatedBy:actorId}},{session});
 if(!r.matchedCount)throw new Error("MEMBERSHIP_NOT_FOUND");
 await c.sessions.updateMany({tenantId,membershipId,revokedAt:{$exists:false}},{$set:{revokedAt:now,updatedAt:now,updatedBy:actorId}},{session});
 await deactivateMembershipPolicy(db,tenantId,membershipId,actorId,session);
}

export async function setMembershipStatus(db:Db,tenantId:string,membershipId:string,status:"active"|"suspended"|"revoked",actorId:string,session?:ClientSession){
 if(!session){
  const transaction=db.client.startSession();
  try{
   let updated:MembershipDocument|null=null;
   await transaction.withTransaction(async()=>{updated=await setMembershipStatus(db,tenantId,membershipId,status,actorId,transaction);});
   if(!updated)throw new Error("MEMBERSHIP_NOT_FOUND");
   return updated;
  }finally{await transaction.endSession();}
 }
 const now=new Date(),c=coreCollections(db);
 const result=await c.memberships.updateOne({tenantId,membershipId,status:{$ne:"revoked"}},{$set:{status,updatedAt:now,updatedBy:actorId}},{session});
 if(!result.matchedCount)throw new Error("MEMBERSHIP_NOT_FOUND");
 if(status!=="active")await c.sessions.updateMany({tenantId,membershipId,revokedAt:{$exists:false}},{$set:{revokedAt:now,updatedAt:now,updatedBy:actorId}},{session});
 const membership=await c.memberships.findOne({tenantId,membershipId},{session});
 if(!membership)throw new Error("MEMBERSHIP_NOT_FOUND");
 if(status==="active")await provisionMembershipPolicy(db,tenantId,actorId,membership,session);
 if(status==="revoked")await deactivateMembershipPolicy(db,tenantId,membershipId,actorId,session);
 return membership;
}
