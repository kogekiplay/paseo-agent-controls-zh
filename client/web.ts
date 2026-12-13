import {
  translateFactsLine,
  translatePhrase,
  translateQuestionAction,
  translateQuestionHeader,
  translateQuestionOptionPrefix,
  translateQuestionPlaceholder,
  translateSurfacePhrase,
  translateToolGroupSummary,
  translateToolLabel,
  translateUsagePhrase,
  ULTRAFAST_LABEL,
  type TranslationContext,
} from "../shared/translations";
import { BOLT_SIZE, BOLT_OFFSET } from "../shared/speed-icon";

// Browser-only types stay here; neither the plugin nor native clients need lib.dom.
declare class Node {
  nodeType: number;
  parentElement: Element | null;
  childNodes: ArrayLike<Node>;
  isConnected: boolean;
  cloneNode(deep: boolean): Node;
  appendChild(child: Node): Node;
}
declare class Text extends Node { data: string }
declare class Element extends Node {
  textContent: string | null;
  matches(selector: string): boolean;
  closest(selector: string): Element | null;
  contains(node: Node): boolean;
  querySelector(selector: string): Element | null;
  querySelectorAll(selector: string): ArrayLike<Element>;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  remove(): void;
}
interface BrowserEvent { target: unknown; key?: string }
interface Mutation { target: Node; addedNodes: ArrayLike<Node>; removedNodes: ArrayLike<Node> }
declare class MutationObserver {
  constructor(callback: (records: Mutation[]) => void);
  observe(target: Node, options: {
    subtree: boolean; childList: boolean; characterData: boolean;
    attributes: boolean; attributeFilter: string[];
  }): void;
  disconnect(): void;
}
declare const document: {
  body: Element;
  querySelectorAll(selector: string): ArrayLike<Element>;
  addEventListener(type: string, handler: (event: BrowserEvent) => void, capture: boolean): void;
  removeEventListener(type: string, handler: (event: BrowserEvent) => void, capture: boolean): void;
};
declare const localStorage: {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};
declare function queueMicrotask(callback: () => void): void;

export interface TranslationController {
  supported: boolean;
  getEnabled(): boolean;
  subscribe(listener: () => void): () => void;
  setEnabled(value: boolean): void;
  refresh(): void;
  dispose(): void;
}

const CONTROLS = [
  '[data-testid="agent-thinking-selector"]',
  '[data-testid^="agent-controls-thinking"]',
  '[data-testid="mode-control"]',
  '[data-testid^="agent-feature-"]',
  '[data-testid="agent-controls-features"]',
  '[data-testid="agent-controls-settings-list"]',
  '[data-testid="agent-controls-select-page"]',
  '[data-testid="agent-controls-select-search"]',
  '[data-testid="agent-features-sheet"]',
].join(",");
// This is text inside the model trigger, not the owner of a thinking menu.
const FOLDED_THINKING = '[data-testid="combined-model-selector-thinking-label"]';
const SUBAGENT_FACTS_PREFIX = "subagents-track-row-facts-";
const FACTS = `[data-testid^="${SUBAGENT_FACTS_PREFIX}"],[data-testid="agent-pane-subtitle"]`;
const TOOL_BADGE = '[data-testid="tool-call-badge"]';
const TOOL_GROUP = '[data-testid="tool-call-group"],[data-testid="turn-summary"]';
const TOOL_SHEET_CLOSE = '[data-testid="tool-call-sheet-close"]';
const TOOL_GROUP_SUMMARY = '[data-testid="tool-call-group-sheet-summary"]';
const TOOL_SURFACES = `${TOOL_BADGE},${TOOL_GROUP},${TOOL_SHEET_CLOSE},${TOOL_GROUP_SUMMARY}`;
const QUESTION_CARD = '[data-testid="question-form-card"]';
const MENUS = '[data-testid="combobox-desktop-container"],[role="dialog"],[aria-modal="true"]';
// Paseo 0.21.x still hardcodes settings-card copy and a few data labels.
// Translate them only inside the surfaces that own them.
const USAGE_SURFACE = '[data-testid="usage-list"],[data-testid="usage-modal-host"],[data-testid^="usage-host-"]';
const SURFACE_ROOTS = `[data-testid^="host-page-"],[data-testid="terminal-profiles-section"],[data-testid^="terminal-profile-"],[data-testid^="shortcut-row-"],[data-testid^="plugin-row-"],[data-testid="command-center-panel"],${USAGE_SURFACE}`;
const TOOLTIP = '[role="tooltip"]';
const TOOLTIP_OWNER = "data-paseo-agent-controls-zh-tooltip";
const SPEED_CONTROL = '[data-testid="agent-feature-service_tier"]';
const SINGLE_BOLT_VIEW_BOX = `0 0 ${BOLT_SIZE} ${BOLT_SIZE}`;
const DOUBLE_BOLT_VIEW_BOX = `${-BOLT_OFFSET} 0 ${BOLT_SIZE + BOLT_OFFSET} ${BOLT_SIZE}`;
const SURFACES = `${CONTROLS},${FOLDED_THINKING},${FACTS},${TOOL_SURFACES},${QUESTION_CARD},${MENUS},${TOOLTIP}`;
const PROVIDER_SIGNALS = '[data-testid^="workspace-tab-agent_"],[data-testid="combined-model-selector"],[data-testid="agent-controls-model"]';
const EXCLUDED = 'input,textarea,[contenteditable="true"],pre,code,script,style,svg';
const SEARCH_INPUTS = new Set(["mode-search-input", "agent-controls-select-search"]);
const SKIP_IN_WALK = '[data-testid="agent-controls-model"],[data-testid="model-profiles-section"],[data-testid="model-picker-rail-profiles"]';
const QUESTION_OPTION_EXCLUDED = `${EXCLUDED},[data-testid="question-form-option-description"],[data-testid="question-form-option-preview"]`;
const ATTRIBUTES = ["aria-label", "title", "placeholder"] as const;
const OWNER = Symbol.for("paseo.agent-controls-zh.cleanup");
const STORAGE = "paseo.agent-controls-zh.enabled";
const THINKING = `[data-testid="agent-thinking-selector"],[data-testid^="agent-controls-thinking"],${FOLDED_THINKING}`;
interface Change { original: string; translated: string }
interface TooltipOwnership { id: string; trigger: Element; context: TranslationContext }

