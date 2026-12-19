import { Navigate, Route, Routes, Link } from 'react-router-dom';
import { AuthPage } from './features/auth/auth-page';
import { CustomersPage } from './features/customers/customers-page';
import { SettingsPage } from './features/settings/settings-page';
import { CurrentMenuPage } from './features/menus/current-menu-page';
import { MenusPage } from './features/menus/menus-page';
import { CalendarPage } from './features/calendar/calendar-page';
import { OrdersPage } from './features/orders/orders-page';
import { PreparationPage } from './features/orders/preparation-page';
import { BillingPage } from './features/billing/billing-page';
import { DashboardPage } from './features/dashboard/dashboard-page';
import { Pending } from './components/shared/feedback';
import { useSession } from './features/auth/auth-hooks';
import { RoleLayout } from './layouts/role-layouts';

function Workspace({ user }) {
  const owner = user.role === 'OWNER';
  return (
    <RoleLayout user={user}>
      <Routes>
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage user={user} />} />
        <Route path="menu" element={<CurrentMenuPage owner={owner} />} />
        <Route path="orders" element={<OrdersPage owner={owner} />} />
        <Route path="history" element={<CalendarPage owner={owner} />} />
        <Route path="billing" element={<BillingPage owner={owner} />} />
        {owner && <>
          <Route path="menus" element={<MenusPage />} />
          <Route path="preparation" element={<PreparationPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="customers" element={<CustomersPage />} />
        </>}
        <Route path="*" element={<div><h1>Page not found</h1><Link to="/dashboard">Return to dashboard</Link></div>} />
      </Routes>
    </RoleLayout>
  );
}

function Protected() {
  const query = useSession();
  if (query.isError && query.error.status === 401) return <Navigate to="/login" replace />;
  return <Pending query={query}>{user => <Workspace user={user} />}</Pending>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<AuthPage />} />
      <Route path="/register" element={<AuthPage key="register" register />} />
      <Route path="/*" element={<Protected />} />
    </Routes>
  );
}
