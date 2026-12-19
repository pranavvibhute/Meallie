import { Navigate } from 'react-router-dom';
import { useSession } from './auth-hooks';
import { AuthForm } from './auth-form';

export function AuthPage({ register = false }) {
  const user = useSession();
  if (user.data) return <Navigate to="/dashboard" replace />;
  return (
    <main className="auth-shell">
      <aside className="auth-brand">
        <div>
          <div className="brand"><span className="brand-mark">M</span> Meallie</div>
          <h1>Every meal<br />accounted for.</h1>
          <p>Daily meals, clear records and simple billing for your food business.</p>
        </div>
        <small>Made for local food businesses.</small>
      </aside>
      <section className="auth-form"><AuthForm register={register} /></section>
    </main>
  );
}