export function install(
  isWeb: boolean,
  providerForAgent: (agentId: string) => string | undefined = () => undefined,
): TranslationController {
  if (!isWeb || typeof document === "undefined" || !document.body) {
    return {
      supported: false, getEnabled: () => false, subscribe: () => () => {},
      setEnabled: () => {}, refresh: () => {}, dispose: () => {},
    };
  }
  const previous: unknown = Reflect.get(document, OWNER);
  if (typeof previous === "function") previous();
  let enabled = true;
  try { enabled = localStorage.getItem(STORAGE) !== "false"; } catch { /* Restricted storage. */ }
  let disposed = false;
  let scheduled = false;
  let menuOwner: Element | null = null;
  let tooltipOwner: Element | null = null;
  let nextTooltipId = 0;
  let activatedAt = 0;
  let previousMenus = new Set<Element>();
  const ownedMenus = new Map<Element, Element>();
  const ownedTooltips = new Map<Element, TooltipOwnership>();
  const textChanges = new Map<Text, Change>();
  const surfaceChanges = new Map<Text, Change>();
  const attributeChanges = new Map<Element, Map<string, Change>>();
  const speedIcons = new Map<Element, {
    original: Element; front: Element; width: Change; height: string;
  }>();
  const listeners = new Set<() => void>();

  function elementOf(node: unknown): Element | null {
    return node instanceof Element ? node : node instanceof Node ? node.parentElement : null;
  }
  function controlsOf(node: unknown) {
    return elementOf(node)?.closest(CONTROLS) ?? null;
  }
  function contextOf(control: Element): TranslationContext {
    const pane = control.closest('[data-testid^="workspace-pane-"]');
    const tab = pane?.querySelector('[data-testid^="workspace-tab-agent_"][aria-selected="true"]');
    const agentId = tab?.getAttribute("data-testid")?.slice("workspace-tab-agent_".length);
    const knownProvider = agentId ? providerForAgent(agentId) : undefined;
    const composer = control.closest('[data-testid="message-input-root"]')
      ?? pane ?? control.closest('[data-testid="agent-controls-model-sheet"]');
    const model = composer?.querySelector('[data-testid="combined-model-selector"],[data-testid="agent-controls-model"]');
    // Drafts have no agent snapshot yet. Use the displayed provider/model family.
    const label = `${model?.getAttribute("aria-label") ?? ""} ${model?.textContent ?? ""}`;
    const provider = knownProvider ?? (
      /\b(?:claude|opus|sonnet|haiku)\b/i.test(label) ? "claude" : undefined
    );
    return { provider, thinking: control.matches(THINKING) || !!control.closest(THINKING) };
  }
  function schedule() {
    if (scheduled || disposed) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      if (!disposed) refresh();
    });
  }
  function relevant(node: Node): boolean {
    if (node instanceof Text && textChanges.has(node)) return true;
    const element = elementOf(node);
    return !!element && (!!element.closest(`${SURFACES},${PROVIDER_SIGNALS},${SURFACE_ROOTS}`)
      || !!element.querySelector(`${SURFACES},${SURFACE_ROOTS}`));
  }
  const observer = new MutationObserver((records) => {
    if (records.some((record) => relevant(record.target)
      || Array.from(record.addedNodes).some(relevant)
      || Array.from(record.removedNodes).some(relevant))) schedule();
  });
  function observe() {
    observer.observe(document.body, {
      subtree: true, childList: true, characterData: true, attributes: true,
      attributeFilter: [...ATTRIBUTES, "data-testid", "aria-selected", "width", "height", "viewBox", "stroke"],
    });
  }
  function restoreText(node: Text, change: Change) {
    if (node.data === change.translated) node.data = change.original;
  }
  function restoreAttributes(element: Element, changes: Map<string, Change>) {
    for (const [attribute, change] of changes) {
      if (element.getAttribute(attribute) === change.translated) {
        element.setAttribute(attribute, change.original);
      }
    }
  }
  function restoreAll() {
    for (const [node, change] of textChanges) restoreText(node, change);
    for (const [node, change] of surfaceChanges) restoreText(node, change);
    for (const [element, changes] of attributeChanges) restoreAttributes(element, changes);
    textChanges.clear();
    surfaceChanges.clear();
    attributeChanges.clear();
    for (const svg of speedIcons.keys()) restoreSpeedIcon(svg);
  }
  function restoreSpeedIcon(svg: Element) {
    const change = speedIcons.get(svg)!;
    change.front.remove();
    if (svg.getAttribute("viewBox") === DOUBLE_BOLT_VIEW_BOX) {
      svg.setAttribute("viewBox", SINGLE_BOLT_VIEW_BOX);
    }
    if (svg.getAttribute("width") === change.width.translated) {
      svg.setAttribute("width", change.width.original);
    }
    speedIcons.delete(svg);
  }
  function fillFrontBolt(front: Element, original: Element, svg: Element) {
    const color = original.getAttribute("stroke") ?? svg.getAttribute("stroke") ?? "currentColor";
    if (front.getAttribute("fill") !== color) front.setAttribute("fill", color);
    if (front.getAttribute("stroke") !== color) front.setAttribute("stroke", color);
  }
  function updateSpeedIcons() {
    const active = new Set<Element>();
    for (const control of Array.from(document.querySelectorAll(SPEED_CONTROL))) {
      const label = translatePhrase(control.getAttribute("aria-label") ?? "").trim();
      if (label !== `速度：${ULTRAFAST_LABEL}`) continue;
      const svg = control.querySelector("svg");
      if (!svg) continue;
      const height = svg.getAttribute("height");
      const existing = speedIcons.get(svg);
      if (existing && svg.contains(existing.original) && svg.contains(existing.front)
        && height === existing.height && svg.getAttribute("width") === existing.width.translated
        && svg.getAttribute("viewBox") === DOUBLE_BOLT_VIEW_BOX) {
        fillFrontBolt(existing.front, existing.original, svg);
        active.add(svg);
        continue;
      }
      if (existing) restoreSpeedIcon(svg);
      if (svg.getAttribute("viewBox") !== SINGLE_BOLT_VIEW_BOX) continue;
      const width = svg.getAttribute("width");
      const size = Number(height);
      if (!width || !height || !Number.isFinite(size) || size <= 0 || Number(width) !== size) continue;
      const original = Array.from(svg.childNodes).find(
        (node): node is Element => node instanceof Element && node.matches("path,polygon"),
      );
      if (!original) continue;
      // Scale the viewport with the viewBox so each copy keeps the host glyph's size.
      const wideWidth = String(size * (BOLT_SIZE + BOLT_OFFSET) / BOLT_SIZE);
      const front = original.cloneNode(true) as Element;
      front.setAttribute("transform", `translate(${-BOLT_OFFSET} 0)`);
      fillFrontBolt(front, original, svg);
      svg.appendChild(front);
      svg.setAttribute("viewBox", DOUBLE_BOLT_VIEW_BOX);
      svg.setAttribute("width", wideWidth);
      speedIcons.set(svg, { original, front, width: { original: width, translated: wideWidth }, height });
      active.add(svg);
    }
    for (const svg of speedIcons.keys()) {
      if (!active.has(svg)) restoreSpeedIcon(svg);
    }
  }
  function translateText(node: Text, context: TranslationContext) {
    const current = node.data;
    const previous = textChanges.get(node);
    const original = previous?.translated === current ? previous.original : current;
    const translated = translatePhrase(original, context);
    if (translated === original) {
      if (current !== original) node.data = original;
      textChanges.delete(node);
      return;
    }
    textChanges.set(node, { original, translated });
    if (current !== translated) node.data = translated;
  }
  function factsProviderOf(element: Element): string | undefined {
    const testId = element.getAttribute("data-testid") ?? "";
    if (testId.startsWith(SUBAGENT_FACTS_PREFIX)) {
      const agentId = testId.slice(SUBAGENT_FACTS_PREFIX.length);
      return agentId ? providerForAgent(agentId) : undefined;
    }
    const pane = element.closest('[data-testid^="workspace-pane-"]');
    const tab = pane?.querySelector('[data-testid^="workspace-tab-agent_"][aria-selected="true"]');
    const agentId = tab?.getAttribute("data-testid")?.slice("workspace-tab-agent_".length);
    return agentId ? providerForAgent(agentId) : undefined;
  }
  function translateNodeWith(node: Text, translator: (value: string) => string) {
    const current = node.data;
    const previous = textChanges.get(node);
    const original = previous?.translated === current ? previous.original : current;
    const translated = translator(original);
    if (translated === original) {
      if (current !== original) node.data = original;
      textChanges.delete(node);
      return;
    }
    textChanges.set(node, { original, translated });
    if (current !== translated) node.data = translated;
  }
  function elementChildren(element: Element | null | undefined): Element[] {
    if (!element) return [];
    const result: Element[] = [];
    for (const child of Array.from(element.childNodes)) {
      if (child instanceof Element) result.push(child);
    }
    return result;
  }
  function translateDirectText(element: Element, translator: (value: string) => string) {
    for (const child of Array.from(element.childNodes)) {
      if (child instanceof Text) translateNodeWith(child, translator);
    }
  }
  function translateSurfaceNode(node: Text, translator: (value: string) => string) {
    // Prefer the shared control pass when it already owns this node.
    if (textChanges.has(node)) return;
    const current = node.data;
    const previous = surfaceChanges.get(node);
    const original = previous?.translated === current ? previous.original : current;
    const translated = translator(original);
    if (translated === original) {
      surfaceChanges.delete(node);
      if (current !== original) node.data = original;
      return;
    }
    surfaceChanges.set(node, { original, translated });
    if (current !== translated) node.data = translated;
  }
  function walkSurface(node: Node, translator: (value: string) => string) {
    if (node instanceof Text) {
      if (!node.parentElement?.closest(EXCLUDED)) translateSurfaceNode(node, translator);
      return;
    }
    if (node instanceof Element && node.matches(EXCLUDED)) return;
    for (const child of Array.from(node.childNodes)) walkSurface(child, translator);
  }
  function refreshSurface() {
    const roots = Array.from(document.querySelectorAll(SURFACE_ROOTS));
    const covered = (node: Node) => node.isConnected && roots.some((root) => root.contains(node));
    for (const [node, change] of surfaceChanges) {
      if (!covered(node)) { restoreText(node, change); surfaceChanges.delete(node); }
    }
    for (const root of roots) {
      walkSurface(
        root,
        root.closest(USAGE_SURFACE) ? translateUsagePhrase : translateSurfacePhrase,
      );
    }
  }
  function toolBadgeLabelElements(badge: Element): Element[] {
    // ExpandableBadge (mt) -> headerRow -> disclosureButton -> [iconBadge, labelRow (nt)].
    // Never walk secondaryLabel or expanded detailWrapper.
    const headerRow = elementChildren(badge)[0];
    const disclosureButton = elementChildren(headerRow)[0];
    const labelRow = elementChildren(disclosureButton)[1];
    const labelChildren = elementChildren(labelRow);
    const primary = labelChildren[0];
    if (!primary) return [];
    const targets = [primary];
    const last = labelChildren.length >= 2 ? labelChildren[labelChildren.length - 1] : null;
    const shimmerChildren = elementChildren(last);
    // Web shimmer overlay wraps [shimmerLabel, secondaryOrSpacer] directly (0.18)
    // or inside nested Views under data-testid="label-shimmer" (0.19);
    // secondaryLabel is a leaf Text node with no element children.
    if (shimmerChildren.length >= 1) {
      let shimmerTarget = shimmerChildren[0];
      while (elementChildren(shimmerTarget).length > 0) {
        shimmerTarget = elementChildren(shimmerTarget)[0];
      }
      targets.push(shimmerTarget);
    }
    return targets;
  }
  function toolSheetTitleElement(closeButton: Element): Element | null {
    // SheetHeaderView -> headerRow -> [..., headerTitleGroup -> [titleText, ...], headerTrailing -> [..., closeButton]].
    const headerRow = closeButton.parentElement?.parentElement;
    const rowChildren = elementChildren(headerRow);
    const titleGroup = rowChildren.length >= 2 ? rowChildren[rowChildren.length - 2] : null;
    return elementChildren(titleGroup)[0] ?? null;
  }
  function translateFactsText(node: Text, provider?: string) {
    translateNodeWith(node, (original) => translateFactsLine(original, provider));
  }
  function walkFacts(node: Node, provider?: string) {
    if (node instanceof Text) {
      if (!node.parentElement?.closest(EXCLUDED)) translateFactsText(node, provider);
      return;
    }
    if (node instanceof Element && node.matches(EXCLUDED)) return;
    for (const child of Array.from(node.childNodes)) walkFacts(child, provider);
  }
  function translateAttributeWith(
    element: Element,
    attribute: string,
    translator: (value: string) => string,
  ) {
    const current = element.getAttribute(attribute);
    const changes = attributeChanges.get(element);
    const previous = changes?.get(attribute);
    const original = previous?.translated === current ? previous.original : current;
    const translated = original === null ? null : translator(original);
    if (translated === null || translated === original) {
      if (original !== null && current !== original) element.setAttribute(attribute, original);
      changes?.delete(attribute);
    } else {
      const updated = changes ?? new Map<string, Change>();
      updated.set(attribute, { original: original!, translated });
      attributeChanges.set(element, updated);
      if (current !== translated) element.setAttribute(attribute, translated);
    }
    if (attributeChanges.get(element)?.size === 0) attributeChanges.delete(element);
  }
  function translateAttributes(element: Element, context: TranslationContext) {
    for (const attribute of ATTRIBUTES) {
      translateAttributeWith(element, attribute, (original) => translatePhrase(original, context));
    }
  }
  function walkTextWith(node: Node, translator: (value: string) => string) {
    if (node instanceof Text) {
      if (!node.parentElement?.closest(EXCLUDED)) translateNodeWith(node, translator);
      return;
    }
    if (node instanceof Element && node.matches(EXCLUDED)) return;
    for (const child of Array.from(node.childNodes)) walkTextWith(child, translator);
  }
  function firstOptionText(node: Node): Text | null {
    if (node instanceof Text) {
      if (node.data.trim().length > 0 && !node.parentElement?.closest(QUESTION_OPTION_EXCLUDED)) {
        return node;
      }
      return null;
    }
    if (node instanceof Element && node.matches(QUESTION_OPTION_EXCLUDED)) return null;
    for (const child of Array.from(node.childNodes)) {
      const found = firstOptionText(child);
      if (found) return found;
    }
    return null;
  }
  function updateQuestionCard(card: Element) {
    for (const tab of Array.from(card.querySelectorAll('[data-testid^="question-form-question-nav-"]'))) {
      translateAttributeWith(tab, "aria-label", translateQuestionHeader);
      walkTextWith(tab, translateQuestionHeader);
    }
    for (const input of Array.from(card.querySelectorAll("input[placeholder],textarea[placeholder]"))) {
      translateAttributeWith(input, "placeholder", translateQuestionPlaceholder);
    }
    for (const option of Array.from(card.querySelectorAll('[role="radio"],[role="checkbox"]'))) {
      translateAttributeWith(option, "aria-label", translateQuestionOptionPrefix);
      const firstText = firstOptionText(option);
      if (firstText) translateNodeWith(firstText, translateQuestionOptionPrefix);
    }
    for (const dismiss of Array.from(card.querySelectorAll('[data-testid="question-form-dismiss"]'))) {
      translateAttributeWith(dismiss, "aria-label", translateQuestionAction);
      walkTextWith(dismiss, translateQuestionAction);
    }
  }
  function walk(node: Node, context: TranslationContext) {
    if (node instanceof Text) {
      if (!node.parentElement?.closest(EXCLUDED)) translateText(node, context);
      return;
    }
    if (node instanceof Element) {
      if (node.matches(EXCLUDED)) {
        // Translate the search placeholder, while keeping the user's typed value.
        if (SEARCH_INPUTS.has(node.getAttribute("data-testid") ?? "")
          || !!node.closest('[data-testid="agent-controls-select-search"]')) {
          translateAttributes(node, context);
        }
        return;
      }
      if (node.matches(SKIP_IN_WALK)) return;
      if (node.matches(CONTROLS)) context = contextOf(node);
      // Paseo 0.19's AgentSheetHome renders the thinking slider header as a sibling
      // of SteppedSlider[data-testid="agent-controls-thinking"] inside an unnamed card.
      if (!context.thinking && !node.getAttribute("data-testid")
        && elementChildren(node).some((child) => child.getAttribute("data-testid") === "agent-controls-thinking")) {
        context = { ...context, thinking: true };
      }
      translateAttributes(node, context);
    }
    for (const child of Array.from(node.childNodes)) walk(child, context);
  }
  function updateTooltips() {
    const live = new Set(Array.from(document.querySelectorAll(TOOLTIP)));
    const byId = new Map(Array.from(ownedTooltips.values(), (owner) => [owner.id, owner]));
    for (const tooltip of live) {
      const id = tooltip.getAttribute(TOOLTIP_OWNER);
      // Reanimated shallow-clones the tooltip and moves its children during
      // fade-out. The cloned attribute identifies the original tooltip even
      // after the pointer leaves and its trigger or text nodes are replaced.
      let owner = id === null ? undefined : byId.get(id);
      if (!owner && tooltipOwner) {
        owner = { id: String(++nextTooltipId), trigger: tooltipOwner, context: contextOf(tooltipOwner) };
        tooltip.setAttribute(TOOLTIP_OWNER, owner.id);
      }
      if (owner) {
        if (owner.trigger.isConnected) owner.context = contextOf(owner.trigger);
        ownedTooltips.set(tooltip, owner);
      }
    }
    for (const tooltip of ownedTooltips.keys()) {
      if (!live.has(tooltip)) {
        tooltip.removeAttribute(TOOLTIP_OWNER);
        ownedTooltips.delete(tooltip);
      }
    }
  }
  function clearTooltips() {
    for (const tooltip of [
      ...ownedTooltips.keys(), ...Array.from(document.querySelectorAll(`[${TOOLTIP_OWNER}]`)),
    ]) tooltip.removeAttribute(TOOLTIP_OWNER);
    ownedTooltips.clear();
  }
  function refresh() {
    // Preserve React-owned nodes and handlers, and avoid observing our own edits.
    observer.disconnect();
    try {
      if (!enabled) { restoreAll(); return; }
      if (menuOwner && !menuOwner.isConnected) menuOwner = null;
      if (tooltipOwner && !tooltipOwner.isConnected) tooltipOwner = null;
      for (const [menu, owner] of ownedMenus) {
        if (!menu.isConnected || !owner.isConnected) ownedMenus.delete(menu);
      }
      if (menuOwner && Date.now() - activatedAt < 1500) {
        for (const menu of Array.from(document.querySelectorAll(MENUS))) {
          if (!previousMenus.has(menu)) ownedMenus.set(menu, menuOwner);
        }
      }
      updateTooltips();
      const factsRoots = Array.from(document.querySelectorAll(FACTS));
      const factsSet = new Set(factsRoots);
      const toolLabelTargets: Element[] = [];
      for (const badge of Array.from(document.querySelectorAll(TOOL_BADGE))) {
        toolLabelTargets.push(...toolBadgeLabelElements(badge));
      }
      for (const closeButton of Array.from(document.querySelectorAll(TOOL_SHEET_CLOSE))) {
        const title = toolSheetTitleElement(closeButton);
        if (title) toolLabelTargets.push(title);
      }
      const toolGroupTargets: Element[] = [];
      for (const group of Array.from(document.querySelectorAll(TOOL_GROUP))) {
        toolGroupTargets.push(...toolBadgeLabelElements(group));
      }
      for (const summary of Array.from(document.querySelectorAll(TOOL_GROUP_SUMMARY))) {
        toolGroupTargets.push(summary);
      }
      const toolLabelSet = new Set(toolLabelTargets);
      const toolGroupSet = new Set(toolGroupTargets);
      const questionCards = Array.from(document.querySelectorAll(QUESTION_CARD));
      const questionCardSet = new Set(questionCards);
      const roots = [
        ...Array.from(document.querySelectorAll(`${CONTROLS},${FOLDED_THINKING}`)),
        ...factsRoots,
        ...toolLabelTargets,
        ...toolGroupTargets,
        ...questionCards,
        ...ownedMenus.keys(),
        ...ownedTooltips.keys(),
      ];
      const covered = (node: Node) => node.isConnected && roots.some((root) => root.contains(node));
      for (const [node, change] of textChanges) {
        if (!covered(node)) { restoreText(node, change); textChanges.delete(node); }
      }
      for (const [element, changes] of attributeChanges) {
        if (!covered(element)) {
          restoreAttributes(element, changes);
          attributeChanges.delete(element);
        }
      }
      for (const root of roots) {
        if (factsSet.has(root)) {
          walkFacts(root, factsProviderOf(root));
          continue;
        }
        if (toolLabelSet.has(root)) {
          translateDirectText(root, translateToolLabel);
          continue;
        }
        if (toolGroupSet.has(root)) {
          translateDirectText(root, translateToolGroupSummary);
          continue;
        }
        if (questionCardSet.has(root)) {
          updateQuestionCard(root);
          continue;
        }
        const tooltipOwnership = ownedTooltips.get(root);
        const context = tooltipOwnership?.context
          ?? contextOf(ownedMenus.get(root) ?? root);
        walk(root, context);
      }
      refreshSurface();
      updateSpeedIcons();
    } finally {
      if (!disposed) observe();
    }
  }
  function activate(event: BrowserEvent) {
    if (!enabled) return;
    const element = elementOf(event.target);
    const control = controlsOf(element);
    if (control) {
      menuOwner = control;
      activatedAt = Date.now();
      previousMenus = new Set(Array.from(document.querySelectorAll(MENUS)));
      tooltipOwner = control;
    } else if (element && Array.from(ownedMenus.keys()).some((menu) => menu.contains(element))) {
      activatedAt = Date.now();
      previousMenus = new Set(Array.from(document.querySelectorAll(MENUS)));
    } else {
      menuOwner = null;
      // A backdrop receives pointerdown before click dismisses the menu.
      // Keep translated text through its exit animation, until it is detached.
    }
    schedule();
  }
  function onKey(event: BrowserEvent) {
    if (event.key === "Escape") {
      menuOwner = null;
      schedule();
    } else if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(event.key ?? "")
      && controlsOf(event.target)) activate(event);
  }
  function onHover(event: BrowserEvent) {
    const owner = controlsOf(event.target);
    if (owner !== tooltipOwner) { tooltipOwner = owner; schedule(); }
  }
  const events: readonly [string, (event: BrowserEvent) => void][] = [
    ["pointerdown", activate], ["keydown", onKey],
    ["pointerover", onHover], ["focusin", onHover],
  ];
  for (const [name, handler] of events) document.addEventListener(name, handler, true);
  function dispose() {
    if (disposed) return;
    disposed = true;
    observer.disconnect();
    for (const [name, handler] of events) document.removeEventListener(name, handler, true);
    restoreAll();
    listeners.clear();
    ownedMenus.clear();
    clearTooltips();
    if (Reflect.get(document, OWNER) === dispose) Reflect.deleteProperty(document, OWNER);
  }
  Reflect.set(document, OWNER, dispose);
  refresh();
  return {
    supported: true,
    refresh: schedule,
    getEnabled: () => enabled,
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    setEnabled(value) {
      if (disposed || enabled === value) return;
      enabled = value;
      try { localStorage.setItem(STORAGE, String(value)); } catch { /* Session-only setting. */ }
      menuOwner = null;
      tooltipOwner = null;
      ownedMenus.clear();
      clearTooltips();
      refresh();
      for (const listener of listeners) listener();
    },
    dispose,
  };
}
