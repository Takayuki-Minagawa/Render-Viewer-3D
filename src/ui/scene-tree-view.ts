import { cameraDisplay } from "./camera-display";
import type { EditorState } from "../app/editor-store";
import type { GeometryModel, SceneSnapshot } from "../model/scene-model";
import { translate, type AppLocale, type MessageKey } from "./i18n";
type ImportedModel = SceneSnapshot["imports"][number];
type ImportedNodeModel = ImportedModel["hierarchy"][number];
const GEOMETRY_LABELS: Record<GeometryModel["type"], MessageKey> = {
  box: "primitive.box",
  sphere: "primitive.sphere",
  cylinder: "primitive.cylinder",
  cone: "primitive.cone",
  plane: "primitive.plane",
  torus: "primitive.torus",
};

interface TreeRowControl {
  readonly row: HTMLElement;
  readonly select: HTMLButtonElement;
  readonly icon: HTMLElement;
  readonly name: HTMLElement;
  readonly meta: HTMLElement;
}

interface TreeRootControl extends TreeRowControl {
  readonly visibility: HTMLButtonElement;
  readonly dot: HTMLElement;
}

export function createObjectTreeRenderKey(
  objects: SceneSnapshot["objects"],
  imports: SceneSnapshot["imports"],
  locale: AppLocale,
  searchQuery = "",
): string {
  const normalizedQuery = searchQuery.trim().toLocaleLowerCase();
  const base = JSON.stringify([
    locale,
    objects.map((object) => [
      object.id,
      object.name,
      object.visible,
      object.geometry.type,
    ]),
    imports.map((imported) => [
      // Asset identity and immutable summaries act as the hierarchy revision;
      // serializing up to 10,000 recursive nodes on every snapshot would defeat the cache.
      imported.assetId,
      imported.id,
      imported.name,
      imported.visible,
      imported.format,
      imported.metadata.objectCount,
      imported.metadata.triangleCount,
      imported.hierarchy.length,
    ]),
  ]);
  return normalizedQuery ? `${base}\0${normalizedQuery}` : base;
}

export function filterImportedHierarchy(
  nodes: readonly ImportedNodeModel[],
  needle: string,
): readonly ImportedNodeModel[] {
  if (!needle) return nodes;
  const filtered: ImportedNodeModel[] = [];
  for (const node of nodes) {
    if (node.name.toLocaleLowerCase().includes(needle)) {
      filtered.push(node);
      continue;
    }
    const matchingChildren = filterImportedHierarchy(node.children, needle);
    if (matchingChildren.length > 0) {
      filtered.push({ ...node, children: matchingChildren });
    }
  }
  return filtered;
}

