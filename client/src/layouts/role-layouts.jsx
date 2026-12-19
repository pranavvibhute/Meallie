import { NavLink } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Feedback } from '@/components/shared/feedback';
import { useLogout } from '@/features/auth/auth-hooks';
import { useBusinessSettings } from '@/features/settings/settings-hooks';
import { ownerLinks, customerLinks } from './navigation';

function Sidebar({ user, owner }) {
  const { logout, signingOut, error } = useLogout();
  const links = owner ? ownerLinks : customerLinks;
  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand-mark">M</span>
        <span>Meallie<small>{owner ? 'Business operations' : 'Your meals'}</small></span>
      </div>
      <nav aria-label="Main navigation">
        {links.map(([path, title]) => (
          <NavLink key={path} to={'/' + path} className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}>
            {title}
          </NavLink>
        ))}
      </nav>
      <div className="sidebar-account">
        <strong>{user.name}</strong>
        <small>{owner ? 'Owner' : 'Customer'}</small>
        <Button variant="outline" disabled={signingOut} onClick={logout}>{signingOut ? 'Signing out…' : 'Sign out'}</Button>
        {error && <Feedback>{error}</Feedback>}
      </div>
    </aside>
  );
}

export function RoleLayout({ user, children }) {
  const owner = user.role === 'OWNER';
  const business = useBusinessSettings();
  return (
    <div className={'workspace ' + (owner ? 'owner' : 'customer')}>
      <Sidebar user={user} owner={owner} />
      <div className="main-region">
        <header className="topbar"><span>{business.data?.businessName || 'Meallie'}</span><small>{user.name}</small></header>
        <main className="content">{children}</main>
      </div>
    </div>
  );
}
