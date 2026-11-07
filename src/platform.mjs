import {migrateGovernance,handleGovernanceAPI,canAccessWorkOrder} from './governance.mjs';
import {migrateFinancialDocuments,handleFinancialDocumentsAPI} from './financial-documents.mjs';
import {migrateDataProtection,handleDataProtectionAPI} from './data-protection.mjs';
import {migrateCommercialEvents,handleCommercialEventsAPI} from './commercial-events.mjs';
import {migrateGrowth,handleGrowthAPI} from './growth.mjs';
import {migrateAutomationPlatform,handleAutomationPlatformAPI} from './automation-platform.mjs';
import {migrateWorkspaceOperations,handleWorkspaceOperationsAPI} from './workspace-operations.mjs';
import {can} from './permissions.mjs';
import {migrateAdminNotifications,handleAdminNotificationsAPI} from './admin-notifications.mjs';
import {handleBookingWorkflow} from './booking-workflow.mjs';

export const platformMethods=Object.fromEntries(['governance','roles','staff-invitations','sessions','ownership-transfer','documents','backups','exports','privacy','catalogue','event-operations','blog-editorial','review-requests','growth','media-management','automations','integrations','job-checklists','staff-availability','admin-notifications','booking-workflow'].map(route=>[route,['GET','POST']]));
Object.assign(platformMethods,{'service-history':['GET'],analytics:['GET'],'system-health':['GET']});
export function migratePlatform(db){
 db.exec('SAVEPOINT platform_migration');
 try{
  for(const migrate of [migrateGovernance,migrateCommercialEvents,migrateFinancialDocuments,migrateDataProtection,migrateGrowth,migrateAutomationPlatform,migrateWorkspaceOperations,migrateAdminNotifications])migrate(db);
  db.exec('RELEASE platform_migration');
 }catch(error){db.exec('ROLLBACK TO platform_migration; RELEASE platform_migration');throw error;}
}
export function platformAPI(context){
 for(const handle of [handleGovernanceAPI,handleFinancialDocumentsAPI,handleDataProtectionAPI,handleCommercialEventsAPI,handleGrowthAPI,handleAutomationPlatformAPI,handleWorkspaceOperationsAPI,handleAdminNotificationsAPI,handleBookingWorkflow]){
  const result=handle(context);if(result!==undefined)return result;
 }
}
export function enforceRecordScope(db,user,route,method,data,query){
 if(user?.is_owner||user?.record_scope!=='assigned')return;
 const fail=()=>{throw Object.assign(Error('This record is outside your assigned work.'),{status:403});};
 // Exports and cross-customer management require unrestricted record access.
 if(['export','exports','privacy','finance','documents','analytics','automations','event-operations','backups'].includes(route))fail();
 if(route==='service-history'){
  if(!db.prepare('SELECT 1 FROM job_assignments a JOIN work_orders w ON w.id=a.work_order_id WHERE a.user_id=? AND w.customer_id=?').get(user.id,query.get('customer_id')))fail();
 }
 if(method==='GET'){if(route==='job-checklists'&&!canAccessWorkOrder(db,user,query.get('work_order_id')))fail();return;}
 if(route==='crm'){
  if(!['job_progress'].includes(data.action)||!canAccessWorkOrder(db,user,data.id))fail();
 }else if(route==='job-checklists'){
  if(!canAccessWorkOrder(db,user,data.work_order_id))fail();
 }else if(['leads','bookings','staff-availability','operations'].includes(route))fail();
}
export function filterLegacyResult(db,user,route,method,result){
 if(method!=='GET')return result;
 if(route==='service-history'&&!can(user,'finance.view'))result={...result,estimates:[],invoices:[],payments:[],finance_visible:false};
 if(route==='operations'&&!can(user,'finance.view')&&result&&!Array.isArray(result)){
  result={...result,finance_visible:false};for(const key of ['payments_cents','outstanding_cents','total_invoiced_cents'])if(key in result)result[key]=null;
 }
 if(user?.is_owner||user?.record_scope!=='assigned')return result;
 const jobs=db.prepare('SELECT w.id,w.customer_id,w.vehicle_id,w.lead_id,w.booking_id FROM work_orders w JOIN job_assignments a ON a.work_order_id=w.id WHERE a.user_id=?').all(user.id);
 const ids=key=>new Set(jobs.map(j=>j[key]));const jobIds=ids('id'),customerIds=ids('customer_id'),bookingIds=ids('booking_id');
 if(route==='leads')return result.filter(r=>ids('lead_id').has(r.id));
 if(route==='bookings')return result.filter(r=>bookingIds.has(r.id));
 if(route==='crm'||route==='service-history'){
  result={...result};for(const [key,set] of [['customers',customerIds],['orders',jobIds],['bookings',bookingIds]])if(result[key])result[key]=result[key].filter(r=>set.has(r.id));
  if(result.vehicles)result.vehicles=result.vehicles.filter(r=>ids('vehicle_id').has(r.id));
  if(result.assignments)result.assignments=result.assignments.filter(r=>jobIds.has(r.work_order_id));
  if(result.staff)result.staff=result.staff.filter(r=>r.id===user.id);
  if(result.knownCustomerPhones)result.knownCustomerPhones=[];if(result.knownCustomerEmails)result.knownCustomerEmails=[];
 }
 if(route==='operations'&&result.orders)result={...result,orders:result.orders.filter(r=>jobIds.has(r.id)),assignments:result.assignments.filter(r=>jobIds.has(r.work_order_id)),staff:result.staff.filter(r=>r.id===user.id)};
 return result;
}
