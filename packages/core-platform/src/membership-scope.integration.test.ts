import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {MongoClient} from "mongodb";
import {createMembership} from "./membership-service.js";

const uri=process.env.MONGODB_TEST_URI;

test("membership locations must belong to one of the assigned organizations",{skip:!uri},async()=>{
 const client=new MongoClient(uri!);await client.connect();
 const db=client.db(`zuri_membership_scope_${randomUUID().replaceAll("-","")}`);
 try{
  await db.collection("tenants").insertOne({tenantId:"tenant-a",status:"active"});
  await db.collection("users").insertMany([{userId:"user-a",status:"active"},{userId:"user-invited",status:"invited"}]);
  await db.createCollection("memberships");
  await db.createCollection("policies");
  await db.collection("roles").insertOne({tenantId:"tenant-a",roleId:"role-reader",permissionKeys:["tenant.read","tenant.read"],status:"active"});
  await db.collection("organizations").insertMany([
   {tenantId:"tenant-a",organizationId:"org-a",status:"active"},
   {tenantId:"tenant-a",organizationId:"org-b",status:"active"}
  ]);
  await db.collection("locations").insertMany([
   {tenantId:"tenant-a",locationId:"loc-a",organizationId:"org-a",status:"active"},
   {tenantId:"tenant-a",locationId:"loc-b",organizationId:"org-b",status:"active"}
  ]);

  await assert.rejects(
   ()=>createMembership(db,"tenant-a","admin",{userId:"user-a",organizationIds:["org-a"],locationIds:["loc-b"]}),
   /INVALID_LOCATION_ORGANIZATION_SCOPE/
  );
  const valid=await createMembership(db,"tenant-a","admin",{userId:"user-a",organizationIds:["org-a"],locationIds:["loc-a"],roleIds:["role-reader"]});
  assert.deepEqual(valid.organizationIds,["org-a"]);
  assert.deepEqual(valid.locationIds,["loc-a"]);
  const policy=await db.collection("policies").findOne({tenantId:"tenant-a",key:"membership-role:"+valid.membershipId});
  assert.ok(policy,"creating a role-bearing membership must provision its ABAC allow policy in the same operation");
  assert.deepEqual(policy.actions,["tenant.read"]);
  assert.deepEqual(policy.subject,{userId:"user-a",membershipId:valid.membershipId});
  const invited=await createMembership(db,"tenant-a","admin",{userId:"user-invited",organizationIds:["org-a"],locationIds:[],roleIds:["role-reader"]},undefined,{allowInvitedUser:true});
  assert.equal(invited.status,"invited");
  const invitedPolicy=await db.collection("policies").findOne({tenantId:"tenant-a",key:"membership-role:"+invited.membershipId});
  assert.ok(invitedPolicy,"invited memberships may be pre-provisioned but remain blocked by active-membership authentication checks");
 }finally{
  await db.dropDatabase();await client.close();
 }
});
