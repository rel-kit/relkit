findOne: async (args) => {
  const user = await repo.findOne(args);
  return user?.active === false ? null : user;
},
