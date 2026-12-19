import { PageTitle } from '@/components/shared/panels';
import { Pending } from '@/components/shared/feedback';
import { BusinessForm } from './business-form';
import { ConfigList } from './config-list';
import { useBusinessSettings } from './settings-hooks';

export function SettingsPage() {
  const query = useBusinessSettings();
  return <>
    <PageTitle title="Business settings" description="Manage your meal service and billing preferences." />
    <Pending query={query}>{business => <BusinessForm key={business._id} business={business} />}</Pending>
    <div className="grid gap-5 lg:grid-cols-2">
      <ConfigList type="meal-sessions" title="Meal sessions" />
      <ConfigList type="meal-variants" title="Plate variants" />
    </div>
  </>;
}
