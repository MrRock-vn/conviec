const bcrypt = require('bcryptjs');
const User = require('../models/User');

async function seedDefaultUsers() {
  const defaults = [
    {
      name: 'Quản trị viên (Admin)',
      email: 'admin@securecloud.local',
      password: 'Admin@123456',
      role: 'admin',
      storageQuota: 2048 * 1024 * 1024, // 2 GB
    },
    {
      name: 'Nguyễn Văn A',
      email: 'alice@securecloud.local',
      password: 'User@123456',
      role: 'user',
      storageQuota: 500 * 1024 * 1024, // 500 MB
    },
    {
      name: 'Trần Thị B',
      email: 'bob@securecloud.local',
      password: 'User@123456',
      role: 'user',
      storageQuota: 500 * 1024 * 1024, // 500 MB
    },
  ];

  for (const item of defaults) {
    const existing = await User.findOne({ email: item.email });
    if (!existing) {
      const passwordHash = await bcrypt.hash(item.password, 12);
      await User.create({
        name: item.name,
        email: item.email,
        passwordHash,
        role: item.role,
        storageQuota: item.storageQuota,
      });
      console.log(`[Seed] Created account: ${item.email} (${item.role})`);
    }
  }
}

if (require.main === module) {
  const connectDB = require('../config/db');
  connectDB()
    .then(() => seedDefaultUsers())
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}

module.exports = seedDefaultUsers;
