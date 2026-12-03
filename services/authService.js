const User = require('../models/userModel');

// Business logic for registering a new user
const registerUser = async ({ name, email, password, role }) => {
  const normalizedEmail = email.trim().toLowerCase();

  // Check if user already exists
  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    throw new Error('User already exists with this email.');
  }

  // Create new user (password is hashed automatically via pre-save hook)
  const newUser = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    password,
    role: role || 'member'
  });

  return newUser;
};

// Business logic for user login
const loginUser = async ({ email, password }) => {
  const normalizedEmail = email.trim().toLowerCase();

  // Find user by email
  const user = await User.findOne({ email: normalizedEmail });
  if (!user) {
    throw new Error('Invalid email or password.');
  }

  // Check password match
  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new Error('Invalid email or password.');
  }

  return user;
};

module.exports = {
  registerUser,
  loginUser
};