export class SceneTreeView {
  readonly #root: HTMLElement;
  readonly #objectList: HTMLElement;
  readonly #lightList: HTMLElement;
  readonly #cameraItem: HTMLElement;
  readonly #objectCount: HTMLElement;
  readonly #lightCount: HTMLElement;
  readonly #searchInput: HTMLInputElement | null;
  readonly #searchClear: HTMLButtonElement | null;
  readonly #abort = new AbortController();
  readonly #treeRootControls = new Map<string, TreeRootControl>();
  readonly #treeNodeControls = new Map<string, Map<string, TreeRowControl>>();
  readonly #empty = document.createElement("p");
  #searchQuery = "";
  #selectedImportedNode: { importId: string; nodeId: string } | null = null;
  #lastModel: SceneSnapshot | undefined;
  #lastEditorState: EditorState | undefined;
  #lastLocale: AppLocale = "ja";
  #renderedTreeKey: string | null = null;
  #renderedLightsKey: string | null = null;
  constructor(root: HTMLElement) {
    this.#root = root;
    this.#objectList = this.#query("[data-object-list]");
    this.#lightList = this.#query("[data-light-list]");
    this.#cameraItem = this.#query("[data-camera-item]");
    this.#objectCount = this.#query("[data-object-count]");
    this.#lightCount = this.#query("[data-light-count]");
    this.#searchInput = this.#root.querySelector<HTMLInputElement>("[data-tree-search]");
    this.#searchClear = this.#root.querySelector<HTMLButtonElement>("[data-tree-search-clear]");
    this.#empty.className = "tree-empty";
    this.#empty.tabIndex = -1;
    const options = { signal: this.#abort.signal };
    this.#searchInput?.addEventListener("input", () => {
      this.setSearchQuery(this.#searchInput?.value ?? "");
    }, options);
    this.#searchInput?.addEventListener("keydown", (event) => {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape" && this.#searchQuery) {
        event.preventDefault();
        event.stopPropagation();
        this.setSearchQuery("");
      }
    }, options);
    this.#searchClear?.addEventListener("click", () => {
      this.setSearchQuery("");
      this.#searchInput?.focus();
    }, options);
  }
  get searchQuery(): string {
    return this.#searchQuery;
  }
  setSearchQuery(query: string): void {
    if (query === this.#searchQuery) return;
    this.#searchQuery = query;
    if (this.#searchInput && this.#searchInput.value !== query) {
      this.#searchInput.value = query;
    }
    if (this.#searchClear) {
      this.#searchClear.hidden = query.length === 0;
    }
    if (this.#lastModel && this.#lastEditorState) {
      this.render(this.#lastModel, this.#lastEditorState, this.#lastLocale);
    }
  }
  setSelectedImportedNode(importId: string | null, nodeId: string | null): void {
    const next = importId && nodeId ? { importId, nodeId } : null;
    if (
      next?.importId === this.#selectedImportedNode?.importId &&
      next?.nodeId === this.#selectedImportedNode?.nodeId
    ) {
      return;
    }
    this.#selectedImportedNode = next;
    this.#syncImportedNodeSelection();
  }
  dispose(): void {
    this.#abort.abort();
  }
  render(model: SceneSnapshot, editorState: EditorState, locale: AppLocale): void {
    this.#lastModel = model;
    this.#lastEditorState = editorState;
    this.#lastLocale = locale;
    if (this.#searchClear) {
      this.#searchClear.hidden = this.#searchQuery.length === 0;
    }
    this.#lightCount.textContent = String(model.lights.length);
    const treeKey = createObjectTreeRenderKey(
      model.objects,
      model.imports,
      locale,
      this.#searchQuery,
    );
    if (treeKey !== this.#renderedTreeKey) {
      this.#renderObjects(
        model.objects,
        model.imports,
        locale,
      );
      this.#renderedTreeKey = treeKey;
    }
    this.#syncObjectTreeSelection(editorState.selectedObjectId);
    const lightKey = JSON.stringify([locale, model.lights]);
    if (lightKey !== this.#renderedLightsKey) {
      this.#renderLights(model.lights, locale);
      this.#renderedLightsKey = lightKey;
    }
    this.#renderCamera(model, locale);

  }
  #renderObjects(
    objects: SceneSnapshot["objects"],
    imports: SceneSnapshot["imports"],
    locale: AppLocale,
  ): void {
    const needle = this.#searchQuery.trim().toLocaleLowerCase();
    const totalRoots = objects.length + imports.length;
    const rows: HTMLElement[] = [];
    const liveRootIds = new Set<string>();
    const liveImportKeys = new Set<string>();
    let matchedRoots = 0;

    for (const object of objects) {
      liveRootIds.add(object.id);
      const geometryLabel = translate(locale, GEOMETRY_LABELS[object.geometry.type]);
      const matches =
        !needle ||
        object.name.toLocaleLowerCase().includes(needle) ||
        object.geometry.type.includes(needle) ||
        geometryLabel.toLocaleLowerCase().includes(needle);
      if (!matches) continue;
      matchedRoots += 1;
      const control = this.#rootControl(object.id);
      this.#updateRoot(control, object, locale);
      control.row.classList.remove("tree-import-root");
      control.icon.className = `tree-icon ${this.#geometryIcon(object.geometry.type)}`;
      control.meta.textContent = geometryLabel;
      rows.push(control.row);
    }

    for (const imported of imports) {
      liveRootIds.add(imported.id);
      const importKey = `${imported.id}\0${imported.assetId}`;
      liveImportKeys.add(importKey);
      const rootMatches =
        !needle ||
        imported.name.toLocaleLowerCase().includes(needle) ||
        imported.format.toLocaleLowerCase().includes(needle);
      const visibleHierarchy = rootMatches
        ? imported.hierarchy
        : filterImportedHierarchy(imported.hierarchy, needle);
      if (!rootMatches && visibleHierarchy.length === 0) continue;
      matchedRoots += 1;
      const control = this.#rootControl(imported.id);
      this.#updateRoot(control, imported, locale);
      control.row.classList.add("tree-import-root");
      control.icon.className = "tree-icon imported-root-icon";
      control.meta.textContent = `${imported.format} · ${imported.metadata.triangleCount.toLocaleString(
        locale === "ja" ? "ja-JP" : "en-US",
      )} ${translate(locale, "import.triangles")}`;
      rows.push(control.row);
      let nodeControls = this.#treeNodeControls.get(importKey);
      if (!nodeControls) {
        nodeControls = new Map();
        this.#treeNodeControls.set(importKey, nodeControls);
      }
      this.#appendImportedNodes(
        rows,
        nodeControls,
        imported,
        visibleHierarchy,
        1,
        locale,
      );
    }

    for (const id of this.#treeRootControls.keys()) {
      if (!liveRootIds.has(id)) this.#treeRootControls.delete(id);
    }
    for (const key of this.#treeNodeControls.keys()) {
      if (!liveImportKeys.has(key)) this.#treeNodeControls.delete(key);
    }
    this.#objectCount.textContent = needle
      ? `${matchedRoots}/${totalRoots}`
      : String(totalRoots);
    if (!rows.length) {
      this.#empty.textContent = translate(
        locale,
        needle && totalRoots > 0 ? "scene.noSearchResults" : "scene.noObjects",
      );
      rows.push(this.#empty);
    }
    this.#reconcileRows(rows);
  }

  #createRow(id: string): TreeRowControl {
    const row = document.createElement("div");
    row.className = "tree-item";
    const select = document.createElement("button");
    select.type = "button";
    select.className = "tree-select";
    select.dataset.objectSelect = id;
    const icon = document.createElement("span");
    icon.setAttribute("aria-hidden", "true");
    const copy = document.createElement("span");
    const name = document.createElement("strong");
    const meta = document.createElement("small");
    copy.append(name, meta);
    select.append(icon, copy);
    row.append(select);
    return { row, select, icon, name, meta };
  }

  #rootControl(id: string): TreeRootControl {
    let control = this.#treeRootControls.get(id);
    if (!control) {
      const base = this.#createRow(id);
      const visibility = document.createElement("button");
      visibility.type = "button";
      visibility.className = "visibility-toggle";
      visibility.dataset.objectVisibility = id;
      const dot = document.createElement("span");
      dot.className = "state-dot";
      visibility.append(dot);
      base.row.append(visibility);
      control = { ...base, visibility, dot };
      this.#treeRootControls.set(id, control);
    }
    return control;
  }

  #updateRoot(
    control: TreeRootControl,
    object: { readonly name: string; readonly visible: boolean },
    locale: AppLocale,
  ): void {
    control.row.classList.toggle("is-muted", !object.visible);
    control.name.textContent = object.name;
    control.select.setAttribute(
      "aria-label",
      `${translate(locale, "scene.selectObject")}: ${object.name}`,
    );
    control.visibility.dataset.visible = String(object.visible);
    control.visibility.setAttribute("aria-pressed", String(object.visible));
    control.visibility.setAttribute(
      "aria-label",
      `${translate(locale, object.visible ? "scene.hideObject" : "scene.showObject")}: ${object.name}`,
    );
    control.dot.classList.toggle("is-off", !object.visible);
  }

  #reconcileRows(rows: readonly HTMLElement[]): void {
    const previous = Array.from(this.#objectList.children);
    const active = this.#objectList.ownerDocument.activeElement as HTMLElement | null;
    const activeIndex = active ? previous.findIndex((row) => row.contains(active)) : -1;
    const retained = new Set<Element>(rows);
    // Capture a surviving neighbor before removal. Focus outside this list is never moved.
    const removedFocus = activeIndex >= 0 && !retained.has(previous[activeIndex]);
    const neighbor = removedFocus
      ? previous.slice(activeIndex + 1).find((row) => retained.has(row))
        ?? previous.slice(0, activeIndex).reverse().find((row) => retained.has(row))
        ?? rows[0]
      : null;
    for (const row of previous) {
      if (!retained.has(row)) row.remove();
    }
    rows.forEach((row, index) => {
      // Moving connected rows through a fragment would blur their focused buttons.
      if (this.#objectList.children[index] !== row) {
        this.#objectList.insertBefore(row, this.#objectList.children[index] ?? null);
      }
    });
    if (neighbor) {
      const sameControl = active?.hasAttribute("data-object-visibility")
        ? neighbor.querySelector<HTMLButtonElement>("[data-object-visibility]")
        : null;
      (sameControl ?? neighbor.querySelector<HTMLButtonElement>("button") ?? this.#empty).focus();
    } else if (activeIndex >= 0 && active && this.#objectList.contains(active)
      && this.#objectList.ownerDocument.activeElement !== active) {
      // A real order change may move the focused row; retain its control identity.
      active.focus();
    }
  }

  #syncObjectTreeSelection(selectedObjectId: string | null): void {
    for (const [id, control] of this.#treeRootControls) {
      const selected = id === selectedObjectId;
      control.row.classList.toggle("is-selected", selected);
      control.select.setAttribute("aria-pressed", String(selected));
    }
  }

  #syncImportedNodeSelection(): void {
    const selected = this.#selectedImportedNode;
    for (const controls of this.#treeNodeControls.values()) {
      for (const [nodeId, control] of controls) {
        const active =
          selected !== null &&
          control.select.dataset.objectSelect === selected.importId &&
          nodeId === selected.nodeId;
        this.#applyImportedNodeSelection(control, active);
      }
    }
  }

  #applyImportedNodeSelection(control: TreeRowControl, active: boolean): void {
    control.row.classList.toggle("is-node-selected", active);
    if (active) control.select.setAttribute("aria-current", "true");
    else control.select.removeAttribute("aria-current");
  }

  #appendImportedNodes(
    rows: HTMLElement[],
    nodeControls: Map<string, TreeRowControl>,
    imported: ImportedModel,
    nodes: readonly ImportedNodeModel[],
    depth: number,
    locale: AppLocale,
  ): void {
    const selected = this.#selectedImportedNode;
    for (const node of nodes) {
      let control = nodeControls.get(node.id);
      if (!control) {
        control = this.#createRow(imported.id);
        control.row.classList.add("tree-import-node");
        control.select.dataset.importedNodeSelect = node.id;
        nodeControls.set(node.id, control);
      }
      if (selected !== null) {
        this.#applyImportedNodeSelection(
          control,
          selected.importId === imported.id && selected.nodeId === node.id,
        );
      }
      control.row.classList.toggle("is-muted", !imported.visible);
      control.row.style.setProperty("--tree-depth", String(depth));
      control.select.setAttribute(
        "aria-label",
        `${translate(locale, "scene.selectObject")}: ${imported.name} / ${node.name}`,
      );
      control.icon.className = `tree-icon imported-node-icon${node.mesh ? " is-mesh" : ""}`;
      control.name.textContent = node.name;
      control.meta.textContent = node.mesh
        ? `${node.objectType} · ${node.triangleCount.toLocaleString(
            locale === "ja" ? "ja-JP" : "en-US",
          )} ${translate(locale, "import.triangles")}`
        : node.objectType;
      rows.push(control.row);
      this.#appendImportedNodes(rows, nodeControls, imported, node.children, depth + 1, locale);
    }
  }

  #renderLights(lights: SceneSnapshot["lights"], locale: AppLocale): void {
    const fragment = document.createDocumentFragment();
    for (const light of lights) {
      const row = document.createElement("div");
      row.className = "tree-item tree-item-static";
      row.classList.toggle("is-muted", !light.enabled);
      const icon = document.createElement("span");
      icon.className = `tree-icon light-icon${
        light.type === "directional" ? " is-key" : ""
      }`;
      icon.setAttribute("aria-hidden", "true");
      const copy = document.createElement("span");
      const name = document.createElement("strong");
      name.textContent = light.name;
      const meta = document.createElement("small");
      meta.textContent = translate(
        locale,
        light.type === "ambient" ? "scene.ambientMeta" : "scene.directionalMeta",
      );
      copy.append(name, meta);
      const dot = document.createElement("span");
      dot.className = "state-dot";
      dot.classList.toggle("is-off", !light.enabled);
      dot.setAttribute(
        "aria-label",
        translate(locale, light.enabled ? "scene.enabled" : "scene.disabled"),
      );
      row.append(icon, copy, dot);
      fragment.append(row);
    }
    this.#lightList.replaceChildren(fragment);
  }

  #renderCamera(model: SceneSnapshot, locale: AppLocale): void {
    const name = this.#cameraItem.querySelector("strong");
    const meta = this.#cameraItem.querySelector("small");
    const display = cameraDisplay(model.camera, locale);
    if (name) name.textContent = display.label;
    if (meta) {
      meta.textContent = `${display.scale} · ${this.#formatVector(
        model.camera.position,
      )}`;
    }
  }

  #geometryIcon(type: GeometryModel["type"]): string {
    const icons: Record<GeometryModel["type"], string> = {
      box: "cube-icon",
      sphere: "sphere-icon",
      cylinder: "cylinder-icon",
      cone: "cone-icon",
      plane: "plane-icon",
      torus: "torus-icon",
    };
    return icons[type];
  }

  #formatNumber(value: number): string {
    if (!Number.isFinite(value)) return "0";
    return String(Number(value.toFixed(4)));
  }

  #formatVector(vector: {
    readonly x: number;
    readonly y: number;
    readonly z: number;
  }): string {
    return `${this.#formatNumber(vector.x)}, ${this.#formatNumber(
      vector.y,
    )}, ${this.#formatNumber(vector.z)}`;
  }

  #query<T extends Element = HTMLElement>(selector: string): T {
    const element = this.#root.querySelector<T>(selector);
    if (!element) throw new Error(`Required tree element not found: ${selector}`);
    return element;
  }
}
