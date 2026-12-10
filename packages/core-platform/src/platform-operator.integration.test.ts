import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { MongoClient } from "mongodb";
import { grantPlatformOperator, platformPermissionsForUser, revokePlatformOperator } from "./platform-operator-service.js";

const uri=process.env.MONGODB_TEST_URI;

test("platform operator grants provision ABAC allow policies and revoke them atomically",{skip:!uri},async()=>{
 const client=new MongoClient(uri!);await client.connect();
 const db=client.db("zuri_platform_operator_it_"+randomUUID().replaceAll("-",""));
 await db.createCollection("platform_operator_grants");
 await db.createCollection("policies");
 const session=client.startSession();
 try{
  let grantId="";
  await session.withTransaction(async()=>{
   const grant=await grantPlatformOperator(db,session,{
    userId:"operator-a",
    permissionKeys:["platform.audit.read","platform.sessions.revoke"],
    reason:"Provision a narrowly scoped platform operator for the integration test."
   },"test:platform-operator-grant");
   grantId=grant.grantId;
  });
  const policy=await db.collection("policies").findOne({tenantId:"platform",key:"platform-operator:"+grantId,status:"active"});
  assert.ok(policy,"grant creation must provision the matching platform-scoped ABAC allow policy");
  assert.deepEqual(policy.subject,{userId:"operator-a"});
  assert.deepEqual(policy.resource,{resourceType:"platform_admin"});
  assert.deepEqual(policy.actions,["platform.audit.read","platform.sessions.revoke"]);
  assert.deepEqual(await platformPermissionsForUser(db,"operator-a"),["platform.audit.read","platform.sessions.revoke"]);

  await session.withTransaction(async()=>{
   await revokePlatformOperator(db,session,grantId,"test:platform-operator-revoke");
  });
  const revoked=await db.collection("policies").findOne({tenantId:"platform",key:"platform-operator:"+grantId});
  assert.equal(revoked?.status,"inactive");
  assert.deepEqual(await platformPermissionsForUser(db,"operator-a"),[]);
 }finally{
  await session.endSession();await db.dropDatabase();await client.close();
 }
});
