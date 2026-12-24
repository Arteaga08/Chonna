/** Roles that can hold an account. Only admins exist; accounts are created by script. */
const UserRole = {
  ADMIN: "admin",
} as const;

type UserRole = (typeof UserRole)[keyof typeof UserRole];

export { UserRole };
