import { z } from "zod";
import { OVERRIDABLE_PERMISSIONS } from "@/types/auth";

export const INVITABLE_ROLES = ["admin", "manager", "staff"] as const;
const OVERRIDABLE_KEYS = OVERRIDABLE_PERMISSIONS.map((p) => p.key) as [string, ...string[]];

export const inviteMemberSchema = z.object({
  tenantId: z.string().uuid("Invalid business workspace."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Enter a valid email address.")
    .max(254, "Email address is too long."),
  role: z.enum(INVITABLE_ROLES, {
    errorMap: () => ({ message: "Choose a valid role (Admin, Manager, or Staff)." }),
  }),
  expiresInDays: z.coerce
    .number()
    .int("Expiry must be a whole number of days.")
    .min(1, "Expiry must be at least 1 day.")
    .max(30, "Expiry cannot exceed 30 days.")
    .default(7),
});

export const revokeInvitationSchema = z.object({
  invitationId: z.string().uuid("Invalid invitation."),
});

export const invitationTokenSchema = z
  .string()
  .trim()
  .min(32, "Invitation link is invalid or incomplete.")
  .max(128, "Invitation link is invalid.")
  .regex(/^[A-Za-z0-9_-]+$/, "Invitation link contains invalid characters.");

export const updateMemberRoleSchema = z.object({
  membershipId: z.string().uuid("Invalid team member."),
  role: z.enum(INVITABLE_ROLES, {
    errorMap: () => ({ message: "Choose a valid role." }),
  }),
});

export const updateMemberStatusSchema = z.object({
  membershipId: z.string().uuid("Invalid team member."),
  status: z.enum(["active", "suspended"]),
});

export const removeMemberSchema = z.object({
  membershipId: z.string().uuid("Invalid team member."),
});

export const setPermissionOverrideSchema = z.object({
  tenantId: z.string().uuid("Invalid business workspace."),
  membershipId: z.string().uuid("Invalid team member."),
  permissionKey: z.enum(OVERRIDABLE_KEYS, {
    errorMap: () => ({ message: "Unsupported permission key." }),
  }),
  mode: z.enum(["default", "grant", "deny"]),
});
