import { test, expect } from "@playwright/test";

test("scene tree search filters primitives and nested imported parts while preserving input focus", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("./");
  await expect(page.locator(".viewport-canvas")).toBeVisible();

  await page.locator('[data-action="import"]').click();
  await page.locator("[data-import-file-input]").setInputFiles({
    name: "assembly-search.obj",
    mimeType: "text/plain",
    buffer: Buffer.from(
      "o OuterShell\nv 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n" +
      "o InnerPin\nv 2 0 0\nv 3 0 0\nv 2 1 0\nf 4 5 6\n",
    ),
  });
  await expect(page.locator('[data-imported-node-select]').filter({ hasText: "InnerPin" })).toBeVisible();

  // Select OuterShell first, then filter to InnerPin and switch selection while OuterShell is detached.
  await page.locator('[data-imported-node-select]').filter({ hasText: "OuterShell" }).click();
  await expect(page.locator('.tree-import-node.is-node-selected')).toHaveCount(1);
  await expect(page.locator('.tree-import-node.is-node-selected')).toContainText("OuterShell");

  const search = page.locator("[data-tree-search]");
  await search.click();
  await search.fill("InnerPin");

  await expect(search).toBeFocused();
  await expect(page.locator("[data-tree-search-clear]")).toBeVisible();
  await expect(page.locator("[data-object-count]")).toHaveText(/^1\//);
  await expect(page.locator('[data-imported-node-select]').filter({ hasText: "InnerPin" })).toBeVisible();
  await expect(page.locator('[data-imported-node-select]').filter({ hasText: "OuterShell" })).toHaveCount(0);

  await page.locator('[data-imported-node-select]').filter({ hasText: "InnerPin" }).click();
  await expect(page.locator('.tree-import-node.is-node-selected')).toContainText("InnerPin");

  // No-match state then Escape clears back to full list; only InnerPin remains selected.
  await search.click();
  await search.fill("NoSuchComponentXYZ");
  await expect(page.locator(".tree-empty")).toBeVisible();
  await search.press("Escape");
  await expect(search).toHaveValue("");
  await expect(page.locator('[data-imported-node-select]').filter({ hasText: "OuterShell" })).toBeVisible();
  await expect(page.locator('.tree-import-node.is-node-selected')).toHaveCount(1);
  await expect(page.locator('.tree-import-node.is-node-selected')).toContainText("InnerPin");
  expect(errors).toEqual([]);
});

test("transform space (Q), snap toggle, and F/Shift+F fit work without adding Undo entries", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("./");
  await expect(page.locator(".viewport-canvas")).toBeVisible();

  const spaceButton = page.locator("[data-transform-space-toggle]");
  const snapButton = page.locator("[data-transform-snap-toggle]");
  const undoButton = page.locator('[data-project-action="undo"]');

  await expect(spaceButton).toHaveAttribute("aria-pressed", "false");
  await expect(snapButton).toHaveAttribute("aria-pressed", "false");
  await expect(undoButton).toBeDisabled();

  // Q toggles World -> Local -> World without creating Undo history, updating accessible label.
  await page.locator(".viewport-canvas").focus();
  await page.keyboard.press("q");
  await expect(spaceButton).toHaveAttribute("aria-pressed", "true");
  await expect(spaceButton).toHaveAttribute("aria-label", /ローカル軸/);
  // Locale switch updates space button and tree search labels without changing selection.
  await page.locator('[data-action="language"]').click();
  await expect(spaceButton).toHaveAttribute("aria-label", /Local/);
  await expect(page.locator("[data-tree-search]")).toHaveAttribute("placeholder", /Search/);
  await page.locator('[data-action="language"]').click();
  await spaceButton.click();
  await expect(spaceButton).toHaveAttribute("aria-pressed", "false");
  await expect(spaceButton).toHaveAttribute("aria-label", /ワールド軸/);

  // Snap button toggles cleanly.
  await snapButton.click();
  await expect(snapButton).toHaveAttribute("aria-pressed", "true");
  await snapButton.click();
  await expect(snapButton).toHaveAttribute("aria-pressed", "false");

  // Move camera far away, then press F to fit selection and Shift+F to fit all.
  await page.evaluate(() => {
    const { store } = (window as any).__viewer;
    store.update((draft: any) => {
      draft.camera.position = { x: 0, y: 0, z: 30 };
      draft.camera.target = { x: 0, y: 0, z: 0 };
    }, { history: false });
  });
  await page.locator(".viewport-canvas").focus();
  await page.keyboard.press("f");
  const afterFitSelection = await page.evaluate(() => {
    const { position, target } = (window as any).__viewer.store.getSnapshot().camera;
    return Math.hypot(position.x - target.x, position.y - target.y, position.z - target.z);
  });
  expect(afterFitSelection).toBeLessThan(15);

  await page.evaluate(() => {
    const { store } = (window as any).__viewer;
    store.update((draft: any) => {
      draft.camera.position = { x: 0, y: 0, z: 200 };
      draft.camera.target = { x: 0, y: 0, z: 0 };
    }, { history: false });
  });
  await page.keyboard.press("Shift+F");
  const afterFitAll = await page.evaluate(() => {
    const { position, target } = (window as any).__viewer.store.getSnapshot().camera;
    return Math.hypot(position.x - target.x, position.y - target.y, position.z - target.z);
  });
  expect(afterFitAll).toBeLessThan(80);
  expect(afterFitAll).toBeGreaterThan(afterFitSelection);

  // None of these transient editor actions created Undo entries.
  await expect(undoButton).toBeDisabled();
  expect(errors).toEqual([]);
});
