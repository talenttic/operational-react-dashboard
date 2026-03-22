import path from "node:path";
import { SqliteRbacStore } from "./rbac";
import { SqliteUserStore } from "./users";

const loadEnvFromKnownRoots = () => {
  const rootFromNpm = process.env.INIT_CWD;
  const candidates = [
    rootFromNpm ? path.resolve(rootFromNpm, ".env") : null,
    path.resolve(process.cwd(), ".env"),
  ].filter((candidate): candidate is string => Boolean(candidate));

  for (const candidate of candidates) {
    try {
      process.loadEnvFile(candidate);
      return;
    } catch {
      // Try the next candidate path.
    }
  }
};

const asBoolean = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) {
    return fallback;
  }
  const normalized = value.trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes";
};

loadEnvFromKnownRoots();

const projectRoot = process.env.INIT_CWD ? path.resolve(process.env.INIT_CWD) : process.cwd();
const sqlitePath = path.resolve(projectRoot, process.env.SQLITE_PATH ?? "apps/api/data/app.sqlite");
const seedSampleUsers = asBoolean(process.env.SEED_SAMPLE_USERS, true);

const userStore = new SqliteUserStore(sqlitePath);
const rbacStore = new SqliteRbacStore(sqlitePath);

const seededUsers: Array<{
  email: string;
  assignedRoles: string[];
}> = [];

const adminUser = userStore.upsertDirectUser({
  email: process.env.DIRECT_AUTH_EMAIL ?? "admin@enterprise.local",
  password: process.env.DIRECT_AUTH_PASSWORD ?? "admin123!",
  name: process.env.DIRECT_AUTH_NAME ?? "Enterprise Admin",
  role: process.env.DIRECT_AUTH_ROLE === "user" ? "user" : "admin",
});
rbacStore.setUserRolesByName(adminUser.id, ["admin"]);
seededUsers.push({
  email: adminUser.email,
  assignedRoles: rbacStore.getUserRoleNames(adminUser.id),
});

if (seedSampleUsers) {
  const operator = userStore.upsertDirectUser({
    email: process.env.SEED_OPERATOR_EMAIL ?? "operator@enterprise.local",
    password: process.env.SEED_OPERATOR_PASSWORD ?? "operator123!",
    name: process.env.SEED_OPERATOR_NAME ?? "Enterprise Operator",
    role: "user",
  });
  rbacStore.setUserRolesByName(operator.id, ["user"]);
  seededUsers.push({
    email: operator.email,
    assignedRoles: rbacStore.getUserRoleNames(operator.id),
  });

  const viewer = userStore.upsertDirectUser({
    email: process.env.SEED_VIEWER_EMAIL ?? "viewer@enterprise.local",
    password: process.env.SEED_VIEWER_PASSWORD ?? "viewer123!",
    name: process.env.SEED_VIEWER_NAME ?? "Enterprise Viewer",
    role: "user",
  });
  rbacStore.setUserRolesByName(viewer.id, ["viewer"]);
  seededUsers.push({
    email: viewer.email,
    assignedRoles: rbacStore.getUserRoleNames(viewer.id),
  });
}

const roleNames = rbacStore.getRoles().map((role) => role.name);

// eslint-disable-next-line no-console
console.log(`Seed completed for sqlite DB: ${sqlitePath}`);
// eslint-disable-next-line no-console
console.log(`Baseline roles: ${roleNames.join(", ")}`);
// eslint-disable-next-line no-console
console.log("Users:");
for (const user of seededUsers) {
  // eslint-disable-next-line no-console
  console.log(`- ${user.email} -> [${user.assignedRoles.join(", ")}]`);
}
