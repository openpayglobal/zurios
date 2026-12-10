import type {ClientSession,Db} from "mongodb";
import {z} from "zod";
import {newId} from "./ids.js";
import {coreCollections} from "./repositories.js";
const schema=z.object({key:z.string().min(2).max(100),effect:z.enum(["allow","deny"]),priority:z.number().int().min(0).max(10000),subject:z.record(z.string(),z.unknown()).default({}),resource:z.record(z.string(),z.unknown()).default({}),actions:z.array(z.string().min(1)).min(1).max(100),conditions:z.record(z.string(),z.unknown()).default({})});
export async function upsertPolicy(db:Db,tenantId:string,actorId:string,input:unknown,session?:ClientSession){
 const d=schema.parse(input),now=new Date(),policyId=newId("pol");
 await coreCollections(db).policies.updateOne({tenantId,key:d.key},{$set:{...d,status:"active",updatedAt:now,updatedBy:actorId},$setOnInsert:{tenantId,policyId,createdAt:now,createdBy:actorId}},{upsert:true,...(session?{session}:{})});
 return coreCollections(db).policies.findOne({tenantId,key:d.key},session?{session}:{});
}
export async function deactivatePolicy(db:Db,tenantId:string,key:string,actorId:string,session?:ClientSession){
 const r=await coreCollections(db).policies.updateOne({tenantId,key},{$set:{status:"inactive",updatedAt:new Date(),updatedBy:actorId}},session?{session}:{});
 if(!r.matchedCount)throw new Error("POLICY_NOT_FOUND");
}
