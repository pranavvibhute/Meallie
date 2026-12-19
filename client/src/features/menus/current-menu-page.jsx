import { useState } from 'react';
import { Select } from '@/components/ui/select';
import { Card, PageTitle } from '@/components/shared/panels';
import { Empty, Pending } from '@/components/shared/feedback';
import { CustomerSelect } from '@/features/customers/customer-select';
import { useCustomers } from '@/features/customers/customer-hooks';
import { useConfiguration } from '@/features/settings/settings-hooks';
import { OrderForm } from '@/features/orders/order-form';
import { useMenus } from './menu-hooks';

export function CurrentMenuPage({ owner = false }) {
  const query = useMenus(owner);
  const sessions = useConfiguration('meal-sessions', { enabled: owner });
  const customers = useCustomers({ enabled: owner });
  const [customerId, setCustomer] = useState('');
  const [menuId, setMenu] = useState('');
  const sessionName = menu => menu.mealSessionName
    || sessions.data?.find(session => session._id === menu.mealSessionId)?.name || 'Meal session';
  return <><PageTitle title={owner ? 'Record a customer meal' : 'Today’s menu'} description={owner ? 'Record verbal and retrospective orders for customer acknowledgement.' : 'Choose dishes and quantities from the currently open meal session.'} />
    {owner && <Card><Pending query={customers}>{rows => <CustomerSelect customers={rows.filter(c => c.active)} value={customerId} onChange={setCustomer} />}</Pending></Card>}
    <Pending query={query}>{rows => {
      const available = owner ? rows.filter(menu => menu.state === 'PUBLISHED') : rows;
      if (!available.length) return <Card><Empty>{owner ? 'No published menus available.' : 'No open menus available.'}</Empty></Card>;
      return <>
        {owner && <Card>
          <Select
            label="Published menu"
            value={menuId}
            onValueChange={setMenu}
            emptyLabel="Choose a menu"
            options={available.map(menu => ({ value: menu._id, label: menu.serviceDate + ' · ' + sessionName(menu) }))}
          />
        </Card>}
        {available.filter(menu => !owner || menu._id === menuId).map(menu =>
          <Card key={menu._id} title={sessionName(menu) + ' · ' + menu.serviceDate}>
            {owner && !customerId ? <Empty>Select a customer first.</Empty> :
              <OrderForm key={customerId + menu._id} menu={menu} customerId={owner ? customerId : undefined} />}
          </Card>)}
      </>;
    }}</Pending>
  </>;
}
