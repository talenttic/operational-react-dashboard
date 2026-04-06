import { expect, test, type Page } from "@playwright/test";
import { LoginPage } from "../../pages/LoginPage";
import { DatabaseExplorerPage } from "../../pages/DatabaseExplorerPage";

const e2eEmail = process.env.E2E_EMAIL || "admin@enterprise.local";
const e2ePassword = process.env.E2E_PASSWORD || "admin123!";

type Connector = {
  id: string;
  name: string;
  engine: "sqlite" | "mysql" | "postgres";
  host: string | null;
  port: number | null;
  databaseName: string | null;
  username: string | null;
  path: string | null;
  sslMode: string | null;
  status: "untested" | "healthy" | "failing";
  lastTestedAt: string | null;
  lastTestMessage: string | null;
};

type Row = { id: number; name: string; email: string };

const buildConnector = (id: string, name: string): Connector => ({
  id,
  name,
  engine: "sqlite",
  host: null,
  port: null,
  databaseName: null,
  username: null,
  path: "/tmp/mock.sqlite",
  sslMode: null,
  status: "healthy",
  lastTestedAt: "2026-04-05T00:00:00.000Z",
  lastTestMessage: "ok",
});

const mockDatabaseExplorerRoutes = async (page: Page) => {
  let connectors: Connector[] = [buildConnector("dbex-1", "Mock SQLite")];
  let rows: Row[] = [
    { id: 1, name: "Alice", email: "alice@example.com" },
    { id: 2, name: "Bob", email: "bob@example.com" },
  ];

  await page.route("**/plugin/database-explorer/connectors", async (route) => {
    const request = route.request();
    if (request.method() === "POST") {
      const payload = request.postDataJSON() as { name?: string };
      const newConnector = buildConnector(`dbex-${Date.now()}`, payload.name || "New Connector");
      connectors = [newConnector, ...connectors];
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, data: newConnector }),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ data: connectors }),
    });
  });

  await page.route("**/plugin/database-explorer/connectors/*/test-history**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: [] }) });
  });

  await page.route("**/plugin/database-explorer/connectors/*/audit-events**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: [] }) });
  });

  await page.route("**/plugin/database-explorer/connectors/*/test", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        data: { connectorId: "dbex-1", success: true, latencyMs: 12, message: "ok" },
      }),
    });
  });

  await page.route("**/plugin/database-explorer/connectors/*/schemas", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: ["main"] }) });
  });

  await page.route("**/plugin/database-explorer/connectors/*/tables?**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ data: { schema: "main", tables: ["contacts"] } }),
    });
  });

  await page.route("**/plugin/database-explorer/connectors/*/tables/*/columns?**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        data: {
          columns: [
            { name: "id", type: "integer", nullable: false, defaultValue: null, isPrimaryKey: true },
            { name: "name", type: "text", nullable: false, defaultValue: null, isPrimaryKey: false },
            { name: "email", type: "text", nullable: false, defaultValue: null, isPrimaryKey: false },
          ],
        },
      }),
    });
  });

  await page.route("**/plugin/database-explorer/connectors/*/tables/*/rows?**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        data: {
          schema: "main",
          table: "contacts",
          rows,
          total: rows.length,
          limit: 20,
          offset: 0,
        },
      }),
    });
  });

  await page.route("**/plugin/database-explorer/connectors/*/tables/*/rows", async (route) => {
    const payload = route.request().postDataJSON() as { values?: Partial<Row> };
    const nextId = rows.length > 0 ? Math.max(...rows.map((row) => row.id)) + 1 : 1;
    rows = [...rows, { id: nextId, name: payload.values?.name ?? "New", email: payload.values?.email ?? "new@example.com" }];
    await route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });

  await page.route("**/plugin/database-explorer/connectors/*/tables/*/rows/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const parts = url.pathname.split("/");
    const pk = Number(parts[parts.length - 1] || 0);

    if (request.method() === "PUT") {
      const payload = request.postDataJSON() as { values?: Partial<Row> };
      rows = rows.map((row) =>
        row.id === pk ? { ...row, name: payload.values?.name ?? row.name, email: payload.values?.email ?? row.email } : row,
      );
      const updated = rows.find((row) => row.id === pk);
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, data: updated }) });
      return;
    }

    if (request.method() === "DELETE") {
      rows = rows.filter((row) => row.id !== pk);
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
      return;
    }

    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });

  await page.route("**/plugin/database-explorer/connectors/*", async (route) => {
    if (route.request().method() !== "DELETE") {
      await route.continue();
      return;
    }
    connectors = connectors.slice(1);
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });
};

test.describe("Plugins - Database Explorer", () => {
  test("supports navigation and connector actions", async ({ page }) => {
    await mockDatabaseExplorerRoutes(page);
    const loginPage = new LoginPage(page);
    const explorerPage = new DatabaseExplorerPage(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await explorerPage.gotoOverview();
    await explorerPage.navSettings.click();
    await expect(page).toHaveURL(/\/plugins\/database-explorer\/settings$/);
    await explorerPage.navInfo.click();
    await expect(page).toHaveURL(/\/plugins\/database-explorer\/info$/);
    await explorerPage.navOverview.click();

    await explorerPage.connectorNameInput.fill("E2E Connector");
    await explorerPage.createConnectorAction.click();
    await expect(explorerPage.toast).toContainText(/connector created/i);

    await explorerPage.connectorTestAction("dbex-1").click();
    await expect(explorerPage.toast).toContainText(/connection test succeeded/i);

    await explorerPage.connectorDeleteAction("dbex-1").click();
    await expect(page.getByTestId("dbex-connector-delete-modal")).toBeVisible();
    await explorerPage.connectorDeleteConfirm.click();
    await expect(explorerPage.toast).toContainText(/connector deleted/i);
  });

  test("supports table browsing and row CRUD", async ({ page }) => {
    await mockDatabaseExplorerRoutes(page);
    const loginPage = new LoginPage(page);
    const explorerPage = new DatabaseExplorerPage(page);

    await loginPage.goto();
    await loginPage.login(e2eEmail, e2ePassword);
    await loginPage.waitForLoginComplete();

    await explorerPage.gotoOverview();
    await explorerPage.schemaButton("main").click();
    await explorerPage.tableButton("contacts").click();
    await expect(page.getByTestId("dbex-table-rows")).toBeVisible();

    await explorerPage.rowCreateAction.click();
    await expect(explorerPage.rowModal).toBeVisible();
    await explorerPage.rowInput("name").fill("Charlie");
    await explorerPage.rowInput("email").fill("charlie@example.com");
    await explorerPage.rowModalSubmit.click();
    await expect(explorerPage.toast).toContainText(/row created/i);

    await explorerPage.rowEditAction(0).click();
    await expect(explorerPage.rowModal).toBeVisible();
    await explorerPage.rowInput("name").fill("Alice Updated");
    await explorerPage.rowModalSubmit.click();
    await expect(explorerPage.toast).toContainText(/row updated/i);

    await explorerPage.rowDeleteAction(0).click();
    await expect(page.getByTestId("dbex-row-delete-modal")).toBeVisible();
    await explorerPage.rowDeleteConfirm.click();
    await expect(explorerPage.toast).toContainText(/row deleted/i);
  });
});
