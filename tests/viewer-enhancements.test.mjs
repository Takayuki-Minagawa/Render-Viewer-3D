import assert from "node:assert/strict";
import { after, afterEach, before, describe, it } from "node:test";
import { parseHTML } from "linkedom";
import { createServer } from "vite";

let server;
let SceneTreeView;
let filterImportedHierarchy;
let handleEditorShortcut;
let ViewportTools;
let focused;
const previousGlobals = new Map();

before(async () => {
  const { window } = parseHTML("<html><body></body></html>");
  for (const key of [
    "window",
    "document",
    "Element",
    "HTMLElement",
    "HTMLInputElement",
    "HTMLSelectElement",
    "HTMLButtonElement",
    "Event",
  ]) {
    previousGlobals.set(key, globalThis[key]);
    globalThis[key] = window[key];
  }
  Object.defineProperty(document, "activeElement", { get: () => focused });
  window.HTMLElement.prototype.focus = function () {
    focused = this;
  };
  Object.defineProperty(window.HTMLSelectElement.prototype, "value", {
    configurable: true,
    get() {
      return (
        this.querySelector("option[selected]")?.value ??
        this.querySelector("option")?.value ??
        ""
      );
    },
    set(value) {
      const options = [...this.querySelectorAll("option")];
      for (const option of options) option.removeAttribute("selected");
      options.find((option) => option.value === value)?.setAttribute("selected", "");
    },
  });
  Object.defineProperty(window.HTMLInputElement.prototype, "valueAsNumber", {
    configurable: true,
    get() {
      return this.value.trim() === "" ? Number.NaN : Number(this.value);
    },
  });
  focused = document.body;

  server = await createServer({
    appType: "custom",
    logLevel: "silent",
    server: { middlewareMode: true },
  });
  ({ SceneTreeView, filterImportedHierarchy } = await server.ssrLoadModule(
    "/src/ui/scene-tree-view.ts",
  ));
  ({ handleEditorShortcut } = await server.ssrLoadModule(
    "/src/ui/shortcut-controller.ts",
  ));
  ({ ViewportTools } = await server.ssrLoadModule("/src/ui/viewport-tools.ts"));
});

afterEach(() => {
  document.body.replaceChildren();
  focused = document.body;
});

after(async () => {
  await server?.close();
  for (const [key, value] of previousGlobals) {
    if (value === undefined) delete globalThis[key];
    else globalThis[key] = value;
  }
});

describe("SceneTreeView search filter", () => {
  const makeNode = (id, name, children = []) => ({
    id,
    name,
    objectType: "Mesh",
    mesh: true,
    triangleCount: 12,
    children,
  });

  function setupTree() {
    const root = document.createElement("div");
    root.innerHTML = `
      <b data-object-count></b>
      <b data-light-count></b>
      <div class="tree-search-bar">
        <input type="search" data-tree-search>
        <button type="button" data-tree-search-clear hidden>×</button>
      </div>
      <div data-object-list></div>
      <div data-light-list></div>
      <div data-camera-item><strong></strong><small></small></div>
    `;
    document.body.append(root);
    const view = new SceneTreeView(root);
    const scene = {
      objects: [
        { id: "box-1", name: "Main Housing", visible: true, geometry: { type: "box" } },
        { id: "sphere-1", name: "Bearing Ball", visible: true, geometry: { type: "sphere" } },
      ],
      imports: [
        {
          id: "imp-1",
          assetId: "asset-1",
          name: "Gearbox Assembly",
          visible: true,
          format: "STEP",
          metadata: { objectCount: 3, triangleCount: 36 },
          hierarchy: [
            makeNode("0", "Cover Group", [
              makeNode("0/0", "Bolt M6"),
              makeNode("0/1", "Gasket"),
            ]),
            makeNode("1", "Drive Shaft"),
          ],
        },
      ],
      lights: [],
      camera: { projection: "perspective", fov: 45, position: { x: 1, y: 2, z: 3 } },
    };
    const editorState = {
      selectedObjectId: "box-1",
      transformMode: "translate",
      transformSpace: "world",
      transformSnap: false,
    };
    view.render(scene, editorState, "en");
    return {
      root,
      view,
      scene,
      editorState,
      input: root.querySelector("[data-tree-search]"),
      clear: root.querySelector("[data-tree-search-clear]"),
      list: root.querySelector("[data-object-list]"),
      count: root.querySelector("[data-object-count]"),
    };
  }

  it("filters primitives and nested imported parts while preserving ancestor context and search input focus", () => {
    const { root, view, input, clear, list, count } = setupTree();
    assert.equal(count.textContent, "3");
    assert.equal(clear.hidden, true);

    input.focus();
    input.value = "bolt";
    input.dispatchEvent(new Event("input", { bubbles: true }));

    assert.equal(document.activeElement, input);
    assert.equal(clear.hidden, false);
    assert.equal(count.textContent, "1/3");
    assert.equal(root.querySelector('[data-object-select="box-1"]'), null);
    assert.ok(root.querySelector('.tree-import-root [data-object-select="imp-1"]'));
    assert.ok(root.querySelector('[data-imported-node-select="0"]'));
    assert.ok(root.querySelector('[data-imported-node-select="0/0"]'));
    assert.equal(root.querySelector('[data-imported-node-select="0/1"]'), null);
    assert.equal(root.querySelector('[data-imported-node-select="1"]'), null);

    // No matches shows search-specific empty message.
    input.value = "nonexistent-part";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    assert.equal(document.activeElement, input);
    assert.equal(count.textContent, "0/3");
    assert.match(list.querySelector(".tree-empty").textContent, /No matching/);

    // Clear button restores full tree and returns focus to search input.
    clear.click();
    assert.equal(input.value, "");
    assert.equal(clear.hidden, true);
    assert.equal(count.textContent, "3");
    assert.ok(root.querySelector('[data-object-select="box-1"]'));
    assert.ok(root.querySelector('[data-imported-node-select="1"]'));
    assert.equal(document.activeElement, input);

    view.dispose();
  });

  it("clears search query on Escape and preserves part selection marker across filter round-trip", () => {
    const { root, view, input } = setupTree();
    const shaftButton = root.querySelector('[data-imported-node-select="1"]');
    shaftButton.setAttribute("aria-current", "true");
    shaftButton.parentElement.classList.add("is-node-selected");

    input.value = "bearing";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    assert.equal(root.querySelector('[data-imported-node-select="1"]'), null);

    const esc = Object.assign(new Event("keydown", { cancelable: true, bubbles: true }), {
      key: "Escape",
    });
    input.dispatchEvent(esc);
    assert.equal(esc.defaultPrevented, true);
    assert.equal(input.value, "");
    const restored = root.querySelector('[data-imported-node-select="1"]');
    assert.equal(restored, shaftButton);
    assert.equal(restored.getAttribute("aria-current"), "true");
    assert.equal(restored.parentElement.classList.contains("is-node-selected"), true);

    view.dispose();
  });

  it("keeps descendants of a matching sub-assembly node visible", () => {
    const tree = [
      makeNode("0", "Cover Group", [
        makeNode("0/0", "Bolt M6"),
        makeNode("0/1", "Gasket"),
      ]),
    ];
    const filtered = filterImportedHierarchy(tree, "cover");
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].children.length, 2);
  });
});

