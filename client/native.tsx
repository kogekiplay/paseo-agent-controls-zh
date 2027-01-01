import React, {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useState,
  useSyncExternalStore,
  type ComponentType,
  type ReactNode,
} from "react";
import JsxRuntime from "react/jsx-runtime";
import { Text, View, useWindowDimensions, type LayoutChangeEvent } from "react-native";
import {
  translateFactsLine,
  translatePhrase,
  translateQuestionAction,
  translateQuestionHeader,
  translateQuestionOptionPrefix,
  translateQuestionPlaceholder,
  translateToolGroupSummary,
  translateToolLabel,
  type TranslationContext,
} from "../shared/translations";
import { BOLT_SIZE, BOLT_OFFSET } from "../shared/speed-icon";
import {
  INFINITY_ICON_DATA,
  INFINITY_ICON_NODE,
  isPersistentThinkingLabel,
  isPersistentThinkingValue,
} from "../shared/thinking-icon";
import type { TranslationController } from "./web";

type Props = Record<string, unknown>;
type Factory = (...args: unknown[]) => unknown;
type Scope = TranslationContext & {
  kind: "controls" | "thinking" | "mode" | "speed" | "feature" | "question" | "none";
  surface?: "toolbar" | "sheet";
  foldedModel?: boolean;
  persistentIcon?: boolean;
};
type Module = Record<PropertyKey, unknown>;
const ScopeContext = createContext<Scope>({ kind: "none" });
const OWNER = Symbol.for("paseo.agent-controls-zh.native.cleanup");
const THINKING = new Set(["agent-thinking-selector", "agent-controls-thinking"]);
const SPEED_MENU_MIN_WIDTH = 160;
const CONTROL_TEXT = ["label", "value", "accessibilityLabel", "title", "placeholder", "searchPlaceholder", "tooltip"] as const;
const NONE: Scope = { kind: "none" };
const PERSISTENT_SCOPE: Scope = { kind: "thinking", thinking: true, persistentIcon: true };

