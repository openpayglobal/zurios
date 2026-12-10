import type {Db} from "mongodb";

/**
 * Idempotent tenant-scoped uniqueness and query indexes for the business
 * domain collections. These are created before API readiness; duplicate
 * business identifiers therefore fail closed at the database boundary.
 */
export async function ensureDomainServiceIndexes(db:Db):Promise<void>{
 await Promise.all([
  // Inventory — the ledger is append-only; balances and reservations are projections.
  db.collection("inventory_warehouses").createIndex({tenantId:1,warehouseId:1},{unique:true,name:"uq_inventory_warehouse_tenant_id"}),
  db.collection("inventory_warehouses").createIndex({tenantId:1,code:1},{unique:true,name:"uq_inventory_warehouse_tenant_code"}),
  db.collection("inventory_stock_balances").createIndex({tenantId:1,warehouseId:1,sku:1},{unique:true,name:"uq_inventory_balance_tenant_warehouse_sku"}),
  db.collection("inventory_stock_ledger").createIndex({tenantId:1,movementId:1,leg:1},{unique:true,name:"uq_inventory_ledger_movement_leg"}),
  db.collection("inventory_reservations").createIndex({tenantId:1,reservationId:1},{unique:true,name:"uq_inventory_reservation_tenant_id"}),

  // ERP — account, period, purchasing, invoice, journal and allocation identities.
  db.collection("erp_accounts").createIndex({tenantId:1,accountCode:1},{unique:true,name:"uq_erp_account_tenant_code"}),
  db.collection("erp_fiscal_periods").createIndex({tenantId:1,periodId:1},{unique:true,name:"uq_erp_fiscal_period_tenant_id"}),
  db.collection("erp_purchase_orders").createIndex({tenantId:1,orderNumber:1},{unique:true,name:"uq_erp_purchase_order_tenant_number"}),
  db.collection("erp_purchase_order_receipts").createIndex({tenantId:1,receiptId:1},{unique:true,name:"uq_erp_purchase_receipt_tenant_id"}),
  db.collection("erp_invoices").createIndex({tenantId:1,invoiceId:1},{unique:true,name:"uq_erp_invoice_tenant_id"}),
  db.collection("erp_invoices").createIndex({tenantId:1,organizationId:1,createdAt:1,status:1},{name:"ix_erp_invoice_org_created_status"}),
  db.collection("erp_journal_entries").createIndex({tenantId:1,entryNumber:1},{unique:true,name:"uq_erp_journal_entry_tenant_number"}),
  db.collection("erp_payment_allocations").createIndex({tenantId:1,paymentId:1,invoiceId:1},{unique:true,name:"uq_erp_payment_invoice_allocation"}),

  // POS — terminal and shift lifecycle, sales, refunds and offline replay sequence.
  db.collection("pos_terminals").createIndex({tenantId:1,terminalId:1},{unique:true,name:"uq_pos_terminal_tenant_id"}),
  db.collection("pos_cashier_shifts").createIndex({tenantId:1,shiftId:1},{unique:true,name:"uq_pos_shift_tenant_id"}),
  db.collection("pos_cashier_shifts").createIndex({tenantId:1,terminalId:1},{unique:true,partialFilterExpression:{status:"open"},name:"uq_pos_open_shift_per_terminal"}),
  db.collection("pos_sales").createIndex({tenantId:1,saleId:1},{unique:true,name:"uq_pos_sale_tenant_id"}),
  db.collection("pos_refunds").createIndex({tenantId:1,refundId:1},{unique:true,name:"uq_pos_refund_tenant_id"}),
  db.collection("pos_offline_commands").createIndex({tenantId:1,terminalId:1,sequence:1},{unique:true,name:"uq_pos_offline_terminal_sequence"}),

  // CRM — independently addressable customer relationship records.
  db.collection("crm_accounts").createIndex({tenantId:1,accountId:1},{unique:true,name:"uq_crm_account_tenant_id"}),
  db.collection("crm_contacts").createIndex({tenantId:1,contactId:1},{unique:true,name:"uq_crm_contact_tenant_id"}),
  db.collection("crm_leads").createIndex({tenantId:1,leadId:1},{unique:true,name:"uq_crm_lead_tenant_id"}),
  db.collection("crm_opportunities").createIndex({tenantId:1,opportunityId:1},{unique:true,name:"uq_crm_opportunity_tenant_id"}),
  db.collection("crm_activities").createIndex({tenantId:1,activityId:1},{unique:true,name:"uq_crm_activity_tenant_id"}),

  // HR and payroll — employee, leave and payroll run identity.
  db.collection("hr_employees").createIndex({tenantId:1,employeeId:1},{unique:true,name:"uq_hr_employee_tenant_id"}),
  db.collection("hr_leave_requests").createIndex({tenantId:1,leaveRequestId:1},{unique:true,name:"uq_hr_leave_request_tenant_id"}),
  db.collection("payroll_runs").createIndex({tenantId:1,payrollRunId:1},{unique:true,name:"uq_payroll_run_tenant_id"}),

  // Payments — provider events are idempotent and tenant/provider scoped.
  db.collection("payment_intents").createIndex({tenantId:1,paymentId:1},{unique:true,name:"uq_payment_intent_tenant_id"}),
  db.collection("payment_provider_events").createIndex({tenantId:1,providerId:1,providerEventId:1},{unique:true,name:"uq_payment_provider_event"}),

  // Commerce, assets, projects and workflow automation.
  db.collection("commerce_products").createIndex({tenantId:1,productId:1},{unique:true,name:"uq_commerce_product_tenant_id"}),
  db.collection("commerce_orders").createIndex({tenantId:1,orderId:1},{unique:true,name:"uq_commerce_order_tenant_id"}),
  db.collection("assets").createIndex({tenantId:1,assetId:1},{unique:true,name:"uq_asset_tenant_id"}),
  db.collection("maintenance_work_orders").createIndex({tenantId:1,workOrderId:1},{unique:true,name:"uq_maintenance_work_order_tenant_id"}),
  db.collection("projects").createIndex({tenantId:1,projectId:1},{unique:true,name:"uq_project_tenant_id"}),
  db.collection("project_tasks").createIndex({tenantId:1,taskId:1},{unique:true,name:"uq_project_task_tenant_id"}),
  db.collection("time_entries").createIndex({tenantId:1,timeEntryId:1},{unique:true,name:"uq_time_entry_tenant_id"}),
  db.collection("workflow_definitions").createIndex({tenantId:1,workflowId:1},{unique:true,name:"uq_workflow_definition_tenant_id"}),
  db.collection("workflow_runs").createIndex({tenantId:1,runId:1},{unique:true,name:"uq_workflow_run_tenant_id"}),
  db.collection("workflow_tasks").createIndex({tenantId:1,taskId:1},{unique:true,name:"uq_workflow_task_tenant_id"}),

  db.collection("erp_purchase_orders").createIndex({tenantId:1,organizationId:1,createdAt:1},{name:"ix_erp_purchase_order_org_created"}),

  db.collection("hr_employees").createIndex({tenantId:1,organizationId:1,createdAt:1,status:1},{name:"ix_hr_employee_org_created_status"}),

  db.collection("assets").createIndex({tenantId:1,organizationId:1,createdAt:1,status:1},{name:"ix_asset_org_created_status"}),

  db.collection("maintenance_work_orders").createIndex({tenantId:1,organizationId:1,createdAt:1,status:1},{name:"ix_maintenance_org_created_status"}),

  db.collection("projects").createIndex({tenantId:1,organizationId:1,createdAt:1,status:1},{name:"ix_project_org_created_status"}),

  db.collection("crm_accounts").createIndex({tenantId:1,organizationId:1,createdAt:1},{name:"ix_crm_account_org_created"}),

  db.collection("crm_opportunities").createIndex({tenantId:1,organizationId:1,createdAt:1,stage:1},{name:"ix_crm_opportunity_org_created_stage"}),

  db.collection("payment_intents").createIndex({tenantId:1,organizationId:1,createdAt:1,status:1},{name:"ix_payment_intent_org_created_status"}),

  db.collection("payroll_runs").createIndex({tenantId:1,organizationId:1,createdAt:1},{name:"ix_payroll_run_org_created"}),

  // Supply chain — shipment and carrier event identities.
  db.collection("supply_chain_shipments").createIndex({tenantId:1,shipmentId:1},{unique:true,name:"uq_shipment_tenant_id"}),
  db.collection("supply_chain_shipments").createIndex({tenantId:1,organizationId:1,status:1,expectedDeliveryAt:1},{name:"ix_shipment_org_status_eta"}),
  db.collection("supply_chain_shipments").createIndex({tenantId:1,organizationId:1,carrierId:1,trackingNumber:1},{name:"ix_shipment_carrier_tracking"}),
  db.collection("supply_chain_carrier_events").createIndex({tenantId:1,carrierId:1,providerEventId:1},{unique:true,name:"uq_carrier_provider_event"}),
  db.collection("supply_chain_carrier_events").createIndex({tenantId:1,shipmentId:1,occurredAt:-1},{name:"ix_carrier_event_shipment_time"})
 ]);
}
