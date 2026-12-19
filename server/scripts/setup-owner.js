import bcrypt from 'bcrypt';
import { connectDatabase } from '../src/config/database.js';
import { loadLocalEnv, readEnv } from '../src/config/env.js';
import { Business, User } from '../src/modules/models.js';
import { email, password } from '../src/modules/identity.js';

loadLocalEnv();
const config = readEnv();
const ownerEmail = email.parse(process.env.OWNER_EMAIL);
const ownerPassword = password.parse(process.env.OWNER_PASSWORD);
const connection = await connectDatabase(config.MONGODB_URI);
try {
  await connection.transaction(async session => {
    if (await User.exists({ role: 'OWNER' }).session(session)) throw new Error('Owner already exists.');
    const [owner] = await User.create([{ name: 'Owner', email: ownerEmail, passwordHash: await bcrypt.hash(ownerPassword, 12), role: 'OWNER' }], { session });
    await Business.create([{ ownerId: owner.id, timezone: config.BUSINESS_TIMEZONE }], { session });
  });
  console.info('Owner and business created.');
} finally { await connection.close(); }
