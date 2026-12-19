import { test, expect } from '@playwright/test';
import { URL } from 'node:url';

const business = {
  businessName: 'Test kitchen', timezone: 'Asia/Kolkata', billingCycle: 'MONTHLY',
  confirmationMode: 'MANUAL', operatingDays: [0, 1, 2, 3, 4, 5, 6],
};

for (const role of ['OWNER', 'CUSTOMER']) {
  test(`${role.toLowerCase()} dropdown has rounded styling and supports keyboard selection`, async ({ page }) => {
    if (role === 'CUSTOMER') await page.setViewportSize({ width: 390, height: 844 });
    await page.route('**/api/v1/**', async route => {
      const path = new URL(route.request().url()).pathname;
      const responses = {
        '/api/v1/auth/me': { id: role, name: 'Test user', role },
        '/api/v1/business/settings': business,
        '/api/v1/meal-sessions': [],
        '/api/v1/meal-variants': [],
        '/api/v1/orders': [],
      };
      await route.fulfill({ json: { data: responses[path] }, status: Object.hasOwn(responses, path) ? 200 : 404 });
    });
    await page.goto(role === 'OWNER' ? '/settings' : '/orders');
    const select = page.getByRole('combobox', { name: role === 'OWNER' ? 'Billing cycle' : 'Status' });
    await expect(select).toHaveClass(/select-trigger/);
    await expect(select).toHaveCSS('border-radius', '10px');
    await select.focus();
    await expect(select).toBeFocused();
    await select.press('Enter');
    await expect(page.getByRole('listbox')).toHaveCSS('border-radius', '12px');
    const selected = page.getByRole('option', { name: role === 'OWNER' ? 'Monthly' : 'All statuses', exact: true });
    await expect(selected).toBeFocused();
    await page.keyboard.press('End');
    const finalOption = page.getByRole('option', { name: role === 'OWNER' ? 'Weekly (Monday–Sunday)' : 'Rejected', exact: true });
    await expect(finalOption).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(select).toContainText(role === 'OWNER' ? 'Weekly' : 'Rejected');
  });
}
