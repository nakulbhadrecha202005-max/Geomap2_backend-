const Group = require('../models/groupModel');
const User = require('../models/userModel');

// Create family group for Admin
const createFamilyGroup = async (adminId, groupName) => {
  // Check if admin already has a group
  const existingGroup = await Group.findOne({ adminId });
  if (existingGroup) {
    throw new Error('You have already created a family group.');
  }

  // Create new group
  const group = await Group.create({
    groupName,
    adminId,
    members: []
  });

  // Assign group ID to admin user
  await User.findByIdAndUpdate(adminId, {
    groupId: group._id,
    $addToSet: { groupIds: group._id }
  });
  return group;
};

// Add family member to admin group
const addMemberToGroup = async (adminId, { name, email, password }) => {
  const group = await Group.findOne({ adminId });
  if (!group) {
    throw new Error('Please create a family group first.');
  }

  const normalizedEmail = email.trim().toLowerCase();

  // Check if user with email already exists
  let member = await User.findOne({ email: normalizedEmail });

  if (member) {
    if (group.adminId.equals(member._id)) {
      throw new Error('You cannot add yourself as a member of your own family group.');
    }

    const alreadyInThisGroup = group.members.some(id => id.equals(member._id));
    if (alreadyInThisGroup) {
      throw new Error('This user is already a member of your family group.');
    }

    // Allow users to belong to multiple family groups
    if (!Array.isArray(member.groupIds)) {
      member.groupIds = [];
    }
    if (member.groupId && !member.groupIds.some(id => id.equals(member.groupId))) {
      member.groupIds.push(member.groupId);
    }
    if (!member.groupIds.some(id => id.equals(group._id))) {
      member.groupIds.push(group._id);
    }
    if (!member.groupId) {
      member.groupId = group._id;
    }
    await member.save();
  } else {
    // Create new member user account
    member = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: password || '123456', // default password if not provided
      role: 'member',
      groupId: group._id,
      groupIds: [group._id]
    });
  }

  // Add to group members array if not already present
  if (!group.members.some(id => id.equals(member._id))) {
    group.members.push(member._id);
    await group.save();
  }

  return member;
};

module.exports = {
  createFamilyGroup,
  addMemberToGroup
};
