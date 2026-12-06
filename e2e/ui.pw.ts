import { expect, test, type Page } from "@playwright/test";

const directions = ["NORTH", "SOUTH", "EAST", "WEST"] as const;

async function createJunction(page: Page) {
  const id = `e2e-${crypto.randomUUID().slice(0, 8)}`;
  const name = `Playwright ${id}`;

  await page.getByLabel("New junction ID").fill(id);
  await page.getByLabel("New junction name").fill(name);
  await page.getByRole("button", { name: "Add junction" }).click();

  await expect(page.locator("#activeJunctionTitle")).toHaveText(
    `${name} (${id})`
  );
  await expect(page.getByLabel("Select junction")).toHaveValue(id);
  await expect(page.locator("#sseStatus")).toHaveText("Live state");

  return id;
}

test.describe("BayInterlock operator console", () => {
  test("loads the default junction and its initial state", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    await page.goto("/");

    await expect(
      page.getByRole("heading", { name: "BayInterlock" })
    ).toBeVisible();
    await expect(page.locator("#sseStatus")).toHaveText("Live state");
    await expect(page.locator("#activeJunctionTitle")).toContainText(
      "Junction A"
    );
    await expect(page.locator("#modeBadge")).toHaveText("AUTOMATIC");
    await expect(page.locator("#auditTableBody")).toContainText(
      "JUNCTION_SEEDED"
    );

    for (const direction of directions) {
      await expect(page.locator(`#card-${direction} h3`)).toHaveText(
        direction
      );
      await expect(
        page.locator(`#card-${direction} .queue-count`)
      ).toHaveText("0");
    }

    expect(pageErrors).toEqual([]);
  });

  test("creates a junction, updates queues, and filters audit history", async ({
    page,
  }) => {
    await page.goto("/");
    await createJunction(page);

    await page.getByLabel("Telemetry direction").selectOption("EAST");
    await page.getByLabel("Vehicle type").selectOption("FORKLIFT");
    await page.getByRole("button", { name: "Vehicle arrived" }).click();

    await expect(page.locator("#card-EAST .queue-count")).toHaveText("1");
    await expect(page.locator("#card-EAST .queue-priority")).toHaveText(
      "FORKLIFT"
    );

    await page.getByLabel("Filter by event type").fill("VEHICLE_ARRIVED");
    await expect(
      page.locator("#auditTableBody tr").filter({
        hasText: "VEHICLE_ARRIVED",
      })
    ).toHaveCount(1);

    await page.getByRole("button", { name: "Vehicle cleared" }).click();
    await expect(page.locator("#card-EAST .queue-count")).toHaveText("0");

    await page.getByLabel("Filter by event type").fill("VEHICLE_CLEARED");
    await expect(
      page.locator("#auditTableBody tr").filter({
        hasText: "VEHICLE_CLEARED",
      })
    ).toHaveCount(1);
    await page.getByLabel("Filter by direction").selectOption("EAST");
    await expect(page.locator("#auditTableBody")).toContainText("EAST");
  });

  test("validates junction form inputs before creating a junction", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.locator("#sseStatus")).toHaveText("Live state");

    const idField = page.getByLabel("New junction ID");
    const nameField = page.getByLabel("New junction name");
    const addButton = page.getByRole("button", { name: "Add junction" });

    await addButton.click();
    expect(
      await idField.evaluate((input: HTMLInputElement) => input.validity.valueMissing)
    ).toBe(true);
    await expect(idField).toHaveAttribute("required", "");
    await expect(nameField).toHaveAttribute("required", "");

    await idField.fill("bad id");
    await nameField.fill("Invalid ID");
    await addButton.click();
    expect(
      await idField.evaluate((input: HTMLInputElement) => input.validity.patternMismatch)
    ).toBe(true);
    await expect(idField).toHaveAttribute("pattern", "[a-zA-Z0-9_\\-]+");
    await expect(page.getByRole("alert")).toBeHidden();

    await idField.fill("valid-id");
    await nameField.fill("X");
    await addButton.click();
    expect(
      await nameField.evaluate((input: HTMLInputElement) => input.validity.tooShort)
    ).toBe(true);
    await expect(nameField).toHaveAttribute("minlength", "2");

    await idField.fill("a".repeat(65));
    await expect(idField).toHaveValue("a".repeat(64));
    await nameField.fill("b".repeat(101));
    await expect(nameField).toHaveValue("b".repeat(100));

    await createJunction(page);
  });

  test("exercises every telemetry option and audit filter value", async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.goto("/");
    const junctionId = await createJunction(page);

    await page.getByLabel("Select junction").selectOption("junction-a");
    await expect(page.locator("#activeJunctionTitle")).toContainText("Junction A");
    await expect(page.locator("#sseStatus")).toHaveText("Live state");
    await page.getByLabel("Select junction").selectOption(junctionId);
    await expect(page.locator("#activeJunctionTitle")).toContainText(junctionId);

    for (const direction of directions) {
      await page.getByLabel("Telemetry direction").selectOption(direction);

      for (const vehicleType of [
        "TRUCK",
        "FORKLIFT",
        "EMPLOYEE_VEHICLE",
        "EMERGENCY",
      ]) {
        await page.getByLabel("Vehicle type").selectOption(vehicleType);

        const arrivalResponsePromise = page.waitForResponse(
          (response) =>
            response.url().endsWith("/api/telemetry/events") &&
            response.request().method() === "POST"
        );
        await page.getByRole("button", { name: "Vehicle arrived" }).click();
        const arrivalResponse = await arrivalResponsePromise;
        expect(arrivalResponse.status()).toBe(200);
        expect(await arrivalResponse.json()).toMatchObject({
          ok: true,
          status: "APPLIED",
        });

        const queueCount = page.locator(`#card-${direction} .queue-count`);
        await expect(queueCount).not.toHaveText("0");
      }

      for (let count = 4; count > 0; count -= 1) {
        await page.getByLabel("Vehicle type").selectOption("TRUCK");
        const clearResponsePromise = page.waitForResponse(
          (response) =>
            response.url().endsWith("/api/telemetry/events") &&
            response.request().method() === "POST"
        );
        await page.getByRole("button", { name: "Vehicle cleared" }).click();
        const clearResponse = await clearResponsePromise;
        expect(clearResponse.status()).toBe(200);
        await expect(page.locator(`#card-${direction} .queue-count`)).toHaveText(
          String(count - 1)
        );
      }
    }

    for (const mode of ["", "AUTOMATIC", "MANUAL", "EMERGENCY", "DEGRADED"]) {
      await page.getByLabel("Filter by mode").selectOption(mode);
      await expect(page.getByLabel("Filter by mode")).toHaveValue(mode);
    }

    for (const direction of ["", ...directions, "ALL"]) {
      await page.getByLabel("Filter by direction").selectOption(direction);
      await expect(page.getByLabel("Filter by direction")).toHaveValue(direction);
    }

    await page.getByLabel("Filter by mode").selectOption("");
    await page.getByLabel("Filter by direction").selectOption("");
    for (const eventType of ["VEHICLE_ARRIVED", "VEHICLE_CLEARED"]) {
      await page.getByLabel("Filter by event type").fill(eventType);
      await expect(page.locator("#auditTableBody")).toContainText(eventType);
    }

    await page.getByLabel("Filter by event type").fill("");
    await page.getByLabel("Filter by direction").selectOption("");
    await page.getByLabel("Filter by mode").selectOption("");
    await expect(page.locator("#auditTableBody")).not.toContainText(
      "No audit entries match"
    );
    await expect(page.locator("#junctionSelect")).toHaveValue(junctionId);
  });

  test("applies manual control and recovers from controller fail-safe", async ({
    page,
  }) => {
    await page.goto("/");
    await createJunction(page);
    await page.getByLabel("Telemetry direction").selectOption("NORTH");

    await page.getByRole("button", { name: "Request manual green" }).click();
    await expect(page.locator("#modeBadge")).toHaveText("MANUAL");

    await clickControllerFeedback(page, "ACK", "ACK_APPLIED");
    await expect(page.locator("#controllerBadge")).toContainText("ONLINE · ACK");

    await page.getByRole("button", { name: "Return to automatic" }).click();
    await expect(page.locator("#modeBadge")).toHaveText("AUTOMATIC");

    await clickControllerFeedback(page, "DELAYED_ACK", "DELAYED_ACK_ACCEPTED");
    await expect(page.locator("#controllerBadge")).toContainText(
      "ONLINE · ACK",
      { timeout: 5_000 }
    );

    await page.getByRole("button", { name: "NACK", exact: true }).click();
    await expect(page.locator("#modeBadge")).toHaveText("DEGRADED");
    await expect(page.locator("#centerActiveDir")).toHaveText("ALL RED");

    await clickControllerFeedback(page, "ACK", "ACK_APPLIED");
    await expect(page.locator("#modeBadge")).toHaveText("AUTOMATIC");
    await expect(page.locator("#controllerBadge")).toContainText("ONLINE · ACK");

    await page.getByRole("button", { name: "Offline", exact: true }).click();
    await expect(page.locator("#modeBadge")).toHaveText("DEGRADED");
    await expect(page.locator("#controllerBadge")).toContainText("OFFLINE");

    await page.getByRole("button", { name: "Request manual green" }).click();
    await expect(page.getByRole("alert")).toContainText(
      "Operator command failed"
    );
    await page.getByRole("button", { name: "Dismiss" }).click();
    await expect(page.getByRole("alert")).toBeHidden();

    await clickControllerFeedback(page, "ACK", "ACK_APPLIED");
    await expect(page.locator("#modeBadge")).toHaveText("AUTOMATIC");
    await expect(page.locator("#controllerBadge")).toContainText("ONLINE · ACK");
  });

  test("runs the concurrent stress-test control", async ({ page }) => {
    await page.goto("/");
    await createJunction(page);

    await page.getByRole("button", { name: "Run stress test" }).click();
    await expect(page.locator("#statusBanner")).toContainText(
      "Concurrent stress test completed",
      { timeout: 15_000 }
    );
    await expect(
      page.getByRole("button", { name: "Run stress test" })
    ).toBeEnabled();
  });

  test("shows pending telemetry requests and prevents duplicate clicks", async ({
    page,
  }) => {
    let releaseRequest = () => {};
    const requestGate = new Promise<void>((resolve) => {
      releaseRequest = resolve;
    });
    await page.route("**/api/telemetry/events", async (route) => {
      await requestGate;
      await route.continue();
    });

    await page.goto("/");
    const arrivalButton = page.locator(
      '[data-telemetry="VEHICLE_ARRIVED"]'
    );

    try {
      await arrivalButton.click();
      await expect(arrivalButton).toBeDisabled();
      await expect(arrivalButton).toHaveText("Sending…");
      await expect(arrivalButton).toHaveAttribute("aria-busy", "true");
    } finally {
      releaseRequest();
    }

    await expect(arrivalButton).toBeEnabled();
    await expect(arrivalButton).toHaveText("Vehicle arrived");
    await expect(page.locator("#card-NORTH .queue-count")).toHaveText("1");
    await page.unroute("**/api/telemetry/events");
  });

  test("keeps the console within a mobile viewport", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/");

    await expect(page.getByRole("heading", { name: "BayInterlock" })).toBeVisible();
    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasHorizontalOverflow).toBe(false);
    await expect(page.locator("#card-NORTH")).toBeVisible();
    await expect(page.getByRole("button", { name: "Vehicle arrived" })).toBeVisible();
  });
});

async function clickControllerFeedback(
  page: Page,
  label: "ACK" | "DELAYED_ACK",
  expectedStatus: "ACK_APPLIED" | "DELAYED_ACK_ACCEPTED"
) {
  const buttonName = label === "DELAYED_ACK" ? "Delay 1.2s" : label;
  const responsePromise = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/controller/ack") &&
      response.request().method() === "POST"
  );
  await page.getByRole("button", { name: buttonName, exact: true }).click();
  const response = await responsePromise;
  expect(response.status()).toBe(label === "DELAYED_ACK" ? 202 : 200);
  expect(await response.json()).toMatchObject({
    ok: true,
    status: expectedStatus,
  });
}
