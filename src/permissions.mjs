export const PERMISSIONS={
 'leads.view':'View customer leads','leads.edit':'Edit leads, notes and callback reminders','bookings.manage':'Manage bookings and blocked time',
 'posts.create':'Create blog drafts','posts.editOwn':'Edit own articles','posts.editAll':'Edit all articles','posts.publish':'Approve, publish and schedule articles',
 'media.upload':'Upload blog images','reviews.manage':'Manage customer reviews','services.edit':'Edit services and prices','settings.edit':'Edit business settings',
 'data.export':'Export customer and content data','users.manage':'Manage non-owner staff and their permissions','audit.view':'View activity history'};
export function can(user,p){return !!user&&(user.is_owner===1||JSON.parse(user.permissions||'[]').includes(p));}
export function publicUser(u){return {id:u.id,username:u.username,name:u.name,is_owner:!!u.is_owner,permissions:JSON.parse(u.permissions||'[]'),active:!!u.active,two_factor:!!u.totp_secret};}
export function requirePermission(u,p){if(!can(u,p))throw Object.assign(Error('You do not have permission for this action.'),{status:403});}
