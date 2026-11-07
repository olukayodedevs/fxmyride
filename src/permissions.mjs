export const PERMISSIONS={
 'leads.view':'View customer leads','leads.edit':'Edit leads, notes and callback reminders','bookings.manage':'Manage bookings and blocked time',
 'posts.create':'Create blog drafts','posts.editOwn':'Edit own articles','posts.editAll':'Edit all articles','posts.publish':'Approve, publish and schedule articles',
 'media.upload':'Upload blog images','media.delete':'Permanently remove unused archived images (Owner only)','reviews.manage':'Manage customer reviews','services.edit':'Edit services and prices','settings.edit':'Edit business settings',
 'communications.view':'View communication drafts, templates and history','communications.manage':'Create and edit communication drafts and templates','communications.automations':'Configure communication automation rules and generate unsent drafts','inventory.view':'View stock and usage','inventory.manage':'Manage inventory and stock usage','dispatch.view':'View dispatch and technician assignments','dispatch.manage':'Assign and manage dispatch','reports.view':'View business reports','finance.view':'View estimates, invoices and payments','finance.manage':'Manage estimates, invoices and payment records',
 'data.export':'Export customer and content data','users.manage':'Manage non-owner staff and their permissions','audit.view':'View activity history',
 'settings.view':'View configuration and enforcement status','roles.manage':'Manage custom role templates',
 'finance.approve':'Issue financial documents, credit notes and financial period locks',
 'documents.view':'View issued document snapshots and access history','documents.manage':'Manage PDF cache and document lifecycle','documents.hold':'Place and release document legal holds',
 'backups.view':'View backup policy and integrity status','backups.manage':'Create encrypted backups and manage backup policy','backups.restore':'Verify isolated backup restoration',
 'privacy.manage':'Manage reviewed privacy requests and anonymization',
 'services.view':'View the internal service catalogue','services.publish':'Publish catalogue prices to existing public service packages','events.view':'View event operations and registrations','events.manage':'Manage event operations and templates','events.checkin':'Check in event residents','events.convert':'Convert resident requests into draft work orders','events.assign':'Assign event technicians and inventory',
 'reviews.request':'Create verified job review invitations','reviews.respond':'Moderate feedback and record business responses','growth.view':'View editorial and review analytics',
 'communications.approve':'Approve communication drafts for internal review',
 'integrations.view':'View provider configuration and connection health','integrations.manage':'Manage provider configuration and protected credentials','system.view':'View operational health and integration status'};
// Never delegate destruction and irreversible or credential-control capabilities.
// Owner retains all permissions; Administrator retains virtually all daily-work access.
export const OWNER_ONLY_PERMISSIONS=Object.freeze(['media.delete','privacy.manage','documents.hold','integrations.manage','backups.restore']);
export const NON_DELEGABLE_ADMIN_PERMISSIONS=Object.freeze(['users.manage','roles.manage']);
export const ADMINISTRATOR_PERMISSIONS=Object.freeze(Object.keys(PERMISSIONS).filter(p=>!OWNER_ONLY_PERMISSIONS.includes(p)));
export function permissionList(user){try{const list=JSON.parse(user?.permissions||'[]');return Array.isArray(list)?list.filter(p=>typeof p==='string'&&Object.hasOwn(PERMISSIONS,p)):[];}catch{return [];}}
export function can(user,p){return !!user&&user.active!==0&&user.active!==false&&Object.hasOwn(PERMISSIONS,p)&&((user.is_owner===1||user.is_owner===true)||(!OWNER_ONLY_PERMISSIONS.includes(p)&&permissionList(user).includes(p)));}
export function publicUser(u){return {id:u.id,username:u.username,name:u.name,email:u.email||'',is_owner:!!u.is_owner,permissions:permissionList(u),active:!!u.active,two_factor:!!u.totp_secret,record_scope:u.record_scope||'all',...(u.role_id?{role_id:u.role_id}:{})};}
export function requirePermission(u,p){if(!can(u,p))throw Object.assign(Error('You do not have permission for this action.'),{status:403});}
