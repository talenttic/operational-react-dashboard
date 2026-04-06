import { expect, type Locator, type Page } from "@playwright/test";

export class DatabaseExplorerPage {
  readonly page: Page;
  readonly navOverview: Locator;
  readonly navSettings: Locator;
  readonly navInfo: Locator;
  readonly refreshConnectors: Locator;
  readonly connectorNameInput: Locator;
  readonly engineSelect: Locator;
  readonly sqlitePathInput: Locator;
  readonly hostInput: Locator;
  readonly portInput: Locator;
  readonly databaseInput: Locator;
  readonly usernameInput: Locator;
  readonly passwordInput: Locator;
  readonly sslSelect: Locator;
  readonly createConnectorAction: Locator;
  readonly connectorSelect: Locator;
  readonly schemaSelect: Locator;
  readonly tableSelect: Locator;
  readonly tableSearchInput: Locator;
  readonly rowsFilterInput: Locator;
  readonly rowsRefreshAction: Locator;
  readonly rowCreateAction: Locator;
  readonly rowModal: Locator;
  readonly rowModalSubmit: Locator;
  readonly rowModalCancel: Locator;
  readonly rowDeleteConfirm: Locator;
  readonly rowDeleteCancel: Locator;
  readonly connectorDeleteConfirm: Locator;
  readonly connectorDeleteCancel: Locator;
  readonly toast: Locator;

  constructor(page: Page) {
    this.page = page;
    this.navOverview = page.getByTestId("dbex-nav-overview");
    this.navSettings = page.getByTestId("dbex-nav-settings");
    this.navInfo = page.getByTestId("dbex-nav-info");
    this.refreshConnectors = page.getByTestId("dbex-action-refresh-connectors");
    this.connectorNameInput = page.getByTestId("dbex-input-name");
    this.engineSelect = page.getByTestId("dbex-select-engine");
    this.sqlitePathInput = page.getByTestId("dbex-input-path");
    this.hostInput = page.getByTestId("dbex-input-host");
    this.portInput = page.getByTestId("dbex-input-port");
    this.databaseInput = page.getByTestId("dbex-input-database");
    this.usernameInput = page.getByTestId("dbex-input-username");
    this.passwordInput = page.getByTestId("dbex-input-password");
    this.sslSelect = page.getByTestId("dbex-select-ssl");
    this.createConnectorAction = page.getByTestId("dbex-action-create-connector");
    this.connectorSelect = page.getByTestId("dbex-select-connector");
    this.schemaSelect = page.getByTestId("dbex-select-schema");
    this.tableSelect = page.getByTestId("dbex-select-table");
    this.tableSearchInput = page.getByTestId("dbex-input-table-search");
    this.rowsFilterInput = page.getByTestId("dbex-input-rows-filter");
    this.rowsRefreshAction = page.getByTestId("dbex-action-rows-refresh");
    this.rowCreateAction = page.getByTestId("dbex-action-row-create");
    this.rowModal = page.getByTestId("dbex-row-modal");
    this.rowModalSubmit = page.getByTestId("dbex-row-modal-submit");
    this.rowModalCancel = page.getByTestId("dbex-row-modal-cancel");
    this.rowDeleteConfirm = page.getByTestId("dbex-row-delete-confirm");
    this.rowDeleteCancel = page.getByTestId("dbex-row-delete-cancel");
    this.connectorDeleteConfirm = page.getByTestId("dbex-connector-delete-confirm");
    this.connectorDeleteCancel = page.getByTestId("dbex-connector-delete-cancel");
    this.toast = page.getByTestId("dbex-toast");
  }

  async gotoOverview(): Promise<void> {
    await this.page.goto("/plugins/database-explorer");
    await expect(this.page).toHaveURL(/\/plugins\/database-explorer/);
    await expect(this.navOverview).toBeVisible();
  }

  connectorTestAction(connectorId: string): Locator {
    return this.page.getByTestId(`dbex-connector-test-${connectorId}`);
  }

  connectorExploreAction(connectorId: string): Locator {
    return this.page.getByTestId(`dbex-connector-explore-${connectorId}`);
  }

  connectorDeleteAction(connectorId: string): Locator {
    return this.page.getByTestId(`dbex-connector-delete-${connectorId}`);
  }

  schemaButton(schema: string): Locator {
    return this.page.getByTestId(`dbex-schema-${schema}`);
  }

  tableButton(table: string): Locator {
    return this.page.getByTestId(`dbex-table-${table}`);
  }

  rowEditAction(index: number): Locator {
    return this.page.getByTestId(`dbex-row-edit-${index}`);
  }

  rowDeleteAction(index: number): Locator {
    return this.page.getByTestId(`dbex-row-delete-${index}`);
  }

  rowInput(columnName: string): Locator {
    return this.page.getByTestId(`dbex-row-input-${columnName}`);
  }
}
