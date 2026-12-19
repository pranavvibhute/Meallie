import { z } from 'zod';

export function authenticationSchema(register) {
  return z.object({
    email: z.email('Enter a valid email address.'),
    password: z.string().min(8, 'Use at least 8 characters.').max(72, 'Use at most 72 characters.'),
    ...(register ? {
      name: z.string().min(1, 'Enter your name.'),
      inviteCode: z.string().min(1, 'Enter your invitation code.'),
    } : {}),
  });
}
