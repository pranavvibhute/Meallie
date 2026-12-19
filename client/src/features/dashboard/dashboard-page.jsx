import { PageTitle } from '@/components/shared/panels';
import { Pending } from '@/components/shared/feedback';
import { Balance } from '@/components/shared/metrics';
import { useDashboard, useDashboardActivity } from './dashboard-hooks';
import { CustomerActivity, DashboardPreparation, DashboardToday, RecentFinance } from './dashboard-sections';

export function DashboardPage({ user }) {
  const owner = user.role === 'OWNER';
  const query = useDashboard();
  const activity = useDashboardActivity(owner);
  return <>
    <PageTitle title={owner ? 'Operations dashboard' : 'Hello, ' + user.name}
      description={owner ? 'Track your orders, preparation and customer accounts.' : 'Your meals and account at a glance.'} />
    {owner ? <Pending query={query}>{data => <>
      <Balance data={data} />
      <DashboardToday data={data} owner />
      <DashboardPreparation data={data} />
      <RecentFinance data={data} />
    </>}</Pending> : <>
      {query.isSuccess && <Balance data={query.data} />}
      <Pending query={activity}>{data => <CustomerActivity data={data} />}</Pending>
      <Pending query={query}>{data => <RecentFinance data={data} />}</Pending>
    </>}
  </>;
}
