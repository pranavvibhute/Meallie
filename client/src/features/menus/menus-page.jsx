import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ActionError, Empty, Pending } from '@/components/shared/feedback';
import { Card, PageTitle } from '@/components/shared/panels';
import { useBusinessSettings, useConfiguration } from '@/features/settings/settings-hooks';
import { useMenuAction, useMenus } from './menu-hooks';
import { MenuEditor } from './menu-editor';
import { MenuCard } from './menu-card';

export function MenusPage() {
  const menus = useMenus();
  const settings = useBusinessSettings();
  const sessions = useConfiguration('meal-sessions');
  const variants = useConfiguration('meal-variants');
  const [edit, setEdit] = useState(null);
  const write = useMenuAction();

  return <>
    <PageTitle title="Daily menus" description="Customers can order from published menus on the service date while the ordering window is open." />
    <div className="actions mb-4"><Button onClick={() => setEdit({})}>New menu</Button></div>
    {edit && <Pending query={settings}>{business => (
      <Pending query={sessions}>{sessionRows => (
        <Pending query={variants}>{variantRows => (
          <MenuEditor key={edit.menu?._id || edit.copy?._id || 'new'} {...edit}
            business={business} sessions={sessionRows} variants={variantRows} onDone={() => setEdit(null)} />
        )}</Pending>
      )}</Pending>
    )}</Pending>}
    <ActionError mutation={write} />
    <Pending query={menus}>{rows => !rows.length ? <Card><Empty>No menus yet. Create your first daily menu.</Empty></Card> : (
      <div className="grid gap-4 xl:grid-cols-2">
        {rows.map(menu => <MenuCard key={menu._id} menu={menu} business={settings.data} write={write} onEdit={setEdit}
          sessionName={sessions.data?.find(session => session._id === menu.mealSessionId)?.name || 'Meal session'} />)}
      </div>
    )}</Pending>
  </>;
}
