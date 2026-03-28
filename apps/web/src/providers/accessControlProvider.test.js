import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { accessControlProvider, resetAccessControlCacheForTests } from "./accessControlProvider";
import { clearSession, setSession } from "../auth/session";
class MemoryStorage {
    data = new Map();
    getItem(key) {
        return this.data.has(key) ? this.data.get(key) : null;
    }
    setItem(key, value) {
        this.data.set(key, value);
    }
    removeItem(key) {
        this.data.delete(key);
    }
    clear() {
        this.data.clear();
    }
}
const originalFetch = globalThis.fetch;
beforeEach(() => {
    Object.defineProperty(globalThis, "localStorage", {
        value: new MemoryStorage(),
        configurable: true,
        writable: true,
    });
    resetAccessControlCacheForTests();
    clearSession();
});
afterEach(() => {
    globalThis.fetch = originalFetch;
    clearSession();
    resetAccessControlCacheForTests();
});
test("denies access when no session exists", async () => {
    const result = await accessControlProvider.can?.({
        resource: "rbac.roles",
        action: "list",
    });
    assert.equal(result?.can, false);
});
test("allows access when permission key is present", async () => {
    setSession({
        token: "token-1",
        user: {
            id: "user_1",
            email: "user@test.local",
            name: "User",
            role: "user",
        },
    });
    globalThis.fetch = async () => new Response(JSON.stringify({ permissions: ["rbac.roles:list"] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
    });
    const result = await accessControlProvider.can?.({
        resource: "rbac.roles",
        action: "list",
    });
    assert.equal(result?.can, true);
});
test("denies access with explicit missing permission reason", async () => {
    setSession({
        token: "token-2",
        user: {
            id: "user_2",
            email: "user2@test.local",
            name: "User 2",
            role: "user",
        },
    });
    globalThis.fetch = async () => new Response(JSON.stringify({ permissions: ["dashboard:list"] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
    });
    const result = await accessControlProvider.can?.({
        resource: "rbac.roles",
        action: "list",
    });
    assert.equal(result?.can, false);
    assert.match(String(result?.reason), /Missing permission: rbac\.roles:list/);
});
test("denies file action when file grant is missing", async () => {
    setSession({
        token: "token-3",
        user: {
            id: "user_3",
            email: "user3@test.local",
            name: "User 3",
            role: "user",
        },
    });
    globalThis.fetch = async (input) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
        if (url.includes("/auth/permissions")) {
            return new Response(JSON.stringify({ permissions: ["files:read"] }), {
                status: 200,
                headers: { "Content-Type": "application/json" },
            });
        }
        if (url.includes("/rbac/files/access")) {
            return new Response(JSON.stringify({ data: [] }), {
                status: 200,
                headers: { "Content-Type": "application/json" },
            });
        }
        return new Response(null, { status: 404 });
    };
    const result = await accessControlProvider.can?.({
        resource: "files",
        action: "read",
        params: { filePath: "/secure/a.txt" },
    });
    assert.equal(result?.can, false);
    assert.match(String(result?.reason), /No matching file grant/);
});
test("allows file action when user grant exists", async () => {
    setSession({
        token: "token-4",
        user: {
            id: "user_4",
            email: "user4@test.local",
            name: "User 4",
            role: "user",
        },
    });
    globalThis.fetch = async (input) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
        if (url.includes("/auth/permissions")) {
            return new Response(JSON.stringify({ permissions: ["files:read"] }), {
                status: 200,
                headers: { "Content-Type": "application/json" },
            });
        }
        if (url.includes("/rbac/files/access")) {
            return new Response(JSON.stringify({
                data: [
                    {
                        subjectType: "user",
                        subjectId: "user_4",
                        permission: "read",
                    },
                ],
            }), {
                status: 200,
                headers: { "Content-Type": "application/json" },
            });
        }
        return new Response(null, { status: 404 });
    };
    const result = await accessControlProvider.can?.({
        resource: "files",
        action: "read",
        params: { filePath: "/secure/a.txt" },
    });
    assert.equal(result?.can, true);
});
test("allows file action when matching role grant exists in auth permissions payload", async () => {
    setSession({
        token: "token-8",
        user: {
            id: "user_8",
            email: "user8@test.local",
            name: "User 8",
            role: "user",
        },
    });
    globalThis.fetch = async (input) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
        if (url.includes("/auth/permissions")) {
            return new Response(JSON.stringify({ permissions: ["files:read"], roles: ["viewer"] }), {
                status: 200,
                headers: { "Content-Type": "application/json" },
            });
        }
        if (url.includes("/rbac/files/access")) {
            return new Response(JSON.stringify({
                data: [
                    {
                        subjectType: "role",
                        subjectId: "viewer",
                        permission: "read",
                    },
                ],
            }), {
                status: 200,
                headers: { "Content-Type": "application/json" },
            });
        }
        return new Response(null, { status: 404 });
    };
    const result = await accessControlProvider.can?.({
        resource: "files",
        action: "read",
        params: { filePath: "/secure/by-role.txt" },
    });
    assert.equal(result?.can, true);
});
test("allows logs route access when logs:list permission is present", async () => {
    setSession({
        token: "token-5",
        user: {
            id: "user_5",
            email: "user5@test.local",
            name: "User 5",
            role: "user",
        },
    });
    globalThis.fetch = async () => new Response(JSON.stringify({ permissions: ["logs:list"] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
    });
    const result = await accessControlProvider.can?.({
        resource: "logs",
        action: "list",
    });
    assert.equal(result?.can, true);
});
test("denies settings route access when settings:list permission is missing", async () => {
    setSession({
        token: "token-6",
        user: {
            id: "user_6",
            email: "user6@test.local",
            name: "User 6",
            role: "user",
        },
    });
    globalThis.fetch = async () => new Response(JSON.stringify({ permissions: ["logs:list"] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
    });
    const result = await accessControlProvider.can?.({
        resource: "settings",
        action: "list",
    });
    assert.equal(result?.can, false);
    assert.match(String(result?.reason), /Missing permission: settings:list/);
});
test("denies admin route access when admin:list permission is missing", async () => {
    setSession({
        token: "token-7",
        user: {
            id: "user_7",
            email: "user7@test.local",
            name: "User 7",
            role: "user",
        },
    });
    globalThis.fetch = async () => new Response(JSON.stringify({ permissions: ["settings:list"] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
    });
    const result = await accessControlProvider.can?.({
        resource: "admin",
        action: "list",
    });
    assert.equal(result?.can, false);
    assert.match(String(result?.reason), /Missing permission: admin:list/);
});
