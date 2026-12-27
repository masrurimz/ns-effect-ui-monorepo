export const roleLabel = (roleKey: string) => {
  if (roleKey === "chair") {
    return "Chair";
  }

  if (roleKey === "officer") {
    return "Officer";
  }

  if (roleKey === "member") {
    return "Member";
  }

  return roleKey;
};
