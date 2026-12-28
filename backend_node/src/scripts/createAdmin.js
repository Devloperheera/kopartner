const bcrypt = require("bcryptjs");
const { sequelize, Admin } = require("../models");

async function createAdmin() {
  try {
    // Connect to database
    await sequelize.authenticate();
    console.log("✅ Database connected");

    // Check if admin already exists
    const existingAdmin = await Admin.findOne({ 
      where: { username: "admin" } 
    });

    if (existingAdmin) {
      console.log("⚠️ Admin already exists!");
      process.exit(0);
    }

    // Hash password
    const hashedPassword = bcrypt.hashSync("Admin@123", 12);

    // Create admin
    const admin = await Admin.create({
      username: "admin",
      email: "admin@example.com",
      hashed_password: hashedPassword,
      is_active: true,
      is_super_admin: true
    });

    console.log("✅ Admin created successfully!");
    console.log("📋 Admin Details:");
    console.log(`   Username: ${admin.username}`);
    console.log(`   Email: ${admin.email}`);
    console.log(`   Password: Admin@123 (Change this immediately!)`);
    console.log(`   ID: ${admin.id}`);

    process.exit(0);
  } catch (error) {
    console.error("❌ Error creating admin:", error.message);
    process.exit(1);
  }
}

createAdmin();