export const BILLING_CYCLES = [
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'WEEKLY', label: 'Weekly (Monday–Sunday)' },
];
export const CONFIRMATION_MODES = [
  { value: 'MANUAL', label: 'Manual' },
  { value: 'AUTO', label: 'Automatic' },
];
export const OPERATING_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const SESSION_FIELDS = [['startTime', 'Opens'], ['defaultCutoffTime', 'Cutoff'], ['endTime', 'Closes']];

export const SESSION_DEFAULTS = { name: '', active: true, startTime: '08:00', defaultCutoffTime: '11:00', endTime: '14:00' };
export const VARIANT_DEFAULTS = { name: '', active: true, basePricePaise: 0 };