function record(value: unknown): value is Props {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function moduleWith(value: unknown, key: string): Module | null {
  const seen = new Set<unknown>();
  while (record(value) && !seen.has(value)) {
    seen.add(value);
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor?.writable && typeof descriptor.value === "function") return value;
    value = value.default;
  }
  return null;
}
/** 0.23's AgentSettingsDrawer receives every sheet control in one nested object. */
function sheetControls(props: Props): Props | null {
  const controls = props.controls;
  return record(controls) && Array.isArray(controls.thinkingItems) && Array.isArray(controls.featureItems)
    ? controls : null;
}
function providerOf(props: Props): string | undefined {
  return typeof props.provider === "string" ? props.provider
    : typeof props.selectedProvider === "string" ? props.selectedProvider : undefined;
}
function isFoldedModel(props: Props): boolean {
  // 0.23's CompactModelSheetShell renders its sheet through a callback and no
  // longer receives the model list or its onSelect handler.
  return "thinkingLabel" in props && (typeof props.renderSheet === "function"
    || (Array.isArray(props.providers) && typeof props.onSelect === "function"));
}
const SUBAGENT_FACTS_PREFIX = "subagents-track-row-facts-";
function isFoldedModelLabel(props: Props): boolean {
  return props.testID === "combined-model-selector-model-label" && typeof props.text === "string";
}
function isFactsLine(props: Props): boolean {
  return typeof props.testID === "string"
    && (props.testID === "agent-pane-subtitle" || props.testID.startsWith(SUBAGENT_FACTS_PREFIX))
    && typeof props.children === "string";
}
function isToolBadge(props: Props): boolean {
  return props.testID === "tool-call-badge" && typeof props.label === "string";
}
function isToolGroupBadge(props: Props): boolean {
  return (props.testID === "tool-call-group" || props.testID === "turn-summary")
    && typeof props.label === "string";
}
function isToolSheetHeader(props: Props): boolean {
  return props.closeTestID === "tool-call-sheet-close"
    && record(props.header) && typeof props.header.title === "string";
}
function isToolGroupSheetHeader(props: Props): boolean {
  return props.closeTestID === "tool-call-group-sheet-close"
    && record(props.header) && typeof props.header.title === "string";
}
function isQuestionCard(props: Props): boolean {
  return props.testID === "question-form-card";
}
function isQuestionNavTab(props: Props): boolean {
  return typeof props.testID === "string" && props.testID.startsWith("question-form-question-nav-");
}
function isQuestionNavItem(props: Props): boolean {
  return typeof props.index === "number" && typeof props.total === "number"
    && typeof props.header === "string" && typeof props.onSelect === "function";
}
function isQuestionOption(props: Props): boolean {
  return typeof props.qIndex === "number" && typeof props.optIndex === "number"
    && record(props.option) && typeof props.option.label === "string"
    && typeof props.onToggle === "function";
}
function isQuestionInput(props: Props): boolean {
  if (typeof props.placeholder !== "string") return false;
  if (typeof props.qIndex === "number" && typeof props.onChange === "function") return true;
  return typeof props.onChangeText === "function"
    && translateQuestionPlaceholder(props.placeholder) !== props.placeholder;
}
function isQuestionDismiss(props: Props): boolean {
  return props.testID === "question-form-dismiss";
}
function isBrainIconElement(props: Props): boolean {
  if (record(props.icon) && props.icon.name === "brain" && Array.isArray(props.icon.node)) return true;
  return Array.isArray(props.iconNode) && props.iconNode.length > 1;
}
function translateElementText(node: unknown, translator: (value: string) => string): unknown {
  if (typeof node === "string") return translator(node);
  if (Array.isArray(node)) {
    let changed = false;
    const next = node.map((child) => {
      const translated = translateElementText(child, translator);
      if (translated !== child) changed = true;
      return translated;
    });
    return changed ? next : node;
  }
  if (React.isValidElement(node) && record(node.props) && "children" in node.props) {
    const translated = translateElementText(node.props.children, translator);
    if (translated !== node.props.children) {
      return React.cloneElement(node as React.ReactElement<Props>, undefined, translated as ReactNode);
    }
  }
  return node;
}
function isAgentHost(props: Props): boolean {
  return typeof props.serverId === "string"
    && typeof props.agentId === "string" && props.agentId.length > 0;
}
function groupKind(props: Props): Scope["kind"] | null {
  if (Array.isArray(props.modeOptions) && typeof props.onSelectMode === "function") return "mode";
  if (Array.isArray(props.modelSelectorProviders)
    && ("thinkingOptions" in props || "comboboxThinkingOptions" in props
      || Array.isArray(props.thinkingItems))) return "controls";
  if (isFoldedModel(props) || sheetControls(props)) return "controls";
  return null;
}
function isDesktopToolbar(props: Props): boolean {
  if (!record(props.presentation)) return false;
  // 0.16 builds ComposerControlItem arrays before rendering the toolbar.
  if (Array.isArray(props.thinkingItems) && Array.isArray(props.featureItems)
    && record(props.glyphs)) return true;
  return Array.isArray(props.comboboxThinkingOptions)
    && record(props.thinkingAnchorRef) && typeof props.canSelectThinking === "boolean"
    && typeof props.glyphSize === "number";
}
function needsTabletProbe(props: Props): boolean {
  if (!isDesktopToolbar(props)) return false;
  const presentation = props.presentation as Props;
  return !presentation.showThinkingLabel && Boolean(presentation.showModeLabel)
    && !presentation.foldControls && Boolean(presentation.aggregateFeatures);
}
function tabletPresentation(props: Props, width: number, fontScale: number): unknown {
  const presentation = props.presentation;
  const items = Array.isArray(props.thinkingItems) ? props.thinkingItems.filter(record) : null;
  const thinking = items?.find((item) => item.testID === "agent-thinking-selector"
    && item.type === "select");
  const canSelectThinking = items ? Boolean(thinking) : props.canSelectThinking;
  if (!record(presentation) || !needsTabletProbe(props) || !canSelectThinking || width <= 0) return presentation;
  const scale = Number.isFinite(fontScale) ? Math.max(1, fontScale) : 1;
  // Conservative text budget at the host's base font size. Use local toolbar
  // width rather than device width: a tablet can have a sidebar or split pane.
  const labelWidth = (label: unknown) => Array.from(typeof label === "string" ? label : "")
    .reduce((sum, char) => sum + (char.codePointAt(0)! > 0xff ? 17 : 9), 0) * scale;
  const widths: number[] = [];
  if (props.canSelectProvider) widths.push(44 + labelWidth(props.displayProvider));
  if (props.canSelectModel !== false) widths.push(44 + (items ? 56 : 28) * scale);
  const choices = thinking && Array.isArray(thinking.choices) ? thinking.choices.filter(record) : [];
  const selectedThinking = choices.find((choice) => choice.value === thinking?.value);
  widths.push(44 + labelWidth(items
    ? selectedThinking?.label ?? thinking?.valueLabel ?? thinking?.title : props.displayThinking));
  if (record(props.modeControl)) {
    const control = props.modeControl;
    const modes = Array.isArray(control.modeOptions) ? control.modeOptions.filter(record) : [];
    const selected = modes.find((option) => option.id === control.selectedModeId) ?? modes[0];
    widths.push(44 + labelWidth(selected?.label ?? "权限模式"));
  }
  if (items ? (Array.isArray(props.featureItems) && props.featureItems.length > 0) || props.hasPluginItems
    : Array.isArray(props.features) && props.features.length > 0) widths.push(items ? 36 : 28);
  const required = widths.reduce((sum, value) => sum + value, 0) + (widths.length - 1) * 4 + 12;
  return width >= required ? { ...presentation, showThinkingLabel: true } : presentation;
}
function controlKind(props: Props): Scope["kind"] | null {
  if (typeof props.testID !== "string") return null;
  if (THINKING.has(props.testID)) return "thinking";
  if (props.testID === "mode-control") return "mode";
  if (props.testID === "agent-feature-service_tier") return "speed";
  if (props.testID.startsWith("agent-feature-")) return "feature";
  return null;
}
function isMenu(props: Props): boolean {
  return Array.isArray(props.options) && record(props.anchorRef)
    && typeof props.onSelect === "function" && typeof props.onOpenChange === "function";
}
function scoped(kind: Scope["kind"], provider?: string): Scope {
  return { kind, provider, thinking: kind === "thinking" };
}
function text(value: unknown, scope: TranslationContext): unknown {
  return typeof value === "string" ? translatePhrase(value, scope) : value;
}
function options(
  value: unknown, scope: TranslationContext, idKey = "id",
  labelOf: (option: Props) => unknown = (option) => option.label,
): unknown {
  if (!Array.isArray(value)) return value;
  let changed = false;
  const result = value.map((option: unknown) => {
    if (!record(option) || typeof option[idKey] !== "string") return option;
    const original = labelOf(option);
    const label = text(original, scope);
    if (label === original) return option;
    changed = true;
    return { ...option, label };
  });
  return changed ? result : value;
}
/** Mirrors Paseo's formatAgentModeLabel, which displays the ID of an unlabelled mode. */
function modeLabel(option: Props): unknown {
  if (option.label != null || typeof option.id !== "string") return option.label;
  const words = option.id.replace(/[_-]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .replace(/\s+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1).toLowerCase();
}
function feature(value: unknown, scope: TranslationContext): unknown {
  if (!record(value) || typeof value.id !== "string" || typeof value.type !== "string") return value;
  const label = text(value.label, scope);
  const tooltip = text(value.tooltip, scope);
  const translatedOptions = options(value.options, scope);
  return label === value.label && tooltip === value.tooltip && translatedOptions === value.options
    ? value : { ...value, label, tooltip, ...(value.options ? { options: translatedOptions } : {}) };
}
function mode(value: unknown, provider?: string): unknown {
  if (!record(value) || !Array.isArray(value.modeOptions)) return value;
  return { ...value, modeOptions: options(value.modeOptions, { provider }, "id", modeLabel) };
}
type SpeedIconProps = { size?: number; color?: string; strokeWidth?: number; fill?: string };
type SpeedIcon = ComponentType<SpeedIconProps>;
type RenderOptionFn = (...args: unknown[]) => unknown;
const doubleBoltIcons = new WeakMap<SpeedIcon, SpeedIcon>();

function doubleBoltIcon(Icon: SpeedIcon): SpeedIcon {
  const existing = doubleBoltIcons.get(Icon);
  if (existing) return existing;
  function DoubleBolt({ size = BOLT_SIZE, ...props }: SpeedIconProps) {
    const offset = size * BOLT_OFFSET / BOLT_SIZE;
    return (
      <View accessible={false} pointerEvents="none" style={{ width: size + offset, height: size, flexShrink: 0 }}>
        <View style={{ position: "absolute", left: offset, top: 0 }}><Icon {...props} size={size} /></View>
        <View style={{ position: "absolute", left: 0, top: 0 }}>
          <Icon {...props} size={size} fill={props.color ?? "currentColor"} />
        </View>
      </View>
    );
  }
  doubleBoltIcons.set(Icon, DoubleBolt);
  doubleBoltIcons.set(DoubleBolt, DoubleBolt);
  return DoubleBolt;
}
function persistentIconWrapper(create: Factory) {
  const iconCache = new WeakMap<object, ComponentType<Props>>();
  const renderOptionCache = new WeakMap<RenderOptionFn, RenderOptionFn>();

  function persistentIcon(Icon: ComponentType<Props>): ComponentType<Props> {
    const key = Icon as unknown as object;
    const existing = iconCache.get(key);
    if (existing) return existing;
    const PersistentThinkingIcon = forwardRef<unknown, Props>(function PersistentThinkingIcon(props, ref) {
      return create(
        ScopeContext.Provider,
        { value: PERSISTENT_SCOPE },
        create(Icon, ref != null ? { ...props, ref } : props),
      ) as ReactNode;
    }) as unknown as ComponentType<Props>;
    iconCache.set(key, PersistentThinkingIcon);
    iconCache.set(PersistentThinkingIcon as unknown as object, PersistentThinkingIcon);
    return PersistentThinkingIcon;
  }

  function wrapThinkingRenderOption(renderOption: RenderOptionFn): RenderOptionFn {
    const existing = renderOptionCache.get(renderOption);
    if (existing) return existing;
    const wrapped: RenderOptionFn = (arg: unknown, ...rest: unknown[]) => {
      const rendered = renderOption(arg, ...rest);
      if (!record(arg) || !record(arg.option)) return rendered;
      const option = arg.option;
      if (!isPersistentThinkingValue(option.id)
        && !isPersistentThinkingValue(option.value)
        && !isPersistentThinkingLabel(option.label)) return rendered;
      return create(ScopeContext.Provider, { value: PERSISTENT_SCOPE }, rendered);
    };
    renderOptionCache.set(renderOption, wrapped);
    renderOptionCache.set(wrapped, wrapped);
    return wrapped;
  }

  return { persistentIcon, wrapThinkingRenderOption };
}
type PersistentIconHelpers = ReturnType<typeof persistentIconWrapper>;
function composerItem(value: unknown, helpers: PersistentIconHelpers, provider?: string): unknown {
  if (!record(value) || !["select", "toggle", "action"].includes(String(value.type))) return value;
  const kind = controlKind(value);
  if (!kind) return value;
  const scope = scoped(kind, provider);
  const ultrafast = kind === "speed" && value.type === "select" && value.value === "ultrafast";
  const persistent = kind === "thinking" && value.type === "select" && isPersistentThinkingValue(value.value);
  return {
    ...displayProps(value, scope),
    tooltip: text(value.tooltip, scope),
    ...(ultrafast && (typeof value.icon === "function" || record(value.icon))
      ? { icon: doubleBoltIcon(value.icon as SpeedIcon) } : {}),
    ...(persistent && (typeof value.icon === "function" || record(value.icon))
      ? { icon: helpers.persistentIcon(value.icon as ComponentType<Props>) } : {}),
    ...(value.type === "select" ? {
      // `value` is an option ID in 0.16, never display text.
      value: value.value,
      valueLabel: text(value.valueLabel, scope),
      choices: options(value.choices, scope, "value"),
      ...(kind === "thinking" && typeof value.renderOption === "function"
        ? { renderOption: helpers.wrapThinkingRenderOption(value.renderOption as RenderOptionFn) } : {}),
    } : {}),
  };
}
function optionControls(value: unknown, scope: TranslationContext): unknown {
  if (!record(value) || !Array.isArray(value.controls)) return value;
  return { ...value, controls: value.controls.map((control: unknown) => {
    if (!record(control) || typeof control.key !== "string") return control;
    return {
      ...control, label: text(control.label, scope), tooltip: text(control.tooltip, scope),
      ...(control.type === "select" ? { choices: options(control.choices, scope, "value") } : {}),
    };
  }) };
}
function groupProps(props: Props, scope: Scope, helpers: PersistentIconHelpers): Props {
  const thinking = { provider: scope.provider, thinking: true };
  const result: Props = { ...props };
  for (const key of ["thinkingOptions", "comboboxThinkingOptions"]) {
    if (key in props) result[key] = options(props[key], thinking);
  }
  for (const key of ["displayThinking", "thinkingLabel"]) {
    if (key in props) result[key] = text(props[key], thinking);
  }
  if (Array.isArray(props.features)) {
    result.features = props.features.map((item: unknown) => feature(item, scope));
  }
  for (const key of ["thinkingItems", "featureItems"]) {
    if (Array.isArray(props[key])) {
      result[key] = props[key].map((item) => composerItem(item, helpers, scope.provider));
    }
  }
  if ("optionControls" in props) result.optionControls = optionControls(props.optionControls, scope);
  if ("modeOptions" in props) result.modeOptions = options(props.modeOptions, scope, "id", modeLabel);
  if ("modeControl" in props) result.modeControl = mode(props.modeControl, scope.provider);
  // The drawer's pages mount in a portal that does not carry ScopeContext, so
  // translate their labels here, while the provider is still known.
  const controls = sheetControls(props);
  if (controls) result.controls = groupProps(controls, scope, helpers);
  return result;
}
function displayProps(props: Props, scope: Scope, control = false): Props {
  const result = { ...props };
  for (const key of CONTROL_TEXT) {
    if (key in props) result[key] = text(props[key], scope);
  }
  // AgentControlTrigger passes its style down to ComboboxTrigger/Pressable.
  // Keep the short effort and permission labels readable beside a long routed
  // model name. Paseo's model container remains shrinkable, and its density
  // logic still owns icon-only controls on narrow screens. Sheet rows keep the
  // host's width rules. Preserve callback styles and all interaction states.
  if (control && scope.surface === "toolbar" && (scope.kind === "thinking" || scope.kind === "mode")
    && "style" in props) {
    const original = props.style;
    const reserve = { flexShrink: 0 };
    result.style = typeof original === "function"
      ? (...args: unknown[]) => [Reflect.apply(original, undefined, args), reserve]
      : [original, reserve];
  }
  return result;
}
function header(value: unknown, scope: Scope): unknown {
  if (!record(value)) return text(value, scope);
  return {
    ...value,
    title: text(value.title, scope),
    ...(record(value.search) ? { search: {
      ...value.search, placeholder: text(value.search.placeholder, scope),
    } } : {}),
  };
}

/**
 * Paseo 0.15.4 and 0.16 expose host React modules to client plugins, including their
 * underlying CommonJS module in `default`. Intercept element construction only;
 * never modify React internals, original props, option IDs or callbacks.
 */
export function installNative(
  providerForAgent: (agentId: string) => string | undefined = () => undefined,
): TranslationController {
  const resolvedJsx = moduleWith(JsxRuntime, "jsx");
  const resolvedReact = moduleWith(React, "createElement");
  if (!resolvedJsx || !resolvedReact || !moduleWith(resolvedJsx, "jsxs")) {
    return {
      supported: false, getEnabled: () => false, subscribe: () => () => {},
      setEnabled: () => {}, refresh: () => {}, dispose: () => {},
    };
  }
  const jsxModule: Module = resolvedJsx;
  const reactModule: Module = resolvedReact;
  const previous: unknown = Reflect.get(jsxModule, OWNER);
  if (typeof previous === "function") previous();
  let enabled = true;
  let disposed = false;
  let revision = 0;
  const listeners = new Set<() => void>();
  const anchors = new WeakMap<object, Scope>();
  const wrappers = new Map<unknown, ComponentType<Props>>();
  const originals = new Map<string, Factory>([
    ["jsx", jsxModule.jsx as Factory],
    ["jsxs", jsxModule.jsxs as Factory],
    ["createElement", reactModule.createElement as Factory],
  ]);
  const create = originals.get("createElement")!;
  const persistentHelpers = persistentIconWrapper(create);
  const subscribe = (listener: () => void) => {
    if (disposed) return () => {};
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  };
  const getEnabled = () => enabled && !disposed;
  const getSnapshot = () => (enabled && !disposed ? revision + 1 : 0);
  const notify = () => { for (const listener of Array.from(listeners)) listener(); };

  function NativeToolbar({ originalType, elementProps, active }: {
    originalType: unknown; elementProps: Props; active: boolean;
  }): ReactNode {
    const [width, setWidth] = useState(0);
    const { fontScale } = useWindowDimensions();
    const onLayout = useCallback((event: LayoutChangeEvent) => {
      const next = event.nativeEvent.layout.width;
      if (Number.isFinite(next) && next > 0) {
        setWidth((previous) => Math.abs(previous - next) >= 1 ? next : previous);
      }
    }, []);
    const presentation = active ? tabletPresentation(elementProps, width, fontScale) : elementProps.presentation;
    const revealThinking = presentation !== elementProps.presentation
      && record(presentation) && presentation.showThinkingLabel;
    const measured = active ? {
      ...elementProps, presentation,
      ...(revealThinking && Array.isArray(elementProps.thinkingItems) ? {
        thinkingItems: elementProps.thinkingItems.map((item) => record(item)
          && item.testID === "agent-thinking-selector" && item.type === "select"
          ? { ...item, iconOnly: false } : item),
      } : {}),
    } : elementProps;
    // A zero-height absolute probe measures the existing flex container without
    // introducing another row around its controls or consuming toolbar width.
    const probe = create(View, {
      testID: "agent-controls-zh-toolbar-measure", pointerEvents: "none", accessible: false,
      importantForAccessibility: "no-hide-descendants",
      style: { position: "absolute", left: 0, right: 0, top: 0, height: 0 }, onLayout,
    });
    return create(React.Fragment, null, probe, create(originalType, measured)) as ReactNode;
  }

  function component(originalType: unknown): ComponentType<Props> {
    const cached = wrappers.get(originalType);
    if (cached) return cached;
    function TranslatedAgentControl(props: Props): ReactNode {
      const active = useSyncExternalStore(subscribe, getSnapshot, getSnapshot) > 0;
      const inherited = useContext(ScopeContext);
      const group = groupKind(props);
      const control = controlKind(props);
      const resolvedProvider = providerOf(props)
        ?? (typeof props.agentId === "string" && props.agentId.length > 0
          ? providerForAgent(props.agentId)
          : undefined)
        ?? inherited.provider;
      let scope = group ? scoped(group, resolvedProvider) : inherited;
      if (group && isFoldedModel(props)) scope.foldedModel = true;
      let translated = props;
      if (group) {
        if (active) translated = groupProps(props, scope, persistentHelpers);
      } else if (control) {
        scope = scoped(control, resolvedProvider);
        scope.surface = props.surface === "toolbar" || props.surface === "sheet"
          ? props.surface : inherited.surface;
        if (record(props.ref)) anchors.set(props.ref, scope);
        if (active) {
          translated = displayProps(props, scope, true);
          // SteppedSlider and SegmentedControl share the item's testID, but their
          // `value` is the selected choice ID, never display text.
          if (Array.isArray(props.options) && "value" in props) translated.value = props.value;
          if (control === "thinking" && isPersistentThinkingLabel(props.value)) {
            scope = { ...scope, persistentIcon: true };
            if (typeof props.icon === "function" || record(props.icon)) {
              translated = { ...translated, icon: persistentHelpers.persistentIcon(props.icon as ComponentType<Props>) };
            }
          }
        }
      } else if (isMenu(props)) {
        const owner = anchors.get(props.anchorRef as object);
        // Model browsers also use Combobox. Only registered Agent controls own a
        // translated menu; the remaining menu tree gets an explicit empty scope.
        // TooltipTrigger(asChild) wraps the trigger ref in a callback, so fall
        // back to the inherited provider when the trigger could not update it.
        scope = owner
          ? { ...owner, provider: owner.provider ?? inherited.provider, persistentIcon: false }
          : NONE;
        if (active && owner) {
          translated = {
            ...displayProps(props, scope),
            // Combobox `value` is the selected option ID, never display text.
            ...("value" in props ? { value: props.value } : {}),
            options: options(props.options, scope),
            header: header(props.header, scope),
            ...(owner.kind === "thinking" && typeof props.renderOption === "function"
              ? { renderOption: persistentHelpers.wrapThinkingRenderOption(props.renderOption as RenderOptionFn) }
              : {}),
          };
          if (owner.kind === "speed") {
            const hostMinWidth = typeof props.desktopMinWidth === "number" ? props.desktopMinWidth : 0;
            translated.desktopMinWidth = Math.max(SPEED_MENU_MIN_WIDTH, hostMinWidth);
          }
        }
      } else if (isBrainIconElement(props)) {
        if (active && inherited.persistentIcon) {
          if (record(props.icon) && props.icon.name === "brain" && Array.isArray(props.icon.node)) {
            translated = { ...props, icon: INFINITY_ICON_DATA };
          } else if (Array.isArray(props.iconNode)) {
            translated = { ...props, iconNode: INFINITY_ICON_NODE };
          }
        }
      } else if (isFactsLine(props)) {
        if (active) {
          const testID = props.testID as string;
          const subagentId = testID.startsWith(SUBAGENT_FACTS_PREFIX)
            ? testID.slice(SUBAGENT_FACTS_PREFIX.length)
            : "";
          const provider = (subagentId ? providerForAgent(subagentId) : undefined)
            ?? resolvedProvider;
          const next = translateFactsLine(props.children as string, provider);
          if (next !== props.children) translated = { ...props, children: next };
        }
      } else if (isToolBadge(props)) {
        if (active) {
          const next = translateToolLabel(props.label as string);
          if (next !== props.label) translated = { ...props, label: next };
        }
      } else if (isToolGroupBadge(props)) {
        if (active) {
          const next = translateToolGroupSummary(props.label as string);
          if (next !== props.label) translated = { ...props, label: next };
        }
      } else if (isToolSheetHeader(props)) {
        if (active) {
          const headerProps = props.header as Props;
          const next = translateToolLabel(headerProps.title as string);
          if (next !== headerProps.title) {
            translated = { ...props, header: { ...headerProps, title: next } };
          }
        }
      } else if (isToolGroupSheetHeader(props)) {
        if (active) {
          const headerProps = props.header as Props;
          const next = translateToolGroupSummary(headerProps.title as string);
          if (next !== headerProps.title) {
            translated = { ...props, header: { ...headerProps, title: next } };
          }
        }
      } else if (isQuestionCard(props)) {
        scope = { kind: "question", provider: resolvedProvider };
      } else if (inherited.kind === "question" && isQuestionNavItem(props)) {
        if (active) {
          const next = translateQuestionHeader(props.header as string);
          if (next !== props.header) translated = { ...props, header: next };
        }
      } else if (isQuestionNavTab(props)) {
        if (active) {
          const nextA11y = typeof props.accessibilityLabel === "string"
            ? translateQuestionHeader(props.accessibilityLabel) : props.accessibilityLabel;
          const nextChildren = "children" in props
            ? translateElementText(props.children, translateQuestionHeader) : props.children;
          if (nextA11y !== props.accessibilityLabel || nextChildren !== props.children) {
            translated = { ...props, accessibilityLabel: nextA11y, children: nextChildren };
          }
        }
      } else if (inherited.kind === "question" && isQuestionOption(props)) {
        if (active) {
          const optionProps = props.option as Props;
          const next = translateQuestionOptionPrefix(optionProps.label as string);
          if (next !== optionProps.label) {
            translated = { ...props, option: { ...optionProps, label: next } };
          }
        }
      } else if (inherited.kind === "question" && isQuestionInput(props)) {
        if (active) {
          const next = translateQuestionPlaceholder(props.placeholder as string);
          if (next !== props.placeholder) translated = { ...props, placeholder: next };
        }
      } else if (isQuestionDismiss(props)) {
        if (active) {
          const nextA11y = typeof props.accessibilityLabel === "string"
            ? translateQuestionAction(props.accessibilityLabel) : props.accessibilityLabel;
          const nextChildren = "children" in props
            ? translateElementText(props.children, translateQuestionAction) : props.children;
          if (nextA11y !== props.accessibilityLabel || nextChildren !== props.children) {
            translated = { ...props, accessibilityLabel: nextA11y, children: nextChildren };
          }
        }
      } else if (isAgentHost(props)) {
        if (active) {
          const hostProvider = providerForAgent(props.agentId as string);
          if (hostProvider && hostProvider !== inherited.provider) {
            scope = { ...inherited, provider: hostProvider };
          }
        }
      }
      // 0.16's TailEllipsisText drops an entire trailing word when it cannot
      // fit, wasting a large part of a phone's model slot for routed names.
      // The native Text uses the same row/font budget and clips at the last
      // fitting glyph. Keep the exact model string and the surrounding trigger.
      const { text: modelText, widthScope: _widthScope, ...labelProps } = props;
      const element = active && inherited.foldedModel && isFoldedModelLabel(props)
        ? create(Text, { ...labelProps, numberOfLines: 1, ellipsizeMode: "tail" }, modelText)
        : group === "controls" && needsTabletProbe(props)
        ? create(NativeToolbar, { originalType, elementProps: translated, active })
        : create(originalType, translated);
      return create(ScopeContext.Provider, { value: scope }, element) as ReactNode;
    }
    TranslatedAgentControl.displayName = "AgentControlsChinese";
    wrappers.set(originalType, TranslatedAgentControl);
    return TranslatedAgentControl;
  }

  function intercept(original: Factory): Factory {
    return function (...args: unknown[]) {
      if (!disposed) {
        const [type, props] = args;
        if (record(props)) {
          const control = controlKind(props);
          // Register ownership while the parent constructs its sibling elements.
          // The control wrapper supplies the provider before the menu renders.
          if (control && record(props.ref) && !anchors.has(props.ref)) {
            anchors.set(props.ref, scoped(control));
          }
          if (groupKind(props) || control || isAgentHost(props)
            || isFoldedModelLabel(props) || isFactsLine(props)
            || isBrainIconElement(props)
            || isToolBadge(props) || isToolGroupBadge(props)
            || isToolSheetHeader(props) || isToolGroupSheetHeader(props)
            || isQuestionCard(props) || isQuestionNavTab(props) || isQuestionNavItem(props)
            || isQuestionOption(props) || isQuestionInput(props) || isQuestionDismiss(props)
            || (isMenu(props) && anchors.has(props.anchorRef as object))) args[0] = component(type);
        }
      }
      return Reflect.apply(original, undefined, args);
    };
  }
  const hooks = new Map<string, Factory>();
  for (const [name, original] of originals) {
    const target = name === "createElement" ? reactModule : jsxModule;
    const hook = intercept(original);
    if (!Reflect.set(target, name, hook)) {
      for (const [installed, fn] of hooks) {
        const module = installed === "createElement" ? reactModule : jsxModule;
        if (module[installed] === fn) Reflect.set(module, installed, originals.get(installed));
      }
      return {
        supported: false, getEnabled: () => false, subscribe: () => () => {},
        setEnabled: () => {}, refresh: () => {}, dispose: () => {},
      };
    }
    hooks.set(name, hook);
  }
  function dispose() {
    if (disposed) return;
    enabled = false;
    disposed = true;
    revision += 1;
    notify();
    listeners.clear();
    for (const [name, hook] of hooks) {
      const module = name === "createElement" ? reactModule : jsxModule;
      if (module[name] === hook) Reflect.set(module, name, originals.get(name));
    }
    wrappers.clear();
    if (Reflect.get(jsxModule, OWNER) === dispose) Reflect.deleteProperty(jsxModule, OWNER);
  }
  Reflect.set(jsxModule, OWNER, dispose);
  return {
    supported: true, getEnabled, subscribe,
    setEnabled(value) {
      if (disposed || enabled === value) return;
      enabled = value;
      revision += 1;
      notify();
    },
    refresh() {
      if (disposed) return;
      revision += 1;
      notify();
    },
    dispose,
  };
}
