
const User = require('./models/User');
const bcrypt = require('bcryptjs');

// Function to initialize admin user
const initAdminUser = async () => {
  try {
    // Check if admin user already exists
    const adminExists = await User.findOne({ email: 'admin@example.com' });
    
    if (!adminExists) {
      console.log('Creating default admin user...');
      
      // Create default admin user
      const adminUser = new User({
        name: 'Admin User',
        email: 'admin@example.com',
        password: 'password', // This will be hashed by the pre-save hook
        role: 'admin',
      });
      
      await adminUser.save();
      console.log('Default admin user created successfully');
    } else {
      console.log('Admin user already exists');
    }
    
    // Create default student user if not exists
    const studentExists = await User.findOne({ email: 'student@example.com' });
    
    if (!studentExists) {
      console.log('Creating default student user...');
      
      const studentUser = new User({
        name: 'Student User',
        email: 'student@example.com',
        password: 'password', // This will be hashed by the pre-save hook
        role: 'student',
      });
      
      await studentUser.save();
      console.log('Default student user created successfully');
    } else {
      console.log('Student user already exists');
    }
    
  } catch (error) {
    console.error('Error initializing admin user:', error);
  }
};

module.exports = initAdminUser;
