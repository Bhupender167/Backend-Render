/**
 * Seeds the initial Administrator account into MongoDB Atlas.
 * Usage:
 *   ADMIN_EMAIL=admin@yourdomain.com ADMIN_PASSWORD=StrongPassword123! ADMIN_NAME="Platform Owner" npm run seed:admin
 * Never hardcode admin credentials in APKs or source files.
 */
require('dotenv').config();
const { connectDB, disconnectDB } = require('../src/config/db');
const { Admin } = require('../src/models');
const { hashPassword } = require('../src/services/authService');

async function main() {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME || 'Super Admin';

  if (!email || !password) {
    console.error('Error: Set ADMIN_EMAIL and ADMIN_PASSWORD environment variables before running seedAdmin.');
    process.exit(1);
  }

  await connectDB();
  const existing = await Admin.findOne({ email: email.toLowerCase() });
  if (existing) {
    console.log(`Admin already exists: ${existing.email}`);
  } else {
    const passwordHash = await hashPassword(password);
    const admin = await Admin.create({
      name,
      email: email.toLowerCase(),
      passwordHash,
      role: 'superadmin',
      status: 'active'
    });
    console.log(`Created admin account: ${admin.email} (role: ${admin.role})`);
  }
  await disconnectDB();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
