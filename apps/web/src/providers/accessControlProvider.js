import { getSession } from "../auth/session";
const rolePermissions = {
    admin: ["workflows_list", "workflows_create", "logs_list", "settings_list", "admin_list"],
    user: ["workflows_list", "logs_list", "settings_list"],
};
export const accessControlProvider = {
    can: async ({ resource, action }) => {
        const session = getSession();
        const role = session?.user.role;
        if (role === "admin") {
            return { can: true };
        }
        if (!role) {
            return { can: false };
        }
        return {
            can: rolePermissions[role]?.includes(`${resource}_${action}`) ?? false,
        };
    },
};
