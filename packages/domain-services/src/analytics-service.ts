import type {Db} from "mongodb";
import {AnalyticsQuerySchema} from "@zuri/domain-contracts";

const metricQueries:Record<string,{collection:string;filter?:Record<string,unknown>}>={
 invoices:{collection:"erp_invoices"},
 openInvoices:{collection:"erp_invoices",filter:{status:{$in:["issued","partially_paid"]}}},
 purchaseOrders:{collection:"erp_purchase_orders"},
 employees:{collection:"hr_employees"},
 activeEmployees:{collection:"hr_employees",filter:{status:"active"}},
 assets:{collection:"assets"},
 activeAssets:{collection:"assets",filter:{status:"active"}},
 openMaintenanceOrders:{collection:"maintenance_work_orders",filter:{status:"open"}},
 projects:{collection:"projects"},
 activeProjects:{collection:"projects",filter:{status:"active"}},
 crmAccounts:{collection:"crm_accounts"},
 openOpportunities:{collection:"crm_opportunities",filter:{stage:{$nin:["won","lost"]}}},
 pendingPayments:{collection:"payment_intents",filter:{status:{$in:["pending","authorized"]}}},
 payrollRuns:{collection:"payroll_runs"}
};

/**
 * Read-only allowlisted metrics. The caller must supply the exact set of
 * module permissions granted to the principal; missing permissions omit
 * the metric and prevent its underlying collection from being queried.
 */
export async function getOperationalAnalytics(db:Db,input:unknown,allowedMetrics:ReadonlySet<string>){
 const query=AnalyticsQuerySchema.parse(input);
 const from=new Date(query.from),to=new Date(query.to);
 const scope={tenantId:query.tenantId,organizationId:query.organizationId,createdAt:{$gte:from,$lte:to}};
 const selected=Object.entries(metricQueries).filter(([metric])=>allowedMetrics.has(metric));
 const values=await Promise.all(selected.map(async([metric,spec])=>{
  const count=await db.collection(spec.collection).countDocuments({...scope,...(spec.filter??{})});
  return [metric,count] as const;
 }));
 return {
  tenantId:query.tenantId,organizationId:query.organizationId,
  period:{from:query.from,to:query.to},generatedAt:new Date().toISOString(),
  metrics:Object.fromEntries(values)
 };
}