describe("Editor shortcuts for space and fit", () => {
  it("dispatches Q, F, and Shift+F outside inputs and dialogs", () => {
    const calls = [];
    const actions = {
      setTransformMode: (m) => calls.push(["mode", m]),
      toggleTransformSpace: () => calls.push(["space"]),
      fitSelection: () => calls.push(["fitSelection"]),
      fitAll: () => calls.push(["fitAll"]),
      duplicateObject: () => {},
      deleteObject: () => {},
    };
    const keyEvent = (key, extra = {}) =>
      Object.assign(new Event("keydown", { cancelable: true }), {
        key,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        shiftKey: false,
        target: document.body,
        ...extra,
      });

    const context = {
      dialogOpen: false,
      editorState: {
        selectedObjectId: "box-1",
        transformMode: "translate",
        transformSpace: "world",
        transformSnap: false,
      },
    };

    handleEditorShortcut(keyEvent("q"), actions, context);
    handleEditorShortcut(keyEvent("f"), actions, context);
    handleEditorShortcut(keyEvent("F", { shiftKey: true }), actions, context);
    handleEditorShortcut(keyEvent("f"), actions, {
      ...context,
      editorState: { ...context.editorState, selectedObjectId: null },
    });

    // Ignored when editing text or dialog is open.
    const input = document.createElement("input");
    handleEditorShortcut(keyEvent("q", { target: input }), actions, context);
    handleEditorShortcut(keyEvent("f"), actions, { ...context, dialogOpen: true });

    assert.deepEqual(calls, [
      ["space"],
      ["fitSelection"],
      ["fitAll"],
      ["fitAll"],
    ]);
  });
});

describe("ViewportTools committed numeric inputs", () => {
  it("reverts empty section offset and PNG width instead of applying 0, while allowing >4096 validation", () => {
    const clippingCalls = [];
    const pngCalls = [];
    const host = document.createElement("div");
    document.body.append(host);
    const tools = new ViewportTools(host, {
      png: async (_helpers, options) => {
        pngCalls.push(options);
      },
      glb: async () => {},
      projection: () => {},
      view: () => {},
      fit: () => {},
      fitAll: () => {},
      clipping: (axis, offset) => clippingCalls.push([axis, offset]),
      measure: () => {},
      clearMeasurement: () => {},
      clip: () => {},
      play: () => {},
      pause: () => {},
      stop: () => {},
      seek: () => {},
      speed: () => {},
      quality: () => {},
    });

    const offset = host.querySelector('[data-vt="offset"]');
    offset.value = "1.25";
    offset.dispatchEvent(new Event("change"));
    assert.deepEqual(clippingCalls, [["off", 1.25]]);

    offset.value = "";
    offset.dispatchEvent(new Event("change"));
    assert.equal(offset.value, "1.25");
    assert.equal(clippingCalls.length, 1);

    const sizeSelect = host.querySelector('[data-vt="png-size"]');
    sizeSelect.value = "custom";
    sizeSelect.dispatchEvent(new Event("change"));
    const lock = host.querySelector('[data-vt="png-lock"]');
    lock.checked = false;
    lock.dispatchEvent(new Event("change"));

    const width = host.querySelector('[data-vt="png-width"]');
    width.value = "";
    width.dispatchEvent(new Event("change"));
    assert.equal(width.value, "1920");

    width.value = "4097";
    width.dispatchEvent(new Event("change"));
    assert.equal(width.value, "4097");

    tools.dispose();
  });
});
