import React, {
  createRef, forwardRef, memo, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode,
} from "react";
import JsxRuntime from "react/jsx-runtime";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Yoga from "yoga-layout";
import type { PluginClientContext, PluginSurfaceProps } from "@getpaseo/plugin/client";
import contribute from "../index.client";
import { installNative } from "../client/native";
import { createSettingsScreen } from "../client/settings";
import type { TranslationController } from "../client/web";
import { INFINITY_ICON_DATA, INFINITY_ICON_NODE } from "../shared/thinking-icon";

const nativeMetrics = vi.hoisted(() => ({ fontScale: 1 }));
const nativePlatform = vi.hoisted(() => ({ OS: "ios" as string }));
vi.mock("react-native", () => ({
  Platform: nativePlatform,
  Pressable: "NativePressable",
  ScrollView: "NativeScrollView",
  Text: "NativeText",
  View: "NativeMeasure",
  useWindowDimensions: () => nativeMetrics,
}));

// Matches the native AgentControls -> AgentControlTrigger -> Combobox prop
// boundaries in getpaseo/paseo v0.15.4. Host JSX calls use the real shared runtime.
const rawReact = React as unknown as { createElement: (...args: unknown[]) => React.ReactElement };
const rawJsx = JsxRuntime as unknown as {
  jsx: (...args: unknown[]) => React.ReactElement;
  jsxs: (...args: unknown[]) => React.ReactElement;
};
const initialCreate = rawReact.createElement;
const initialJsx = rawJsx.jsx;
const initialJsxs = rawJsx.jsxs;
let controller: TranslationController | undefined;
let renderer: ReactTestRenderer | undefined;
let selected: string[] = [];
const levels = [
  { id: "low", label: "Low" }, { id: "medium", label: "Medium" },
  { id: "high", label: "High" }, { id: "xhigh", label: "Extra high" },
  { id: "max", label: "Max" }, { id: "ultra", label: "Ultra code" },
  { id: "persistent", label: "Persistent" },
];

function Control(props: Record<string, unknown>) {
  return rawJsx.jsx("NativeControl", { ...props });
}
function Option(props: Record<string, unknown>) {
  return rawJsx.jsx("NativeOption", { ...props });
}
function Menu({ options, open, onSelect, header, title }: Record<string, unknown>) {
  if (!open) return null;
  return rawJsx.jsxs("NativeMenu", {
    header, title,
    children: (options as typeof levels).map((option) => rawJsx.jsx(Option, {
      label: option.label, selected: false, active: false,
      onPress: () => (onSelect as (id: string) => void)(option.id),
    }, option.id)),
  });
}
function HostControls(props: Record<string, unknown>) {
  const anchorRef = useRef(null);
  const modeAnchor = useRef(null);
  const [open, setOpen] = useState(false);
  const thinkingOptions = props.thinkingOptions as typeof levels;
  const modes = (props.modeOptions ?? [{ id: "full-access", label: "Full access" }]) as typeof levels;
  return rawJsx.jsxs("NativeView", { children: [
    rawJsx.jsx("NativeModel", { label: props.model ?? "Max" }),
    rawJsx.jsx(Control, {
      testID: props.compact ? "agent-controls-thinking" : "agent-thinking-selector",
      ref: anchorRef, label: "Thinking", value: thinkingOptions[4].label,
      accessibilityLabel: `Select thinking option (${thinkingOptions[4].label})`,
      onPress: () => setOpen(!open),
    }),
    rawJsx.jsx(Menu, {
      anchorRef, options: thinkingOptions, open,
      onOpenChange: setOpen, onSelect: (id: string) => selected.push(id), title: "Thinking",
      presentation: props.compact ? "push" : undefined,
    }),
    rawJsx.jsx(Control, {
      testID: "mode-control", ref: modeAnchor,
      label: "Mode", value: modes[0].label,
      accessibilityLabel: `Select agent mode (${modes[0].label})`,
    }),
    rawJsx.jsx(Menu, {
      anchorRef: modeAnchor, options: modes, open: true,
      onOpenChange: () => {}, onSelect: (id: string) => selected.push(id),
      header: { title: "Mode", search: { placeholder: "Search modes...", onChange: () => {} } },
    }),
  ] });
}
function group(provider: string, extra: Record<string, unknown> = {}) {
  return rawJsx.jsx(HostControls, {
    provider, thinkingOptions: levels, modelSelectorProviders: [],
    onSelectThinkingOption: (id: string) => selected.push(id),
    ...extra,
  });
}
async function mount(element: ReactNode) {
  await act(() => { renderer = create(element); });
  return renderer!;
}
function controls() { return renderer!.root.findAllByType("NativeControl"); }
function options() { return renderer!.root.findAllByType("NativeOption").map((node) => node.props.label); }

// AgentControlTrigger supplies the toolbar style to ComboboxTrigger, which
// forwards the callback to Pressable. Preserve that boundary, ref and state.
const toolbarStyle = (state: { pressed: boolean; hovered: boolean }) => [
  { height: 28, minWidth: 0, flexShrink: 1 },
  state.hovered && { backgroundColor: "hover-color" },
  state.pressed && { opacity: 0.8 },
];
function Trigger(props: Record<string, unknown>) {
  return rawJsx.jsx("NativePressable", { ...props });
}
function ToolbarControl(props: Record<string, unknown>) {
  const { surface: _surface, ...rest } = props;
  return rawJsx.jsx(Trigger, { ...rest, style: toolbarStyle });
}
function Toolbar(props: Record<string, unknown>) {
  const ref = useRef(null);
  return rawJsx.jsxs("NativeView", { children: [
    rawJsx.jsx(ToolbarControl, {
      testID: "agent-thinking-selector", ref, surface: props.surface ?? "toolbar",
      label: "Thinking", value: props.displayThinking ?? "Ultra code", showToolbarLabel: props.showToolbarLabel ?? true,
      onPress: props.onPress,
    }),
    rawJsx.jsx(ToolbarControl, {
      testID: "mode-control", surface: props.surface ?? "toolbar",
      label: "Mode", value: "Full access", showToolbarLabel: props.showModeLabel ?? props.showToolbarLabel ?? true,
    }),
    rawJsx.jsx(Trigger, { testID: "agent-controls-model", value: "Max", style: toolbarStyle }),
  ] });
}
function flattenStyle(value: unknown): Record<string, unknown> {
  return Array.isArray(value) ? Object.assign({}, ...value.map(flattenStyle))
    : typeof value === "object" && value !== null ? value : {};
}
function pressableStyles() {
  return renderer!.root.findAllByType("NativePressable").map((node) =>
    flattenStyle(node.props.style({ pressed: true, hovered: true, focused: true })),
  );
}
function layoutToolbar(available: number, fontScale: number, shrink: number[]) {
  const root = Yoga.Node.create();
  root.setWidth(available);
  root.setFlexDirection(Yoga.FLEX_DIRECTION_ROW);
  root.setGap(Yoga.GUTTER_COLUMN, 4);
  // Long routed model, thinking label, permission label, two feature icons.
  const natural = [310 * fontScale, 44 + 70 * fontScale, 44 + 56 * fontScale, 28, 28];
  try {
    const nodes = natural.map((width, i) => {
      const node = Yoga.Node.create();
      node.setWidth(width);
      node.setMinWidth(0);
      node.setFlexShrink(shrink[i] ?? 0);
      root.insertChild(node, i);
      return node;
    });
    root.calculateLayout(undefined, undefined, Yoga.DIRECTION_LTR);
    return { natural, widths: nodes.map((node) => node.getComputedWidth()),
      right: nodes.at(-1)!.getComputedLeft() + nodes.at(-1)!.getComputedWidth() };
  } finally {
    root.freeRecursive();
  }
}

function AdaptiveToolbar(props: Record<string, any>) {
  return rawJsx.jsx(Toolbar, {
    provider: props.provider, modelSelectorProviders: props.modelSelectorProviders,
    thinkingOptions: props.thinkingOptions, displayThinking: props.displayThinking,
    showToolbarLabel: props.presentation.showThinkingLabel,
    showModeLabel: props.presentation.showModeLabel,
  });
}
const condensed = {
  showCarets: false, showThinkingLabel: false, showModeLabel: true, aggregateFeatures: true,
};
function adaptiveToolbar(extra: Record<string, unknown> = {}) {
  return rawJsx.jsx(AdaptiveToolbar, {
    provider: "codex", modelSelectorProviders: [], comboboxThinkingOptions: levels,
    thinkingOptions: levels, thinkingAnchorRef: createRef(), glyphSize: 20, canSelectThinking: true,
    displayThinking: "Extra high", presentation: condensed,
    modeControl: { modeOptions: [{ id: "full-access", label: "Full access" }], selectedModeId: "full-access" },
    features: [{ id: "speed", type: "toggle" }, { id: "plan", type: "toggle" }],
    ...extra,
  });
}
async function measureToolbar(width: number) {
  await act(() => renderer!.root.findByType("NativeMeasure").props.onLayout({
    nativeEvent: { layout: { width } },
  }));
}

// Paseo 0.16's Desktop/SheetAgentControlsContent receives already-built items;
// ComposerControl maps their choice values to Combobox option IDs.
function ItemControls(props: Record<string, any>) {
  return rawJsx.jsxs("NativeView", { children: [
    rawJsx.jsx("NativeModel", { label: props.selectedModelId }),
    ...[...props.thinkingItems, ...props.featureItems].map((item: Record<string, any>) => {
      const choices = item.choices ?? [];
      const value = choices.find((choice: Record<string, any>) => choice.value === item.value)?.label;
      return rawJsx.jsx(ToolbarControl, {
        testID: item.testID, surface: props.surface ?? "toolbar",
        label: item.title, value: value ?? item.valueLabel,
        tooltip: item.tooltip, accessibilityLabel: item.accessibilityLabel,
        showToolbarLabel: !item.iconOnly,
        onPress: () => item.onChange(item.value),
      }, item.id);
    }),
  ] });
}
function itemToolbar(extra: Record<string, unknown> = {}) {
  return rawJsx.jsx(ItemControls, {
    provider: "claude", modelSelectorProviders: [], selectedModelId: "Max",
    thinkingItems: [{
      id: "thinking", type: "select", testID: "agent-thinking-selector", title: "Thinking",
      value: "max", choices: levels.map((option) => ({ value: option.id, label: option.label })),
      iconOnly: true, accessibilityLabel: "Select thinking option (Max)",
      onChange: (id: string) => selected.push(id),
    }],
    featureItems: [{
      id: "feature-service_tier", type: "select", testID: "agent-feature-service_tier",
      title: "Speed", tooltip: "Speed: Fast", value: "Fast",
      choices: [{ value: "Fast", label: "Fast" }, { value: "default", label: "Standard" }],
      onChange: (id: string) => selected.push(id),
    }],
    canSelectModel: true,
    modeControl: { modeOptions: [{ id: "full-access", label: "Full access" }], selectedModeId: "full-access" },
    glyphs: { icon: { size: 20 }, label: { size: 20 } },
    presentation: { ...condensed, foldControls: false, showModelLabel: true },
    ...extra,
  });
}

const routedModel = "GPT-6.1 Sol · routing group";
const modelTextStyle = { fontSize: 17, color: "muted", minWidth: 0, flexShrink: 1 };
function WordBoundaryModelLabel(props: Record<string, unknown>) {
  return rawJsx.jsx("WordBoundaryLabel", props);
}
function FoldedModel(props: Record<string, unknown>) {
  return rawJsx.jsxs("NativeModelTrigger", { onPress: props.onSelect, children: [
    rawJsx.jsx(WordBoundaryModelLabel, {
      testID: "combined-model-selector-model-label", text: routedModel, style: modelTextStyle,
    }),
    rawJsx.jsx("NativeEffortLabel", { children: props.thinkingLabel }),
    rawJsx.jsx("NativeModelOption", { label: "Max", value: "Max" }),
  ] });
}
function foldedModel(onSelect = () => {}) {
  return rawJsx.jsx(FoldedModel, {
    providers: [], selectedProvider: "codex", thinkingLabel: "Extra high", onSelect,
  });
}

beforeEach(() => {
  nativeMetrics.fontScale = 1;
  nativePlatform.OS = "ios";
  selected = [];
  Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(console, "error").mockImplementation((message, ...args) => {
    if (!String(message).includes("react-test-renderer is deprecated")) {
      throw new Error([message, ...args].join(" "));
    }
  });
});
afterEach(async () => {
  if (renderer) await act(() => renderer!.unmount());
  renderer = undefined;
  controller?.dispose();
  controller = undefined;
  vi.restoreAllMocks();
  expect(rawReact.createElement).toBe(initialCreate);
  expect(rawJsx.jsx).toBe(initialJsx);
  expect(rawJsx.jsxs).toBe(initialJsxs);
});

describe("native render adapter", () => {
  it("renders two host lightning glyphs for the Ultrafast option ID", async () => {
    function Bolt(props: Record<string, unknown>) {
      return rawJsx.jsx("NativeBolt", props);
    }
    function SpeedToolbar({ featureItems }: { featureItems: { icon: typeof Bolt; value: string }[] }) {
      return rawJsx.jsx(featureItems[0].icon, { color: "amber", size: 16, strokeWidth: 1.5 });
    }
    function toolbar(value: string) {
      return rawJsx.jsx(SpeedToolbar, {
        provider: "codex", modelSelectorProviders: [], thinkingItems: [],
        featureItems: [{ testID: "agent-feature-service_tier", type: "select", value, icon: Bolt }],
      });
    }
    controller = installNative();
    await mount(toolbar("ultrafast"));
    const bolts = () => renderer!.root.findAllByType("NativeBolt");
    expect(bolts()).toHaveLength(2);
    for (const bolt of bolts()) {
      expect(bolt.props).toMatchObject({ color: "amber", size: 16, strokeWidth: 1.5 });
    }
    const doubleBolt = renderer!.root.findAllByType("NativeMeasure")
      .find((node) => node.props.pointerEvents === "none");
    expect(doubleBolt?.props.style.width).toBeCloseTo(20.667);
    expect(doubleBolt?.props.style.height).toBe(16);
    expect(bolts().map((bolt) => bolt.props.fill)).toEqual([undefined, "amber"]);
    expect(renderer!.root.findByType(SpeedToolbar).props.featureItems[0].value).toBe("ultrafast");
    await act(() => renderer!.update(toolbar("priority")));
    expect(bolts()).toHaveLength(1);
    expect(bolts()[0].props.size).toBe(16);
    await act(() => renderer!.update(toolbar("ultrafast")));
    expect(bolts()).toHaveLength(2);
    await act(() => controller!.setEnabled(false));
    expect(bolts()).toHaveLength(1);
    expect(bolts()[0].props.size).toBe(16);
  });

  it("widens only the anchored Codex speed menu and preserves its selection", async () => {
    const onSelect = vi.fn();
    const onOpenChange = vi.fn();
    const choices = [{ id: "default", label: "Normal" }, { id: "priority", label: "Fast" }];
    function SpeedMenus({ desktopMinWidth }: { desktopMinWidth?: number }) {
      const speedAnchor = useRef(null);
      const otherAnchor = useRef(null);
      const menuProps = { options: choices, value: "priority", open: true, onSelect, onOpenChange };
      return rawJsx.jsxs("NativeView", { children: [
        rawJsx.jsx(Control, { testID: "agent-feature-service_tier", ref: speedAnchor, surface: "toolbar" }),
        rawJsx.jsx(Menu, { ...menuProps, anchorRef: speedAnchor, desktopMinWidth }),
        rawJsx.jsx(Control, { testID: "agent-feature-other", ref: otherAnchor, surface: "toolbar" }),
        rawJsx.jsx(Menu, { ...menuProps, anchorRef: otherAnchor }),
      ] });
    }
    controller = installNative();
    await mount(rawJsx.jsx(SpeedMenus, {}));
    const menus = () => renderer!.root.findAllByType(Menu).map((node) => node.props);
    expect(menus()[0]).toMatchObject({
      desktopMinWidth: 160,
      value: "priority",
      options: [{ id: "default", label: "普通" }, { id: "priority", label: "快速" }],
      onSelect,
      onOpenChange,
    });
    expect(menus()[1].desktopMinWidth).toBeUndefined();
    await act(() => renderer!.root.findAllByType("NativeOption")[1].props.onPress());
    expect(onSelect).toHaveBeenCalledWith("priority");
    await act(() => renderer!.update(rawJsx.jsx(SpeedMenus, { desktopMinWidth: 220 })));
    expect(menus()[0].desktopMinWidth).toBe(220);
    await act(() => controller!.setEnabled(false));
    expect(menus()[0].options).toBe(choices);
    expect(menus()[0].desktopMinWidth).toBe(220);
    await act(() => renderer!.update(rawJsx.jsx(SpeedMenus, {})));
    expect(menus()[0].desktopMinWidth).toBeUndefined();
  });

  it("uses native tail ellipsis for the folded model without changing its text, font or trigger", async () => {
    const onSelect = vi.fn();
    controller = installNative();
    await mount(foldedModel(onSelect));
    const label = renderer!.root.findByType("NativeText");
    expect(label.props).toMatchObject({
      testID: "combined-model-selector-model-label", children: routedModel,
      numberOfLines: 1, ellipsizeMode: "tail",
    });
    expect(label.props.style).toBe(modelTextStyle);
    expect(renderer!.root.findAllByType("WordBoundaryLabel")).toHaveLength(0);
    expect(renderer!.root.findByType("NativeEffortLabel").props.children).toBe("极高");
    expect(renderer!.root.findByType("NativeModelOption").props).toMatchObject({ label: "Max", value: "Max" });
    await act(() => renderer!.root.findByType("NativeModelTrigger").props.onPress());
    expect(onSelect).toHaveBeenCalledOnce();
    await act(() => controller!.setEnabled(false));
    expect(renderer!.root.findByType("WordBoundaryLabel").props.text).toBe(routedModel);
    expect(renderer!.root.findByType("NativeEffortLabel").props.children).toBe("Extra high");
    await act(() => controller!.setEnabled(true));
    expect(renderer!.root.findByType("NativeText").props.children).toBe(routedModel);
    await act(() => controller!.dispose());
    expect(renderer!.root.findAllByType("NativeText")).toHaveLength(0);
    expect(renderer!.root.findByType("WordBoundaryLabel").props.text).toBe(routedModel);
  });

  it("retains whole-word ellipsis outside the recognized folded model control", async () => {
    controller = installNative();
    await mount(rawJsx.jsxs("NativeView", { children: [
      rawJsx.jsx(WordBoundaryModelLabel, {
        testID: "combined-model-selector-model-label", text: routedModel, style: modelTextStyle,
      }),
      rawJsx.jsx(FoldedModel, {
        provider: "codex", thinkingOptions: levels, modelSelectorProviders: [], onSelect: () => {},
      }),
    ] }));
    expect(renderer!.root.findAllByType("NativeText")).toHaveLength(0);
    expect(renderer!.root.findAllByType("WordBoundaryLabel")).toHaveLength(2);
  });

  it.each(["claude", "codex"])("translates 0.16 %s item arrays without changing IDs or actions", async (provider) => {
    controller = installNative();
    await mount(itemToolbar({ provider }));
    const host = renderer!.root.findByType(ItemControls);
    expect(host.props.thinkingItems[0].choices.map((choice: Record<string, any>) => choice.label))
      .toEqual(provider === "claude"
        ? ["低", "中", "高", "极高", "最高", "Ultracode", "持久"]
        : ["轻度", "中", "高", "极高", "最大", "极致", "持久"]);
    expect(host.props.featureItems[0]).toMatchObject({
      title: "速度", tooltip: "速度：快速", value: "Fast",
      choices: [{ value: "Fast", label: "快速" }, { value: "default", label: "标准" }],
    });
    expect(host.props.modeControl.modeOptions[0]).toEqual({ id: "full-access", label: "完全访问" });
    expect(renderer!.root.findByType("NativeModel").props.label).toBe("Max");
    await act(() => renderer!.root.findAllByType("NativePressable").forEach((node) => node.props.onPress()));
    expect(selected).toEqual(["max", "Fast"]);
  });

  it("restores 0.16 precomputed effort visibility at the local width and cleans up mounted items", async () => {
    controller = installNative();
    await mount(itemToolbar());
    await measureToolbar(430);
    const thinking = () => renderer!.root.findAllByType("NativePressable")[0];
    expect(thinking().props.showToolbarLabel).toBe(true);
    await measureToolbar(280);
    expect(thinking().props.showToolbarLabel).toBe(false);
    nativeMetrics.fontScale = 2;
    await measureToolbar(431);
    expect(thinking().props.showToolbarLabel).toBe(false);
    await measureToolbar(680);
    expect(thinking().props.showToolbarLabel).toBe(true);
    await act(() => controller!.setEnabled(false));
    expect(thinking().props.value).toBe("Max");
    expect(thinking().props.showToolbarLabel).toBe(false);
    await act(() => controller!.setEnabled(true));
    expect(thinking().props.value).toBe("最高");
    await act(() => controller!.dispose());
    expect(thinking().props.value).toBe("Max");
    expect(thinking().props.showToolbarLabel).toBe(false);
  });

  it("keeps 0.16 folded and tight layouts and unrelated plugin items under host control", async () => {
    controller = installNative();
    const unowned = {
      id: "plugin-choice", type: "select", testID: "plugin-choice", title: "High",
      value: "Max", choices: [{ value: "Max", label: "Max" }], onChange: () => {},
    };
    await mount(itemToolbar({ featureItems: [unowned], presentation: {
      ...condensed, foldControls: true,
    } }));
    expect(renderer!.root.findAllByProps({ testID: "agent-controls-zh-toolbar-measure" })).toHaveLength(0);
    expect(renderer!.root.findByType(ItemControls).props.featureItems[0]).toBe(unowned);
    expect(renderer!.root.findAllByType("NativePressable")[0].props.showToolbarLabel).toBe(false);
    await act(() => renderer!.update(itemToolbar({ presentation: {
      ...condensed, showModeLabel: false, foldControls: false,
    } })));
    expect(renderer!.root.findAllByProps({ testID: "agent-controls-zh-toolbar-measure" })).toHaveLength(0);
    expect(renderer!.root.findAllByType("NativePressable")[0].props.showToolbarLabel).toBe(false);
  });

  it("translates 0.16 provider option definitions while preserving option storage and callbacks", async () => {
    const onSetOption = vi.fn();
    const values = { service_tier: "priority", plan_mode: true };
    const optionControls = { options: values, onSetOption, controls: [{
      key: "service_tier", type: "select", label: "Speed", tooltip: "Speed: Fast",
      choices: [{ value: "priority", label: "Fast" }, { value: "default", label: "Standard" }],
    }] };
    controller = installNative();
    await mount(itemToolbar({ optionControls }));
    const result = renderer!.root.findByType(ItemControls).props.optionControls;
    expect(result.controls[0]).toMatchObject({ label: "速度", choices: [
      { value: "priority", label: "快速" }, { value: "default", label: "标准" },
    ] });
    expect(result.options).toBe(values);
    expect(result.onSetOption).toBe(onSetOption);
    expect(optionControls.controls[0].label).toBe("Speed");
  });

  it("restores the tablet effort label using the actual local row width and keeps feature grouping", async () => {
    controller = installNative();
    await mount(adaptiveToolbar());
    await measureToolbar(430);
    const controls = renderer!.root.findAllByType("NativePressable");
    expect(controls[0].props.value).toBe("极高");
    expect(controls[0].props.showToolbarLabel).toBe(true);
    expect(controls[1].props.showToolbarLabel).toBe(true);
    expect(renderer!.root.findByType(AdaptiveToolbar).props.presentation.aggregateFeatures).toBe(true);
    await measureToolbar(280);
    expect(renderer!.root.findAllByType("NativePressable")[0].props.showToolbarLabel).toBe(false);
    await measureToolbar(430);
    expect(renderer!.root.findAllByType("NativePressable")[0].props.showToolbarLabel).toBe(true);
    await act(() => controller!.setEnabled(false));
    expect(renderer!.root.findByType(AdaptiveToolbar).props.presentation).toBe(condensed);
    expect(renderer!.root.findAllByType("NativePressable")[0].props.showToolbarLabel).toBe(false);
    await act(() => controller!.setEnabled(true));
    expect(renderer!.root.findAllByType("NativePressable")[0].props.showToolbarLabel).toBe(true);
  });

  it("budgets larger system fonts and the longer Claude Ultracode label before revealing effort", async () => {
    nativeMetrics.fontScale = 2;
    controller = installNative();
    await mount(adaptiveToolbar({ provider: "claude", displayThinking: "Ultra code" }));
    await measureToolbar(430);
    expect(renderer!.root.findAllByType("NativePressable")[0].props.showToolbarLabel).toBe(false);
    await measureToolbar(680);
    expect(renderer!.root.findAllByType("NativePressable")[0].props.showToolbarLabel).toBe(true);
    expect(renderer!.root.findAllByType("NativePressable")[0].props.value).toBe("Ultracode");
  });

  it("leaves a tablet's tight icon layout intact at small split-view widths", async () => {
    controller = installNative();
    const tight = { ...condensed, showModeLabel: false };
    await mount(adaptiveToolbar({ presentation: tight }));
    expect(renderer!.root.findAllByProps({ testID: "agent-controls-zh-toolbar-measure" })).toHaveLength(0);
    expect(renderer!.root.findByType(AdaptiveToolbar).props.presentation).toBe(tight);
    expect(renderer!.root.findAllByType("NativePressable").slice(0, 2)
      .map((node) => node.props.showToolbarLabel)).toEqual([false, false]);
  });

  it("reserves native toolbar label widths while preserving trigger styles, refs and actions", async () => {
    const onPress = vi.fn();
    controller = installNative();
    await mount(rawJsx.jsx(Toolbar, {
      provider: "codex", modelSelectorProviders: [], thinkingOptions: levels, onPress,
    }));
    const styles = pressableStyles();
    expect(styles.slice(0, 2).map((style) => style.flexShrink)).toEqual([0, 0]);
    expect(styles[0]).toMatchObject({ height: 28, backgroundColor: "hover-color", opacity: 0.8 });
    expect(styles[2].flexShrink).toBe(1);
    const pressable = renderer!.root.findAllByType("NativePressable")[0];
    expect(pressable.props.value).toBe("极致");
    expect(pressable.props.ref).toBe(renderer!.root.findAllByType(ToolbarControl)[0].props.ref);
    await act(() => pressable.props.onPress());
    expect(onPress).toHaveBeenCalledOnce();
    await act(() => controller!.setEnabled(false));
    expect(pressableStyles().map((style) => style.flexShrink)).toEqual([1, 1, 1]);
    await act(() => controller!.setEnabled(true));
    expect(pressableStyles().map((style) => style.flexShrink)).toEqual([0, 0, 1]);
  });

  it.each([[430, 1], [560, 1.4], [720, 2]])(
    "keeps tablet controls in the row at width %s and font scale %s with Yoga",
    async (available, fontScale) => {
      const baseline = layoutToolbar(available, fontScale, [1, 1, 1]);
      expect(baseline.widths[1]).toBeLessThan(baseline.natural[1]);
      controller = installNative();
      await mount(rawJsx.jsx(Toolbar, {
        provider: "claude", modelSelectorProviders: [], thinkingOptions: levels,
      }));
      const styles = pressableStyles();
      const fixed = layoutToolbar(available, fontScale, [1, ...styles.slice(0, 2).map((s) => Number(s.flexShrink))]);
      expect(fixed.widths[1]).toBeCloseTo(fixed.natural[1], 0);
      expect(fixed.widths[2]).toBeCloseTo(fixed.natural[2], 0);
      expect(fixed.widths[0]).toBeGreaterThan(40);
      expect(fixed.widths[0]).toBeLessThan(baseline.widths[0]);
      expect(fixed.right).toBeLessThanOrEqual(available);
    },
  );

  it("keeps native sheet row widths and compact icon presentation unchanged", async () => {
    controller = installNative();
    await mount(rawJsx.jsx(Toolbar, {
      provider: "codex", modelSelectorProviders: [], thinkingOptions: levels, surface: "sheet",
    }));
    expect(pressableStyles().map((style) => style.flexShrink)).toEqual([1, 1, 1]);
    await act(() => renderer!.update(rawJsx.jsx(Toolbar, {
      provider: "codex", modelSelectorProviders: [], thinkingOptions: levels, showToolbarLabel: false,
    })));
    expect(renderer!.root.findAllByType("NativePressable").slice(0, 2)
      .map((node) => node.props.showToolbarLabel)).toEqual([false, false]);
  });

  it.each(["claude", "codex"])("renders %s's thinking labels and keeps original option IDs", async (provider) => {
    controller = installNative();
    expect(controller.supported).toBe(true);
    await mount(group(provider));
    expect(controls()[0].props.value).toBe(provider === "claude" ? "最高" : "最大");
    expect(controls()[0].props.label).toBe("思考强度");
    expect(controls()[0].props.accessibilityLabel).toBe(
      provider === "claude" ? "选择思考强度（最高）" : "选择思考强度（最大）",
    );
    await act(() => controls()[0].props.onPress());
    expect(options().slice(0, 7)).toEqual(provider === "claude"
      ? ["低", "中", "高", "极高", "最高", "Ultracode", "持久"]
      : ["轻度", "中", "高", "极高", "最大", "极致", "持久"]);
    await act(() => renderer!.root.findAllByType("NativeOption")[4].props.onPress());
    expect(selected).toEqual(["max"]);
    expect(levels[4]).toEqual({ id: "max", label: "Max" });
  });

  it("localizes native push sheets and their search placeholders", async () => {
    controller = installNative();
    await mount(group("claude", { compact: true }));
    expect(controls()[0].props.testID).toBe("agent-controls-thinking");
    expect(controls()[1].props.value).toBe("完全访问");
    const menu = renderer!.root.findByType("NativeMenu");
    expect(menu.props.header.title).toBe("模式");
    expect(menu.props.header.search.placeholder).toBe("搜索模式…");
    await act(() => controls()[0].props.onPress());
    expect(options()[0]).toBe("低");
  });

  it("translates Paseo 0.17.1 Antigravity thinking/mode menus, zh-CN search placeholders and preserves search filtering", async () => {
    const agThinking = [
      { value: "low", label: "Low" },
      { value: "medium", label: "Medium" },
      { value: "high", label: "High" },
      { value: "xhigh", label: "Extra" },
    ];
    const agModes = [
      { id: "default", label: "Default" },
      { id: "accept-edits", label: "Accept edits" },
      { id: "auto", label: "Auto" },
      { id: "plan", label: "Plan" },
      { id: "full-access", label: "Full access" },
    ];
    function ModeControl017(props: Record<string, any>) {
      const anchorRef = useRef(null);
      const [queryText, setQueryText] = useState("");
      const modeOptions = props.modeOptions as { id: string; label: string }[];
      const current = modeOptions.find((option) => option.id === props.selectedModeId) ?? modeOptions[0];
      const filtered = queryText.trim()
        ? modeOptions.filter((option) => option.label.toLowerCase().includes(queryText.trim().toLowerCase()))
        : modeOptions;
      return rawJsx.jsxs("NativeView", { children: [
        rawJsx.jsx(Control, {
          testID: "mode-control", ref: anchorRef, surface: "toolbar",
          label: "Mode", value: current.label,
          accessibilityLabel: `选择 Agent mode（${current.label}）`,
        }),
        rawJsx.jsx(Menu, {
          anchorRef, options: filtered, value: current.id, open: true,
          onOpenChange: () => {}, onSelect: props.onSelectMode,
          header: {
            title: "Mode",
            search: {
              placeholder: props.searchPlaceholder ?? "搜索 modes...",
              testID: "mode-search-input",
              onChange: setQueryText,
            },
          },
        }),
      ] });
    }
    function Antigravity017Toolbar(props: Record<string, any>) {
      const thinkingRef = useRef(null);
      const item = props.thinkingItems[0];
      const selectedChoice = item.choices.find((choice: any) => choice.value === item.value);
      return rawJsx.jsxs("NativeView", { children: [
        rawJsx.jsx("NativeModel", { label: props.selectedModelId }),
        rawJsx.jsx(Control, {
          testID: item.testID, ref: thinkingRef, surface: "toolbar",
          label: item.title, value: selectedChoice.label,
          accessibilityLabel: item.accessibilityLabel,
        }),
        rawJsx.jsx(Menu, {
          anchorRef: thinkingRef,
          options: item.choices.map((choice: any) => ({ id: choice.value, label: choice.label })),
          value: item.value, open: true,
          onOpenChange: () => {}, onSelect: item.onChange,
          header: { title: item.title },
        }),
        rawJsx.jsx(ModeControl017, {
          ...props.modeControl,
          searchPlaceholder: props.searchPlaceholder,
        }),
      ] });
    }
    function renderToolbar(searchPlaceholder = "搜索 modes...") {
      return rawJsx.jsx(Antigravity017Toolbar, {
        provider: "antigravity",
        selectedModelId: "Gemini 4 Neon",
        modelSelectorProviders: [],
        thinkingItems: [{
          id: "thinking", type: "select", testID: "agent-thinking-selector", title: "Thinking",
          value: "high", choices: agThinking, iconOnly: false,
          accessibilityLabel: "选择 thinking 选项（High）",
          onChange: (id: string) => selected.push(id),
        }],
        featureItems: [],
        modeControl: {
          provider: "antigravity",
          modeOptions: agModes,
          selectedModeId: "full-access",
          onSelectMode: (id: string) => selected.push(id),
        },
        glyphs: { icon: { size: 20 }, label: { size: 20 } },
        presentation: { ...condensed, showThinkingLabel: true, foldControls: false },
        searchPlaceholder,
      });
    }

    controller = installNative();
    await mount(renderToolbar("搜索 modes..."));
    expect(renderer!.root.findByType("NativeModel").props.label).toBe("Gemini 4 Neon");
    expect(controls()[0].props).toMatchObject({
      label: "思考强度", value: "高", accessibilityLabel: "选择思考强度（高）",
    });
    expect(controls()[1].props).toMatchObject({
      label: "模式", value: "完全访问", accessibilityLabel: "选择权限模式（完全访问）",
    });
    const menus = () => renderer!.root.findAllByType("NativeMenu");
    expect(menus()[0].props.header.title).toBe("思考强度");
    expect(menus()[1].props.header.title).toBe("模式");
    expect(menus()[1].props.header.search.placeholder).toBe("搜索模式…");
    expect(menus()[1].props.header.search.testID).toBe("mode-search-input");
    expect(options()).toEqual(["轻度", "中", "高", "极高", "默认", "自动接受编辑", "自动", "计划", "完全访问"]);

    // Verify search filtering works against translated Chinese labels and keeps original mode IDs.
    await act(() => menus()[1].props.header.search.onChange("计划"));
    expect(options()).toEqual(["轻度", "中", "高", "极高", "计划"]);
    await act(() => renderer!.root.findAllByType("NativeOption")[4].props.onPress());
    await act(() => renderer!.root.findAllByType("NativeOption")[3].props.onPress());
    expect(selected).toEqual(["plan", "xhigh"]);

    // Verify no-space zh-CN placeholder variant and clean disable restoration.
    await act(() => renderer!.update(renderToolbar("搜索modes...")));
    expect(menus()[1].props.header.search.placeholder).toBe("搜索模式…");
    await act(() => controller!.setEnabled(false));
    expect(controls()[0].props.value).toBe("High");
    expect(controls()[1].props.value).toBe("Full access");
    expect(menus()[1].props.header.search.placeholder).toBe("搜索modes...");
  });

  it("preserves provider scope and option IDs in Combobox when TooltipTrigger clones trigger ref into a callback", async () => {
    const onSelect = vi.fn();
    function TooltipTriggerAsChild({ children }: { children: React.ReactElement<Record<string, unknown>> }) {
      const originalRef = children.props.ref;
      return React.cloneElement(children, {
        ref: (node: unknown) => {
          if (typeof originalRef === "function") originalRef(node);
          else if (originalRef && typeof originalRef === "object") Object.assign(originalRef, { current: node });
        },
      });
    }
    function ClonedRefControl(props: Record<string, unknown>) {
      const thinkingAnchor = useRef(null);
      const speedAnchor = useRef(null);
      return rawJsx.jsxs("NativeView", { children: [
        rawJsx.jsx(TooltipTriggerAsChild, {
          children: rawJsx.jsx(Control, {
            testID: "agent-thinking-selector", ref: thinkingAnchor,
            label: "Thinking", value: "Max",
          }),
        }),
        rawJsx.jsx(Menu, {
          anchorRef: thinkingAnchor,
          options: [{ id: "Low", label: "Low" }, { id: "Max", label: "Max" }],
          value: "Max", open: true, onOpenChange: () => {}, onSelect,
          searchPlaceholder: "Search modes...",
        }),
        rawJsx.jsx(TooltipTriggerAsChild, {
          children: rawJsx.jsx(Control, {
            testID: "agent-feature-service_tier", ref: speedAnchor,
            label: "Speed", value: "Fast",
          }),
        }),
        rawJsx.jsx(Menu, {
          anchorRef: speedAnchor,
          options: [{ id: "Fast", label: "Fast" }, { id: "Flex", label: "Flex" }],
          value: "Fast", open: true, onOpenChange: () => {}, onSelect,
        }),
      ] });
    }
    controller = installNative();
    await mount(rawJsx.jsx(ClonedRefControl, {
      provider: "claude", thinkingOptions: levels, modelSelectorProviders: [],
    }));
    const renderedMenus = renderer!.root.findAllByType(Menu);
    expect(renderedMenus[0].props.options).toEqual([{ id: "Low", label: "低" }, { id: "Max", label: "最高" }]);
    expect(renderedMenus[0].props.value).toBe("Max");
    expect(renderedMenus[0].props.searchPlaceholder).toBe("搜索模式…");
    expect(renderedMenus[1].props.options).toEqual([{ id: "Fast", label: "快速" }, { id: "Flex", label: "弹性" }]);
    expect(renderedMenus[1].props.value).toBe("Fast");
  });

  it("translates native subagent track row facts and agent pane subtitles without touching single-segment hosts", async () => {
    function PaneSubtitle({ text, testID }: { text: string; testID: string }) {
      return rawJsx.jsx("NativeView", {
        children: rawJsx.jsx("NativeText", { testID, children: text }),
      });
    }
    controller = installNative();
    await mount(rawJsx.jsxs("NativeView", { children: [
      rawJsx.jsx(PaneSubtitle, {
        testID: "agent-pane-subtitle",
        text: "Claude Opus 4.5 · Low · Accept edits · 50k / 200k tokens (25%)",
      }),
      rawJsx.jsx("NativeText", {
        testID: "subagents-track-row-facts-ag-1",
        children: "Gemini 4 Neon · High · Full access · 258k / 1m tokens (25%)",
      }),
      rawJsx.jsx("NativeText", {
        testID: "subagents-track-row-facts-codex-1",
        children: "GPT-6.2 Sol · routing group · 极高 · Default permissions · 159k / 950k tokens (17%)",
      }),
      rawJsx.jsx("NativeText", {
        testID: "subagents-track-row-facts-remote-1",
        children: "Default",
      }),
    ] }));

    const textOf = (testID: string) => renderer!.root
      .findAllByType("NativeText")
      .find((node) => node.props.testID === testID)!.props.children;
    expect(textOf("agent-pane-subtitle")).toBe("Claude Opus 4.5 · 低 · 自动接受编辑 · 50k / 200k tokens (25%)");
    expect(textOf("subagents-track-row-facts-ag-1")).toBe("Gemini 4 Neon · 高 · 完全访问 · 258k / 1m tokens (25%)");
    expect(textOf("subagents-track-row-facts-codex-1"))
      .toBe("GPT-6.2 Sol · routing group · 极高 · 默认权限 · 159k / 950k tokens (17%)");
    expect(textOf("subagents-track-row-facts-remote-1")).toBe("Default");

    await act(() => controller!.setEnabled(false));
    expect(textOf("agent-pane-subtitle")).toBe("Claude Opus 4.5 · Low · Accept edits · 50k / 200k tokens (25%)");
    expect(textOf("subagents-track-row-facts-ag-1")).toBe("Gemini 4 Neon · High · Full access · 258k / 1m tokens (25%)");
    expect(textOf("subagents-track-row-facts-codex-1"))
      .toBe("GPT-6.2 Sol · routing group · 极高 · Default permissions · 159k / 950k tokens (17%)");

    await act(() => controller!.setEnabled(true));
    expect(textOf("subagents-track-row-facts-ag-1")).toBe("Gemini 4 Neon · 高 · 完全访问 · 258k / 1m tokens (25%)");

    await act(() => controller!.dispose());
    expect(textOf("agent-pane-subtitle")).toBe("Claude Opus 4.5 · Low · Accept edits · 50k / 200k tokens (25%)");
    expect(textOf("subagents-track-row-facts-ag-1")).toBe("Gemini 4 Neon · High · Full access · 258k / 1m tokens (25%)");
  });

  it("translates native tool-call badges, sheet headers and group summaries without touching paths or details", async () => {
    function ExpandableBadge(props: Record<string, unknown>) {
      const renderDetails = props.renderDetails as (() => ReactNode) | undefined;
      return rawJsx.jsx("NativeToolBadge", {
        testID: props.testID,
        label: props.label,
        secondaryLabel: props.secondaryLabel,
        shimmerLabel: props.isLoading ? props.label : undefined,
        children: renderDetails ? renderDetails() : null,
      });
    }
    function SheetHeaderView(props: Record<string, unknown>) {
      return rawJsx.jsx("NativeSheetHeader", props);
    }

    controller = installNative();
    await mount(rawJsx.jsxs("NativeView", { children: [
      rawJsx.jsx(ExpandableBadge, {
        testID: "tool-call-badge",
        label: "Read",
        secondaryLabel: "src/pages/Example.tsx",
        isLoading: true,
        renderDetails: () => rawJsx.jsx("NativeToolDetails", { children: "Read" }),
      }),
      rawJsx.jsx(ExpandableBadge, {
        testID: "tool-call-badge",
        label: "Edit",
        secondaryLabel: "Read",
      }),
      rawJsx.jsx(ExpandableBadge, {
        testID: "tool-call-badge",
        label: "mcp__custom__tool",
        secondaryLabel: "args",
      }),
      rawJsx.jsx(SheetHeaderView, {
        closeTestID: "tool-call-sheet-close",
        header: { title: "Read", leading: "icon" },
      }),
      rawJsx.jsx(ExpandableBadge, {
        testID: "tool-call-group",
        label: "读取了 2 个文件 和 sent message ×2",
      }),
      rawJsx.jsx(ExpandableBadge, {
        testID: "turn-summary",
        label: "运行了 1 个命令, 读取了 1 个文件, 并 checked agent",
      }),
      rawJsx.jsx(SheetHeaderView, {
        closeTestID: "tool-call-group-sheet-close",
        header: { title: "Created agent", titleTestID: "tool-call-group-sheet-summary" },
      }),
    ] }));

    const badges = () => renderer!.root.findAllByType("NativeToolBadge");
    const headers = () => renderer!.root.findAllByType("NativeSheetHeader");
    expect(badges()[0].props).toMatchObject({
      label: "读取",
      secondaryLabel: "src/pages/Example.tsx",
      shimmerLabel: "读取",
    });
    expect(renderer!.root.findByType("NativeToolDetails").props.children).toBe("Read");
    expect(badges()[1].props).toMatchObject({ label: "编辑", secondaryLabel: "Read" });
    expect(badges()[2].props).toMatchObject({ label: "mcp__custom__tool", secondaryLabel: "args" });
    expect(headers()[0].props.header).toEqual({ title: "读取", leading: "icon" });
    expect(badges()[3].props.label).toBe("读取了 2 个文件 和 已发送消息 ×2");
    expect(badges()[4].props.label).toBe("运行了 1 个命令, 读取了 1 个文件, 并 已查看智能体");
    expect(headers()[1].props.header).toEqual({
      title: "已创建智能体",
      titleTestID: "tool-call-group-sheet-summary",
    });

    await act(() => controller!.setEnabled(false));
    expect(badges()[0].props).toMatchObject({
      label: "Read",
      secondaryLabel: "src/pages/Example.tsx",
      shimmerLabel: "Read",
    });
    expect(headers()[0].props.header).toEqual({ title: "Read", leading: "icon" });
    expect(badges()[3].props.label).toBe("读取了 2 个文件 和 sent message ×2");
    expect(badges()[4].props.label).toBe("运行了 1 个命令, 读取了 1 个文件, 并 checked agent");
    expect(headers()[1].props.header.title).toBe("Created agent");

    await act(() => controller!.setEnabled(true));
    expect(badges()[0].props.label).toBe("读取");
    expect(badges()[4].props.label).toBe("运行了 1 个命令, 读取了 1 个文件, 并 已查看智能体");
    expect(headers()[0].props.header.title).toBe("读取");

    await act(() => controller!.dispose());
    expect(badges()[0].props.label).toBe("Read");
    expect(headers()[0].props.header.title).toBe("Read");
    expect(badges()[3].props.label).toBe("读取了 2 个文件 和 sent message ×2");
    expect(badges()[4].props.label).toBe("运行了 1 个命令, 读取了 1 个文件, 并 checked agent");
  });

  it("translates native QuestionFormCard display elements while preserving submitted header keys and option values", async () => {
    const questions = [
      {
        header: "Question 1",
        question: "Which theme do you prefer?",
        options: [
          {
            label: "(Recommended) #1 Dark theme",
            description: "(Recommended) Keeps glare low",
            preview: "(Recommended) theme: dark",
          },
          { label: "#2 Light theme" },
        ],
        multiSelect: false,
        placeholder: "Optional free-form answer to: Which theme do you prefer?",
        dismissLabel: "Dismiss",
      },
      {
        header: "Question 2",
        question: "Choose a font size",
        options: [{ label: "Standard" }],
        multiSelect: false,
      },
    ];
    let submitted: Record<string, string> | null = null;

    function NavItem({ index, total, header, onSelect }: Record<string, any>) {
      return rawJsx.jsx("NativeQuestionTab", {
        testID: `question-form-question-nav-${index + 1}`,
        accessibilityLabel: `Question ${index + 1} of ${total}`,
        onPress: () => onSelect(index),
        children: rawJsx.jsx("NativeTabText", { children: header }),
      });
    }
    function OptionRow({ qIndex, optIndex, option, multiSelect, onToggle }: Record<string, any>) {
      return rawJsx.jsxs("NativeQuestionOption", {
        accessibilityLabel: option.label,
        onPress: () => onToggle(qIndex, optIndex, multiSelect),
        children: [
          rawJsx.jsx("NativeOptionLabel", { children: option.label }),
          option.description ? rawJsx.jsx("NativeOptionDesc", { children: option.description }) : null,
          option.preview ? rawJsx.jsx("NativeOptionPreview", { children: option.preview }) : null,
        ],
      });
    }
    function EditingTextInput(props: Record<string, unknown>) {
      return rawJsx.jsx("NativeEditingInput", props);
    }
    function FreeFormInput({ qIndex, inputRef, value, placeholder, onChange }: Record<string, any>) {
      return rawJsx.jsx(EditingTextInput, {
        ref: inputRef,
        placeholder,
        initialValue: value,
        onChangeText: (text: string) => onChange(qIndex, text),
      });
    }
    function QuestionFormCard() {
      const inputRef = useRef(null);
      const [selections, setSelections] = useState<Record<number, Set<number>>>({});
      const onToggle = (qIndex: number, optIndex: number) => {
        setSelections((prev) => ({ ...prev, [qIndex]: new Set([optIndex]) }));
      };
      const onSubmit = () => {
        // Mirrors Paseo 0.18.2 buildQuestionFormAnswers: keys by original header and option.label.
        const answers: Record<string, string> = {};
        for (let i = 0; i < questions.length; i += 1) {
          const picked = selections[i];
          if (picked && picked.size > 0) {
            answers[questions[i].header] = Array.from(picked).map((idx) => questions[i].options[idx].label).join(", ");
          }
        }
        submitted = answers;
      };
      return rawJsx.jsxs("NativeView", {
        testID: "question-form-card",
        children: [
          rawJsx.jsx("NativeView", {
            testID: "question-form-question-nav",
            children: questions.map((q, idx) => rawJsx.jsx(NavItem, {
              index: idx, total: questions.length, header: q.header, onSelect: () => {},
            }, q.header)),
          }),
          ...questions[0].options.map((opt, idx) => rawJsx.jsx(OptionRow, {
            qIndex: 0, optIndex: idx, option: opt, multiSelect: false, onToggle,
          }, opt.label)),
          rawJsx.jsx(FreeFormInput, {
            qIndex: 0, inputRef, value: "(Recommended) typed",
            placeholder: questions[0].placeholder, onChange: () => {},
          }),
          rawJsx.jsx("NativeDismissButton", {
            testID: "question-form-dismiss",
            accessibilityLabel: questions[0].dismissLabel,
            children: rawJsx.jsx("NativeDismissText", { children: questions[0].dismissLabel }),
          }),
          rawJsx.jsx("NativeSubmitButton", { testID: "question-form-primary-action", onPress: onSubmit }),
        ],
      });
    }

    controller = installNative();
    // Unrelated TextInput outside QuestionFormCard must not be wrapped or altered.
    const composerInput = rawJsx.jsx(EditingTextInput, {
      testID: "composer-input",
      placeholder: "给智能体发消息…",
      onChangeText: () => {},
    });
    expect(composerInput.type).toBe(EditingTextInput);

    await mount(rawJsx.jsxs("NativeView", { children: [
      rawJsx.jsx(QuestionFormCard, {}),
      rawJsx.jsx(EditingTextInput, {
        testID: "outside-input",
        placeholder: "Optional free-form answer",
        onChangeText: () => {},
      }),
    ] }));

    const tabs = () => renderer!.root.findAllByType("NativeQuestionTab");
    const tabTexts = () => renderer!.root.findAllByType("NativeTabText").map((n) => n.props.children);
    const optLabels = () => renderer!.root.findAllByType("NativeOptionLabel").map((n) => n.props.children);
    const inputs = () => renderer!.root.findAllByType("NativeEditingInput");

    expect(tabTexts()).toEqual(["问题 1", "问题 2"]);
    expect(tabs().map((n) => n.props.accessibilityLabel)).toEqual(["第 1 / 2 题", "第 2 / 2 题"]);
    expect(optLabels()).toEqual(["（推荐）#1 Dark theme", "#2 Light theme"]);
    expect(renderer!.root.findByType("NativeOptionDesc").props.children).toBe("(Recommended) Keeps glare low");
    expect(renderer!.root.findByType("NativeOptionPreview").props.children).toBe("(Recommended) theme: dark");
    expect(inputs()[0].props.placeholder).toBe("补充回答（可选）：Which theme do you prefer?");
    expect(inputs()[0].props.initialValue).toBe("(Recommended) typed");
    expect(inputs()[1].props.placeholder).toBe("Optional free-form answer");
    expect(renderer!.root.findByType("NativeDismissButton").props.accessibilityLabel).toBe("关闭");
    expect(renderer!.root.findByType("NativeDismissText").props.children).toBe("关闭");

    // Selecting option 0 and submitting must still send original header key and option.label.
    await act(() => renderer!.root.findAllByType("NativeQuestionOption")[0].props.onPress());
    await act(() => renderer!.root.findByType("NativeSubmitButton").props.onPress());
    expect(submitted).toEqual({ "Question 1": "(Recommended) #1 Dark theme" });
    expect(questions[0].header).toBe("Question 1");
    expect(questions[0].options[0].label).toBe("(Recommended) #1 Dark theme");

    await act(() => controller!.setEnabled(false));
    expect(tabTexts()).toEqual(["Question 1", "Question 2"]);
    expect(tabs()[0].props.accessibilityLabel).toBe("Question 1 of 2");
    expect(optLabels()).toEqual(["(Recommended) #1 Dark theme", "#2 Light theme"]);
    expect(inputs()[0].props.placeholder).toBe("Optional free-form answer to: Which theme do you prefer?");
    expect(renderer!.root.findByType("NativeDismissText").props.children).toBe("Dismiss");

    await act(() => controller!.setEnabled(true));
    expect(tabTexts()).toEqual(["问题 1", "问题 2"]);
    expect(optLabels()[0]).toBe("（推荐）#1 Dark theme");

    await act(() => controller!.dispose());
    expect(tabTexts()).toEqual(["Question 1", "Question 2"]);
    expect(optLabels()[0]).toBe("(Recommended) #1 Dark theme");
    expect(inputs()[0].props.placeholder).toBe("Optional free-form answer to: Which theme do you prefer?");
    expect(renderer!.root.findByType("NativeDismissText").props.children).toBe("Dismiss");
  });

  it("leaves chat content, input content and model labels unchanged", async () => {
    controller = installNative();
    await mount(rawJsx.jsxs("NativeView", { children: [
      rawJsx.jsx("NativeChat", { children: "Low Max Full access" }),
      rawJsx.jsx("NativeInput", { value: "High", placeholder: "Plan" }),
      group("claude", { model: "Max" }),
    ] }));
    expect(renderer!.root.findByType("NativeChat").props.children).toBe("Low Max Full access");
    expect(renderer!.root.findByType("NativeInput").props.value).toBe("High");
    expect(renderer!.root.findByType("NativeModel").props.label).toBe("Max");
  });

  it("does not translate model pickers sharing the same Combobox component", async () => {
    function WithModelPicker(props: Record<string, unknown>) {
      const modelAnchor = useRef(null);
      return rawJsx.jsxs("NativeView", { children: [
        rawJsx.jsx(Control, { testID: "agent-controls-model", label: "Model", value: "Max", ref: modelAnchor }),
        rawJsx.jsx(Menu, {
          anchorRef: modelAnchor, options: [{ id: "Max", label: "Max" }], open: true,
          onOpenChange: () => {}, onSelect: () => {},
        }),
      ] });
    }
    controller = installNative();
    await mount(rawJsx.jsx(WithModelPicker, {
      provider: "claude", thinkingOptions: levels, modelSelectorProviders: [],
    }));
    expect(options()).toEqual(["Max"]);
    expect(controls()[0].props.value).toBe("Max");
  });

  it("does not wrap unrelated menus or menu-item component types", () => {
    controller = installNative();
    const item = rawJsx.jsx(Option, {
      label: "Max", selected: false, active: false, onPress: () => {},
    });
    const unrelated = rawJsx.jsx(Menu, {
      anchorRef: createRef(), options: levels, open: true,
      onOpenChange: () => {}, onSelect: () => {},
    });
    expect(item.type).toBe(Option);
    expect(unrelated.type).toBe(Menu);
  });

  it("restores mounted controls and open menus when disabled, then reenables without resetting selection state", async () => {
    controller = installNative();
    await mount(group("claude"));
    await act(() => controls()[0].props.onPress());
    expect(options()[4]).toBe("最高");
    await act(() => controller!.setEnabled(false));
    expect(controls()[0].props.value).toBe("Max");
    expect(options()[4]).toBe("Max");
    await act(() => controller!.setEnabled(true));
    expect(controls()[0].props.value).toBe("最高");
    expect(options()[4]).toBe("最高");
  });

  it("restores mounted controls and original runtime exports during cleanup", async () => {
    controller = installNative();
    await mount(group("claude"));
    await act(() => controller!.dispose());
    expect(controls()[0].props.value).toBe("Max");
    expect(rawJsx.jsx).toBe(initialJsx);
  });

  it("keeps provider contexts isolated in parallel composers", async () => {
    controller = installNative();
    await mount(rawJsx.jsxs("NativeView", { children: [group("claude"), group("codex")] }));
    expect(controls().filter((node) => node.props.testID === "agent-thinking-selector")
      .map((node) => node.props.value)).toEqual(["最高", "最大"]);
  });

  it("preserves feature values, IDs and event handlers", async () => {
    const onSetFeature = vi.fn();
    const speed = {
      id: "speed", type: "select", value: "fast", label: "Speed", tooltip: "Speed: Fast",
      options: [{ id: "fast", label: "Fast" }, { id: "standard", label: "Standard" }],
    };
    let received: Record<string, unknown>;
    function FeatureGroup(props: Record<string, unknown>) {
      received = props;
      return rawJsx.jsx("NativeFeature", props);
    }
    controller = installNative();
    await mount(rawJsx.jsx(FeatureGroup, {
      provider: "codex", thinkingOptions: levels, modelSelectorProviders: [], features: [speed], onSetFeature,
    }));
    const value = (received!.features as typeof speed[])[0];
    expect(value).toEqual({
      ...speed, label: "速度", tooltip: "速度：快速",
      options: [{ id: "fast", label: "快速" }, { id: "standard", label: "标准" }],
    });
    expect(received!.onSetFeature).toBe(onSetFeature);
    expect(speed.label).toBe("Speed");
  });

  it("supports the host's manual React.createElement path", async () => {
    controller = installNative();
    await mount(rawReact.createElement(HostControls, {
      provider: "claude", thinkingOptions: levels, modelSelectorProviders: [],
    }));
    expect(controls()[0].props.value).toBe("最高");
  });

  it("replaces an earlier installation without letting old cleanup undo the new hooks", async () => {
    controller = installNative();
    const previous = controller;
    controller = installNative();
    previous.dispose();
    await mount(group("claude"));
    expect(controls()[0].props.value).toBe("最高");
  });

  it("safely reports unsupported when the client does not expose a writable render runtime", () => {
    const descriptor = Object.getOwnPropertyDescriptor(rawJsx, "jsx")!;
    Object.defineProperty(rawJsx, "jsx", { ...descriptor, writable: false });
    try {
      controller = installNative();
      expect(controller.supported).toBe(false);
      expect(rawJsx.jsxs).toBe(initialJsxs);
      expect(rawReact.createElement).toBe(initialCreate);
    } finally {
      Object.defineProperty(rawJsx, "jsx", descriptor);
    }
  });

  it("replaces brain icon with infinity for persistent thinking trigger, cached renderOption rows, and v0 iconNode, then restores on disable/dispose", async () => {
    const BRAIN_ICON_DATA = {
      name: "brain",
      size: 24,
      node: [
        ["path", { d: "M12 18V5", key: "a" }],
        ["path", { d: "M15 13a4 4 0 0 1-3-4", key: "b" }],
      ],
    };
    const CHECK_ICON_DATA = {
      name: "check",
      size: 24,
      node: [["path", { d: "M20 6 9 17l-5-5", key: "c" }]],
    };
    const LucideIconBase = forwardRef<unknown, Record<string, unknown>>(function LucideIconBase(props, _ref) {
      return rawJsx.jsx("NativeLucideSvg", props);
    });
    const ThinkingIcon = forwardRef<unknown, Record<string, unknown>>(function ThinkingIcon(props, ref) {
      return rawReact.createElement(LucideIconBase, { ref, icon: BRAIN_ICON_DATA, ...props });
    });
    const CheckIcon = forwardRef<unknown, Record<string, unknown>>(function CheckIcon(props, ref) {
      return rawReact.createElement(LucideIconBase, { ref, icon: CHECK_ICON_DATA, ...props });
    });
    const LegacyBrainIcon = (props: Record<string, unknown>) =>
      rawReact.createElement(LucideIconBase, { iconNode: BRAIN_ICON_DATA.node, ...props });

    function DensityIcon({ icon: Icon, size, color }: {
      icon: React.ComponentType<Record<string, unknown>>; size: string; color: string;
    }) {
      return rawJsx.jsx(Icon, { size: size === "md" ? 16 : 14, color, strokeWidth: 2 });
    }
    // Mirrors Paseo 0.21.6 mod 3604 `c(o)` where React Compiler caches leadingSlot across renders.
    function CachedThinkingOptionRow({ option, selected: isSelected }: {
      option: { id: string; label: string }; selected: boolean;
    }) {
      const slotRef = useRef<ReactNode>(null);
      if (slotRef.current === null) {
        slotRef.current = rawJsx.jsx(DensityIcon, { icon: ThinkingIcon, size: "md", color: "foreground" });
      }
      return rawJsx.jsxs("NativeOptionRow", {
        testID: `opt-${option.id}`,
        label: option.label,
        children: [
          slotRef.current,
          isSelected ? rawJsx.jsx(DensityIcon, { icon: CheckIcon, size: "md", color: "foregroundMuted" }) : null,
        ],
      });
    }
    function TriggerIconHost({ icon: Icon, ...props }: Record<string, any>) {
      return rawJsx.jsxs("NativeThinkingTrigger", {
        testID: props.testID,
        value: props.value,
        children: [Icon ? rawJsx.jsx(Icon, { size: 16, color: "#eee", strokeWidth: 1.75 }) : null],
      });
    }
    function NativeThinkingHost(props: Record<string, any>) {
      const anchorRef = useRef(null);
      const item = props.thinkingItems[0];
      const opts = item.choices.map((c: { value: string; label: string }) => ({ id: c.value, label: c.label }));
      const selectedChoice = item.choices.find((c: { value: string; label: string }) => c.value === item.value);
      return rawJsx.jsxs("NativeView", {
        children: [
          rawJsx.jsx(TriggerIconHost, {
            testID: item.testID, ref: anchorRef, surface: "toolbar",
            icon: item.icon, label: item.title, value: selectedChoice.label,
          }),
          rawJsx.jsx(TriggerIconHost, {
            testID: "agent-controls-thinking", surface: "sheet",
            icon: LegacyBrainIcon, label: "Thinking", value: props.legacyValue,
          }),
          rawJsx.jsx(function ThinkingMenu(menuProps: Record<string, any>) {
            return rawJsx.jsx("NativeThinkingMenu", {
              children: (menuProps.options as { id: string; label: string }[]).map((opt) =>
                rawJsx.jsx("NativeRowSlot", {
                  children: menuProps.renderOption({ option: opt, selected: opt.id === menuProps.value, onPress: () => {} }),
                }, opt.id)),
            });
          }, {
            anchorRef, options: opts, value: item.value, open: true,
            onOpenChange: () => {}, onSelect: () => {}, renderOption: item.renderOption,
          }),
        ],
      });
    }

    const renderOption = (arg: { option: { id: string; label: string }; selected: boolean }) =>
      rawJsx.jsx(CachedThinkingOptionRow, { option: arg.option, selected: arg.selected });

    const makeTree = (thinkingValue: string, legacyValue = "Persistent") => rawJsx.jsx(NativeThinkingHost, {
      provider: "codex",
      modelSelectorProviders: [],
      legacyValue,
      thinkingItems: [{
        id: "thinking",
        testID: "agent-thinking-selector",
        type: "select",
        title: "Thinking",
        icon: ThinkingIcon,
        value: thinkingValue,
        choices: [
          { value: "low", label: "Low" },
          { value: "max", label: "Max" },
          { value: "ultra", label: "Ultra" },
          { value: "persistent", label: "Persistent" },
        ],
        renderOption,
      }],
      featureItems: [],
      glyphs: { label: { size: 20 }, icon: { size: 20 } },
    });

    controller = installNative();
    await mount(makeTree("persistent", "Persistent"));

    const triggerIcons = () => renderer!.root.findAllByType("NativeThinkingTrigger")
      .map((trigger) => trigger.findByType("NativeLucideSvg").props);
    const rowIcon = (id: string) =>
      renderer!.root.findByProps({ testID: `opt-${id}` }).findAllByType("NativeLucideSvg");

    // Active persistent trigger uses INFINITY_ICON_DATA while preserving size/color/strokeWidth.
    expect(triggerIcons()[0]).toMatchObject({
      icon: INFINITY_ICON_DATA, size: 16, color: "#eee", strokeWidth: 1.75,
    });
    // Standalone legacy v0 iconNode trigger also switches to INFINITY_ICON_NODE.
    expect(triggerIcons()[1]).toMatchObject({
      iconNode: INFINITY_ICON_NODE, size: 16, color: "#eee", strokeWidth: 1.75,
    });

    // Only the persistent option row uses infinity; other rows keep brain and selected check stays check.
    expect(rowIcon("low")[0].props.icon).toBe(BRAIN_ICON_DATA);
    expect(rowIcon("max")[0].props.icon).toBe(BRAIN_ICON_DATA);
    expect(rowIcon("ultra")[0].props.icon).toBe(BRAIN_ICON_DATA);
    expect(rowIcon("persistent")).toHaveLength(2);
    expect(rowIcon("persistent")[0].props.icon).toBe(INFINITY_ICON_DATA);
    expect(rowIcon("persistent")[1].props.icon).toBe(CHECK_ICON_DATA);

    // Switching selected value to "max" reverts trigger to brain while keeping persistent row as infinity.
    await act(() => { renderer!.update(makeTree("max", "Max")); });
    expect(triggerIcons()[0].icon).toBe(BRAIN_ICON_DATA);
    expect(triggerIcons()[1].iconNode).toBe(BRAIN_ICON_DATA.node);
    expect(rowIcon("max")[0].props.icon).toBe(BRAIN_ICON_DATA);
    expect(rowIcon("persistent")[0].props.icon).toBe(INFINITY_ICON_DATA);

    // Switch back to persistent, then disable / re-enable / dispose.
    await act(() => { renderer!.update(makeTree("persistent", "Persistent")); });
    expect(triggerIcons()[0].icon).toBe(INFINITY_ICON_DATA);
    expect(rowIcon("persistent")[0].props.icon).toBe(INFINITY_ICON_DATA);

    await act(() => controller!.setEnabled(false));
    expect(triggerIcons()[0].icon).toBe(BRAIN_ICON_DATA);
    expect(triggerIcons()[1].iconNode).toBe(BRAIN_ICON_DATA.node);
    expect(rowIcon("persistent")[0].props.icon).toBe(BRAIN_ICON_DATA);

    await act(() => controller!.setEnabled(true));
    expect(triggerIcons()[0].icon).toBe(INFINITY_ICON_DATA);
    expect(triggerIcons()[1].iconNode).toBe(INFINITY_ICON_NODE);
    expect(rowIcon("persistent")[0].props.icon).toBe(INFINITY_ICON_DATA);

    await act(() => controller!.dispose());
    expect(triggerIcons()[0].icon).toBe(BRAIN_ICON_DATA);
    expect(triggerIcons()[1].iconNode).toBe(BRAIN_ICON_DATA.node);
    expect(rowIcon("persistent")[0].props.icon).toBe(BRAIN_ICON_DATA);
  });

  it("does not remove a later plugin's hook when this plugin is unloaded", () => {
    controller = installNative();
    const ours = rawJsx.jsx;
    const later = (...args: unknown[]) => ours(...args);
    rawJsx.jsx = later;
    controller.dispose();
    expect(rawJsx.jsx).toBe(later);
    expect(rawReact.createElement).toBe(initialCreate);
    rawJsx.jsx = initialJsx;
  });
});

/**
 * Paseo 0.23.0 folds effort, features and permission mode into one mobile drawer:
 * CompactModelSheetShell -> renderSheet -> AgentSettingsDrawer -> AgentSheetHome or
 * AgentSheetSelectPage. Component names, props and test IDs follow the released host.
 */
describe("Paseo 0.23.0 mobile settings drawer", () => {
  type Item = Record<string, any>;
  // Look the factories up on every call: the adapter replaces them on the module.
  const jsx = (type: unknown, props: Item, key?: string) => rawJsx.jsx(type, props, key);
  const jsxs = (type: unknown, props: Item, key?: string) => rawJsx.jsxs(type, props, key);
  const sheetText = (value: unknown, key?: string) => jsx("NativeSheetText", { children: value }, key);

  const BRAIN = {
    name: "brain", size: 24,
    node: [["path", { d: "M12 18V5", key: "a" }], ["path", { d: "M15 13a4 4 0 0 1-3-4", key: "b" }]],
  };
  const LucideIcon = (props: Item) => jsx("NativeLucideSvg", props);
  const Brain = (props: Item) => rawReact.createElement(LucideIcon, { icon: BRAIN, ...props });
  const Zap = (props: Item) => jsx("NativeBolt", props);
  const ListTodo = (props: Item) => jsx("NativeListTodo", props);
  const ComposerControlIcon = ({ item, size }: Item) => jsx(item.icon, { size, color: "muted", strokeWidth: 2 });

  const SettingsSection = ({ title, leading, testID, children }: Item) => jsxs("NativeSection", {
    testID, children: [leading, sheetText(title), children],
  });
  const SettingsDetailRow = ({ label, summary, leading, ...row }: Item) => jsxs("NativeDetailRow", {
    ...row, children: [leading, sheetText(label), sheetText(summary)],
  });
  const SettingsSwitch = ({ label, leading, ...row }: Item) => jsxs("NativeSwitchRow", {
    ...row, children: [leading, sheetText(label)],
  });
  const RadioRow = ({ label, leading, ...row }: Item) => jsxs("NativeRadioRow", {
    ...row, accessibilityLabel: label, children: [leading, sheetText(label)],
  });
  // Both controls report option IDs and reuse the item's own test ID.
  const SteppedSlider = ({ options: steps, accessibilityLabel, testID }: Item) => jsxs("NativeSlider", {
    accessibilityLabel, testID, children: [sheetText(steps[0].label), sheetText(steps.at(-1).label)],
  });
  const SegmentedControl = ({ options: pills, testID }: Item) => jsx("NativePills", {
    testID, children: pills.map((pill: Item) => sheetText(pill.label, pill.value)),
  });

  // The host ranks option IDs to decide whether effort levels can share a slider.
  const RANKS: Record<string, number> = {
    auto: 0, off: 1, minimal: 2, low: 3, medium: 4, high: 5, xhigh: 6, max: 7, ultra: 7,
  };
  function layoutOf(item: Item): "slider" | "pills" | "subpage" | "switch" {
    if (item.type === "toggle") return "switch";
    const ranks: number[] = item.choices.map((choice: Item) => RANKS[choice.value.toLowerCase()] ?? -1);
    if (item.id === "thinking" && ranks.every((rank, i) => rank > (ranks[i - 1] ?? -1))) return "slider";
    return item.choices.length > 7 ? "subpage" : "pills";
  }
  function formatAgentModeLabel({ id, label }: Item): string {
    const words = (label ?? id).replace(label == null ? /[_-]+/g : /_+/g, " ")
      .replace(/([a-z])([A-Z])/g, "$1 $2").trim();
    return words.charAt(0).toUpperCase() + words.slice(1).toLowerCase();
  }

  function SheetBlock({ item, disabled, onOpenSelect }: Item) {
    const icon = jsx(ComposerControlIcon, { item, size: 16 });
    const { testID, title, value, onChange, accessibilityLabel } = item;
    if (item.type === "toggle") {
      return jsx(SettingsSwitch, { label: title, leading: icon, value, onValueChange: onChange, disabled, testID });
    }
    const steps = item.choices.map((choice: Item) => ({ ...choice, testID: `${testID}-${choice.value}` }));
    const current = item.choices.find((choice: Item) => choice.value === value)?.label ?? title;
    switch (layoutOf(item)) {
      case "slider":
        return jsxs("NativeSliderCard", { children: [icon, sheetText(title), sheetText(current),
          jsx(SteppedSlider, { options: steps, value, onValueChange: onChange, disabled, accessibilityLabel, testID }),
        ] });
      case "pills":
        return jsx(SettingsSection, { title, leading: icon, testID: `${testID}-section`,
          children: jsx(SegmentedControl, { options: steps, value, onValueChange: onChange, testID }) });
      default:
        return jsx(SettingsDetailRow, { label: title, summary: current, leading: icon, disabled,
          accessibilityLabel, testID, onPress: () => onOpenSelect(item.id) });
    }
  }
  function ModeRadioRow({ mode, modeControl: control }: Item) {
    return jsx(RadioRow, {
      label: formatAgentModeLabel(mode), selected: mode.id === control.selectedModeId,
      testID: `mode-option-${mode.id}`, onPress: () => control.onSelectMode(mode.id),
    });
  }
  function SelectChoiceRow({ item, choice, onPicked }: Item) {
    return item.renderOption({
      option: { id: choice.value, label: choice.label }, selected: choice.value === item.value, active: false,
      onPress: () => { item.onChange(choice.value); onPicked(); },
    });
  }
  function AgentSheetHome({ controls: sheet, disabled, topCard, onOpenSelect }: Item) {
    return jsxs("NativeSheetPage", { testID: "agent-controls-settings-list", children: [
      topCard,
      [...sheet.thinkingItems, ...sheet.featureItems].map((item) =>
        jsx(SheetBlock, { item, disabled, onOpenSelect }, item.id)),
      jsx(SettingsSection, { title: "模式", children: jsx("NativeCard", {
        testID: "mode-control", children: sheet.modeControl.modeOptions.map((mode: Item) =>
          jsx(ModeRadioRow, { mode, modeControl: sheet.modeControl }, mode.id)),
      }) }),
    ] });
  }
  function AgentSheetSelectPage({ controlId, controls: sheet, onPicked }: Item) {
    const item = [...sheet.thinkingItems, ...sheet.featureItems].find((entry) => entry.id === controlId);
    return jsx("NativeSheetPage", { testID: "agent-controls-select-page", children: item.choices
      .map((choice: Item) => jsx(SelectChoiceRow, { item, choice, onPicked }, choice.value)) });
  }

  // Native sheets render through a root-level portal host, outside every provider
  // around the trigger, so the adapter's scope context does not reach them.
  let sheetContent: ReactNode = null;
  const sheetListeners = new Set<() => void>();
  function publishSheet(content: ReactNode) {
    sheetContent = content;
    for (const notify of sheetListeners) notify();
  }
  function subscribeSheet(notify: () => void) {
    sheetListeners.add(notify);
    return () => { sheetListeners.delete(notify); };
  }
  const PortalHost = () => jsx("NativeSheetRoot", {
    children: useSyncExternalStore(subscribeSheet, () => sheetContent),
  });
  function AdaptiveModalSheet({ children }: { children?: ReactNode }) {
    useLayoutEffect(() => {
      publishSheet(children);
      return () => publishSheet(null);
    }, [children]);
    return null;
  }

  function AgentSettingsDrawer({ controls: sheet, disabled, selectedModelLabel }: Item) {
    const [controlId, setControlId] = useState<string | null>(null);
    return jsx(AdaptiveModalSheet, { children: controlId === null
      ? jsx(AgentSheetHome, {
        controls: sheet, disabled, onOpenSelect: setControlId,
        topCard: jsx(SettingsDetailRow, {
          label: "模型", summary: selectedModelLabel, testID: "agent-controls-model",
        }),
      })
      : jsx(AgentSheetSelectPage, {
        controlId, controls: sheet, query: "", disabled, onPicked: () => setControlId(null),
      }) });
  }
  function ModelSheetTrigger({ modelLabel, thinkingLabel, onPress }: Item) {
    return jsxs("NativeModelTrigger", { onPress, children: [
      jsx(WordBoundaryModelLabel, {
        testID: "combined-model-selector-model-label", text: modelLabel, style: modelTextStyle, widthScope: "24:0:full",
      }),
      jsx("NativeEffortLabel", { testID: "combined-model-selector-thinking-label", children: thinkingLabel }),
    ] });
  }
  function CompactModelSheetShell({ triggerLabel, thinkingLabel, renderSheet }: Item) {
    const [open, setOpen] = useState(false);
    return jsxs(React.Fragment, { children: [
      jsx(ModelSheetTrigger, { modelLabel: triggerLabel, thinkingLabel, onPress: () => setOpen(!open) }),
      renderSheet({ visible: open, isMounted: open, onClose: () => setOpen(false), onDismiss: () => {} }),
    ] });
  }
  function mobileComposer(provider: string, thinkingLabel: string, sheet: Item) {
    return jsxs(React.Fragment, { children: [
      jsx(CompactModelSheetShell, {
        targetKey: "agent", selectedProvider: provider, triggerLabel: routedModel, selectedModelLabel: routedModel,
        thinkingLabel, effortKeys: null, disabled: false, serverId: null, showLabels: true,
        renderSheet: ({ isMounted, ...state }: Item) => isMounted ? jsx(AgentSettingsDrawer, {
          ...state, providers: [], selectedProvider: provider, selectedModel: "model",
          selectedModelLabel: routedModel, disabled: false, controls: sheet, onSelect: () => {},
        }) : null,
      }),
      jsx(PortalHost, {}),
    ] });
  }

  const choicesOf = (labels: Record<string, string>) =>
    Object.entries(labels).map(([value, label]) => ({ value, label }));
  // React Compiler caches the leading icon of an option row across renders.
  function ThinkingOptionRow({ option, selected: isSelected, onPress }: Item) {
    const icon = useRef<ReactNode>(null);
    icon.current ??= jsx(Brain, { size: 16 });
    return jsx(RadioRow, { label: option.label, leading: icon.current, selected: isSelected, onPress });
  }
  function thinkingItem(value: string, labels: Record<string, string>): Item {
    return {
      id: "thinking", type: "select", testID: "agent-controls-thinking", title: "思考", icon: Brain, value,
      choices: choicesOf(labels), accessibilityLabel: `选择思考选项（${labels[value]}）`,
      onChange: (id: string) => selected.push(id),
      renderOption: (args: Item) => jsx(ThinkingOptionRow, args),
    };
  }
  function speedItem(value: string, labels: Record<string, string>): Item {
    return {
      id: "feature-service_tier", type: "select", testID: "agent-feature-service_tier", title: "Speed",
      tooltip: "Select speed", icon: Zap, value, choices: choicesOf(labels),
      onChange: (id: string) => selected.push(id),
    };
  }
  function modeControl(provider: string, modeOptions: Item[], selectedModeId: string): Item {
    return {
      provider, providerDefinitions: [], modeOptions, selectedModeId, disabled: false,
      onSelectMode: (id: string) => selected.push(id),
    };
  }

  const openDrawer = () => act(() => renderer!.root.findByType("NativeModelTrigger").props.onPress());
  const effort = () => renderer!.root.findByType("NativeEffortLabel").props.children;
  const drawerTexts = () => renderer!.root.findAllByType("NativeSheetText").map((node) => node.props.children);
  const thinkingIcons = () => renderer!.root.findAllByType("NativeLucideSvg").map((node) => node.props.icon);
  const bolts = () => renderer!.root.findAllByType("NativeBolt");
  const pressRows = async () => {
    for (const row of renderer!.root.findAllByType("NativeRadioRow")) await act(() => row.props.onPress());
  };
  /**
   * Check the mounted tree while translated, disabled, enabled again and disposed.
   * Unloading restores the host's element types, which remounts whatever they own,
   * so a page inside the drawer has to be opened again before its last check.
   */
  async function expectLifecycle(translated: () => void, original: () => void, reopen?: () => unknown) {
    translated();
    await act(() => controller!.setEnabled(false));
    original();
    await act(() => controller!.setEnabled(true));
    translated();
    await act(() => controller!.dispose());
    await reopen?.();
    original();
  }

  it("translates the folded trigger without onSelect and keeps its routed model on one line", async () => {
    controller = installNative();
    await mount(mobileComposer("antigravity", "Extra", {
      thinkingItems: [], featureItems: [], modeControl: modeControl("antigravity", [], ""),
    }));
    const testID = "combined-model-selector-model-label";
    await expectLifecycle(() => {
      expect(effort()).toBe("极高");
      expect(renderer!.root.findByType("NativeText").props).toEqual({
        testID, style: modelTextStyle, numberOfLines: 1, ellipsizeMode: "tail", children: routedModel,
      });
      expect(renderer!.root.findAllByType("WordBoundaryLabel")).toHaveLength(0);
    }, () => {
      expect(effort()).toBe("Extra");
      expect(renderer!.root.findByType("WordBoundaryLabel").props).toEqual({
        testID, style: modelTextStyle, text: routedModel, widthScope: "24:0:full",
      });
      expect(renderer!.root.findAllByType("NativeText")).toHaveLength(0);
    });
  });

  it("localizes the Antigravity slider and modes that only carry an ID", async () => {
    const modes = [
      { id: "default", label: "Default" }, { id: "accept-edits" }, { id: "auto", label: "Auto" },
      { id: "plan", label: "Plan" }, { id: "full-access" }, { id: "team-review" },
    ];
    controller = installNative();
    await mount(mobileComposer("antigravity", "Extra", {
      thinkingItems: [thinkingItem("xhigh", { low: "Low", medium: "Medium", high: "High", xhigh: "Extra" })],
      featureItems: [], modeControl: modeControl("antigravity", modes, "full-access"),
    }));
    await openDrawer();

    expect(renderer!.root.findByType(SteppedSlider).props).toMatchObject({
      value: "xhigh", accessibilityLabel: "选择思考选项（极高）",
      options: [
        { value: "low", label: "轻度" }, { value: "medium", label: "中" },
        { value: "high", label: "高" }, { value: "xhigh", label: "极高" },
      ],
    });
    // Unlabelled modes gain a label only when their displayed ID has a translation.
    const received = renderer!.root.findAllByType(ModeRadioRow).map((node) => node.props.mode);
    expect(received[1]).toEqual({ id: "accept-edits", label: "自动接受编辑" });
    expect(received[4]).toEqual({ id: "full-access", label: "完全访问" });
    expect(received[5]).toBe(modes[5]);
    expect(modes[1]).toEqual({ id: "accept-edits" });

    await act(() => renderer!.root.findByType(SteppedSlider).props.onValueChange("low"));
    await pressRows();
    expect(selected).toEqual(["low", ...modes.map((mode) => mode.id)]);

    await expectLifecycle(() => expect(drawerTexts()).toEqual([
      "模型", routedModel, "思考", "极高", "轻度", "极高",
      "模式", "默认", "自动接受编辑", "自动", "计划", "完全访问", "Team review",
    ]), () => expect(drawerTexts()).toEqual([
      "模型", routedModel, "思考", "Extra", "Low", "Extra",
      "模式", "Default", "Accept edits", "Auto", "Plan", "Full access", "Team review",
    ]));
  });

  it("keeps Claude wording in a sheet mounted outside the trigger's scope", async () => {
    controller = installNative();
    await mount(mobileComposer("claude", "Low", {
      thinkingItems: [thinkingItem("low", {
        low: "Low", medium: "Medium", high: "High", xhigh: "Extra high", max: "Max",
      })],
      featureItems: [{
        id: "feature-fast_mode", type: "toggle", testID: "agent-feature-fast_mode", title: "Fast",
        tooltip: "Toggle fast mode", icon: Zap, value: false, onChange: () => {},
      }],
      modeControl: modeControl("claude", [
        { id: "plan", label: "Plan Mode" }, { id: "default", label: "Always Ask" },
        { id: "acceptEdits", label: "Accept File Edits" }, { id: "bypassPermissions", label: "Bypass" },
      ], "default"),
    }));
    await openDrawer();
    expect(renderer!.root.findByType(SettingsSwitch).props.value).toBe(false);
    await expectLifecycle(() => {
      expect(effort()).toBe("低");
      expect(drawerTexts()).toEqual([
        "模型", routedModel, "思考", "低", "低", "最高", "快速",
        "模式", "计划模式", "始终询问", "自动接受文件编辑", "跳过权限确认",
      ]);
    }, () => {
      expect(effort()).toBe("Low");
      expect(drawerTexts()).toEqual([
        "模型", routedModel, "思考", "Low", "Low", "Max", "Fast",
        "模式", "Plan mode", "Always ask", "Accept file edits", "Bypass",
      ]);
    });
  });

  it("never translates a selected option ID that matches an English label", async () => {
    controller = installNative();
    await mount(mobileComposer("custom", "High", {
      thinkingItems: [thinkingItem("High", { Low: "Low", Medium: "Medium", High: "High" })],
      featureItems: [speedItem("Fast", { Standard: "Standard", Fast: "Fast" })],
      modeControl: modeControl("custom", [{ id: "Plan", label: "Plan" }], "Plan"),
    }));
    await openDrawer();
    const slider = renderer!.root.findByType(SteppedSlider).props;
    expect(slider.value).toBe("High");
    expect(slider.options.map((step: Item) => [step.value, step.label]))
      .toEqual([["Low", "轻度"], ["Medium", "中"], ["High", "高"]]);
    const pills = renderer!.root.findByType(SegmentedControl).props;
    expect(pills.value).toBe("Fast");
    expect(pills.options.map((pill: Item) => [pill.value, pill.label]))
      .toEqual([["Standard", "标准"], ["Fast", "快速"]]);
    expect(renderer!.root.findByProps({ testID: "mode-option-Plan" }).props.selected).toBe(true);
  });

  // New-workspace drafts hand the drawer items that an outer group already translated.
  function DraftControls({ provider, displayThinking, ...sheet }: Item) {
    return mobileComposer(provider, displayThinking, sheet);
  }
  it.each(["running agent", "draft"])("shows one infinity and exactly two bolts for a Codex %s", async (path) => {
    const effortLabels = {
      low: "Low", medium: "Medium", high: "High", xhigh: "Extra high", max: "Max", ultra: "Ultra", persistent: "Persistent",
    };
    const tree = (level: keyof typeof effortLabels, speed: string) => {
      const sheet = {
        thinkingItems: [thinkingItem(level, effortLabels)],
        featureItems: [speedItem(speed, { default: "Normal", priority: "Fast", ultrafast: "Ultrafast" }), {
          id: "feature-plan_mode", type: "toggle", testID: "agent-feature-plan_mode", title: "Plan",
          tooltip: "Toggle plan mode", icon: ListTodo, value: false, onChange: () => {},
        }],
        modeControl: modeControl("codex", [
          { id: "auto", label: "Default Permissions" }, { id: "full-access", label: "Full Access" },
        ], "auto"),
      };
      return path === "draft"
        ? jsx(DraftControls, {
          provider: "codex", modelSelectorProviders: [], displayThinking: effortLabels[level], ...sheet,
        })
        : mobileComposer("codex", effortLabels[level], sheet);
    };
    controller = installNative();
    await mount(tree("persistent", "ultrafast"));
    await openDrawer();
    expect(renderer!.root.findAllByType(SegmentedControl).map((node) => node.props.value))
      .toEqual(["persistent", "ultrafast"]);

    await act(() => renderer!.update(tree("max", "priority")));
    expect(thinkingIcons()).toEqual([BRAIN]);
    expect(bolts()).toHaveLength(1);
    await act(() => renderer!.update(tree("persistent", "ultrafast")));

    await expectLifecycle(() => {
      expect(effort()).toBe("持久");
      expect(thinkingIcons()).toEqual([INFINITY_ICON_DATA]);
      expect(bolts().map((bolt) => bolt.props.fill)).toEqual([undefined, "muted"]);
      expect(drawerTexts()).toEqual([
        "模型", routedModel, "思考", "轻度", "中", "高", "极高", "最大", "极致", "持久",
        "速度", "普通", "快速", "超级快速", "计划", "模式", "默认权限", "完全访问",
      ]);
    }, () => {
      expect(effort()).toBe("Persistent");
      expect(thinkingIcons()).toEqual([BRAIN]);
      expect(bolts()).toHaveLength(1);
      expect(drawerTexts()).toEqual([
        "模型", routedModel, "思考", "Low", "Medium", "High", "Extra high", "Max", "Ultra", "Persistent",
        "Speed", "Normal", "Fast", "Ultrafast", "Plan", "模式", "Default permissions", "Full access",
      ]);
    }, path === "draft" ? openDrawer : undefined);
  });

  it("localizes the second-level effort page, its Persistent icon and the row that opens it", async () => {
    const labels = {
      auto: "Auto", off: "Off", minimal: "Minimal", low: "Low", medium: "Medium",
      high: "High", xhigh: "Extra high", max: "Max", persistent: "Persistent",
    };
    controller = installNative();
    await mount(mobileComposer("omp", "Persistent", {
      thinkingItems: [thinkingItem("persistent", labels)], featureItems: [],
      modeControl: modeControl("omp", [{ id: "write", label: "Write Approval" }], "write"),
    }));
    await openDrawer();
    const row = () => renderer!.root.findByType("NativeSheetPage")
      .findAllByType("NativeDetailRow").find((node) => node.props.testID === "agent-controls-thinking")!;
    expect(drawerTexts()).toEqual(["模型", routedModel, "思考", "持久", "模式", "写入审批"]);
    expect(row().props.accessibilityLabel).toBe("选择思考选项（持久）");
    expect(thinkingIcons()).toEqual([INFINITY_ICON_DATA]);

    // Picking a level reports its ID and returns to the first page.
    const openLevels = () => act(() => row().props.onPress());
    await openLevels();
    await act(() => renderer!.root.findAllByType("NativeRadioRow")[3].props.onPress());
    expect(selected).toEqual(["low"]);
    await openLevels();

    const brains = Object.keys(labels).slice(1).map(() => BRAIN);
    await expectLifecycle(() => {
      expect(drawerTexts()).toEqual(["自动", "关闭", "最低", "轻度", "中", "高", "极高", "最大", "持久"]);
      expect(thinkingIcons()).toEqual([...brains, INFINITY_ICON_DATA]);
    }, () => {
      expect(drawerTexts()).toEqual(Object.values(labels));
      expect(thinkingIcons()).toEqual([...brains, BRAIN]);
    }, openLevels);
  });
});

describe("GPUI desktop native compatibility", () => {
  const theme: PluginSurfaceProps["theme"] = {
    colors: {
      surface0: "#fff", foreground: "#111", foregroundMuted: "#555", border: "#ddd",
    },
  } as PluginSurfaceProps["theme"];
  const allSettingsText = (tree: ReactTestRenderer) => tree.root
    .findAllByType("NativeText")
    .map((node) => {
      const value = node.props.children;
      return Array.isArray(value) ? value.join("") : String(value ?? "");
    })
    .join("\n");

  it("re-renders mounted controls, agent-pane-subtitle and subagents-track-row-facts on async refresh and splits Claude vs Codex/Antigravity", async () => {
    const providers = new Map<string, string>();
    const MemoPaneSubtitle = memo(function MemoPaneSubtitle({
      serverId: _serverId, agentId: _agentId, text,
    }: { serverId: string; agentId: string; text: string }) {
      return rawJsx.jsx("NativeText", { testID: "agent-pane-subtitle", children: text });
    });
    function ProviderlessControls(props: Record<string, any>) {
      return rawJsx.jsx("NativeProviderlessControls", {
        tag: props.tag,
        labels: props.thinkingItems[0].choices.map((choice: { label: string }) => choice.label),
      });
    }
    function AgentPane({ serverId, agentId }: { serverId: string; agentId: string }) {
      return rawJsx.jsxs("NativeView", {
        children: [
          rawJsx.jsx(MemoPaneSubtitle, {
            serverId,
            agentId,
            text: "Custom Alias · Low · Full access · 40k / 200k tokens (20%)",
          }),
          rawJsx.jsx(ProviderlessControls, {
            tag: "inherited",
            modelSelectorProviders: [],
            thinkingItems: [{
              id: "thinking",
              type: "select",
              testID: "agent-thinking-selector",
              title: "Thinking",
              value: "max",
              choices: [
                { value: "low", label: "Low" },
                { value: "max", label: "Max" },
                { value: "ultra", label: "Ultra code" },
              ],
            }],
            featureItems: [],
          }),
          rawJsx.jsx("NativeText", {
            testID: "subagents-track-row-facts-sub-claude",
            children: "Custom Worker · Max · Accept edits · 10k / 200k tokens (5%)",
          }),
          rawJsx.jsx("NativeText", {
            testID: "subagents-track-row-facts-sub-codex",
            children: "Custom Worker · Low · Full access · 10k / 200k tokens (5%)",
          }),
        ],
      });
    }

    controller = installNative((agentId) => providers.get(agentId));
    expect(controller.getEnabled()).toBe(true);

    await mount(rawJsx.jsxs("NativeView", {
      children: [
        rawJsx.jsx(AgentPane, { serverId: "srv-local", agentId: "ag-main" }),
        rawJsx.jsx(ProviderlessControls, {
          tag: "direct-agentId",
          agentId: "ag-direct",
          modelSelectorProviders: [],
          thinkingItems: [{
            id: "thinking",
            type: "select",
            testID: "agent-thinking-selector",
            title: "Thinking",
            value: "low",
            choices: [
              { value: "low", label: "Low" },
              { value: "max", label: "Max" },
              { value: "ultra", label: "Ultra" },
            ],
          }],
          featureItems: [],
        }),
      ],
    }));

    const textById = (testID: string) => renderer!.root
      .findAllByType("NativeText")
      .find((node) => node.props.testID === testID)!.props.children;
    const labelsByTag = (tag: string) => renderer!.root
      .findAllByType("NativeProviderlessControls")
      .find((node) => node.props.tag === tag)!.props.labels;

    // Before async subscription snapshot populates providers, Codex/default wording is used.
    expect(textById("agent-pane-subtitle"))
      .toBe("Custom Alias · 轻度 · 完全访问 · 40k / 200k tokens (20%)");
    expect(textById("subagents-track-row-facts-sub-claude"))
      .toBe("Custom Worker · 最大 · 自动接受编辑 · 10k / 200k tokens (5%)");
    expect(textById("subagents-track-row-facts-sub-codex"))
      .toBe("Custom Worker · 轻度 · 完全访问 · 10k / 200k tokens (5%)");
    expect(labelsByTag("inherited")).toEqual(["轻度", "最大", "极致"]);
    expect(labelsByTag("direct-agentId")).toEqual(["轻度", "最大", "极致"]);

    // Async snapshot populates providers and calls refresh() while enabled remains true.
    providers.set("ag-main", "claude");
    providers.set("ag-direct", "claude");
    providers.set("sub-claude", "claude");
    providers.set("sub-codex", "codex");
    await act(() => { controller!.refresh(); });
    expect(controller.getEnabled()).toBe(true);

    expect(textById("agent-pane-subtitle"))
      .toBe("Custom Alias · 低 · 完全访问 · 40k / 200k tokens (20%)");
    expect(textById("subagents-track-row-facts-sub-claude"))
      .toBe("Custom Worker · 最高 · 自动接受编辑 · 10k / 200k tokens (5%)");
    // Codex subagent inside a Claude parent pane must keep Codex wording ("轻度").
    expect(textById("subagents-track-row-facts-sub-codex"))
      .toBe("Custom Worker · 轻度 · 完全访问 · 10k / 200k tokens (5%)");
    expect(labelsByTag("inherited")).toEqual(["低", "最高", "Ultracode"]);
    expect(labelsByTag("direct-agentId")).toEqual(["低", "最高", "Ultracode"]);

    // Switching ag-main to antigravity updates pane subtitle & inherited controls without touching sub-claude.
    providers.set("ag-main", "antigravity");
    await act(() => { controller!.refresh(); });
    expect(textById("agent-pane-subtitle"))
      .toBe("Custom Alias · 轻度 · 完全访问 · 40k / 200k tokens (20%)");
    expect(labelsByTag("inherited")).toEqual(["轻度", "最大", "极致"]);
    expect(textById("subagents-track-row-facts-sub-claude"))
      .toBe("Custom Worker · 最高 · 自动接受编辑 · 10k / 200k tokens (5%)");

    // Disable -> restore English; re-enable -> keep latest provider split; dispose -> restore English.
    await act(() => { controller!.setEnabled(false); });
    expect(textById("agent-pane-subtitle"))
      .toBe("Custom Alias · Low · Full access · 40k / 200k tokens (20%)");
    expect(textById("subagents-track-row-facts-sub-claude"))
      .toBe("Custom Worker · Max · Accept edits · 10k / 200k tokens (5%)");
    expect(labelsByTag("direct-agentId")).toEqual(["Low", "Max", "Ultra"]);

    await act(() => { controller!.setEnabled(true); });
    expect(textById("agent-pane-subtitle"))
      .toBe("Custom Alias · 轻度 · 完全访问 · 40k / 200k tokens (20%)");
    expect(textById("subagents-track-row-facts-sub-claude"))
      .toBe("Custom Worker · 最高 · 自动接受编辑 · 10k / 200k tokens (5%)");
    expect(labelsByTag("direct-agentId")).toEqual(["低", "最高", "Ultracode"]);

    await act(() => { controller!.dispose(); });
    expect(textById("agent-pane-subtitle"))
      .toBe("Custom Alias · Low · Full access · 40k / 200k tokens (20%)");
    expect(labelsByTag("direct-agentId")).toEqual(["Low", "Max", "Ultra"]);
  });

  it("mounts zero tablet measurement probes on GPUI desktop toolbars while translating controls, menus and tooltips", async () => {
    function GpuiDesktopToolbar(props: Record<string, any>) {
      const speedAnchor = useRef(null);
      const modeAnchor = useRef(null);
      const thinking = props.thinkingItems[0];
      const speed = props.featureItems[0];
      const plan = props.featureItems[1];
      return rawJsx.jsxs("NativeView", {
        children: [
          rawJsx.jsx(Control, {
            testID: thinking.testID,
            surface: "toolbar",
            label: thinking.title,
            value: thinking.choices[0].label,
            tooltip: thinking.tooltip,
          }),
          rawJsx.jsx(Control, {
            testID: speed.testID,
            ref: speedAnchor,
            surface: "toolbar",
            label: speed.title,
            value: speed.choices[0].label,
            tooltip: speed.tooltip,
          }),
          rawJsx.jsx(Menu, {
            anchorRef: speedAnchor,
            options: speed.choices.map((c: { value: string; label: string }) => ({ id: c.value, label: c.label })),
            value: speed.value,
            open: true,
            onOpenChange: () => {},
            onSelect: () => {},
            header: { title: "Speed" },
          }),
          rawJsx.jsx(Control, {
            testID: plan.testID,
            surface: "toolbar",
            label: plan.title,
            tooltip: plan.tooltip,
          }),
          rawJsx.jsx(Control, {
            testID: "mode-control",
            ref: modeAnchor,
            surface: "toolbar",
            label: "Mode",
            value: props.modeControl.modeOptions[0].label,
          }),
          rawJsx.jsx(Menu, {
            anchorRef: modeAnchor,
            options: props.modeControl.modeOptions,
            value: props.modeControl.selectedModeId,
            open: true,
            onOpenChange: () => {},
            onSelect: () => {},
            header: { title: "Mode", search: { placeholder: "Search modes...", onChange: () => {} } },
          }),
        ],
      });
    }

    controller = installNative();
    await mount(rawJsx.jsx(GpuiDesktopToolbar, {
      provider: "codex",
      modelSelectorProviders: [],
      thinkingItems: [{
        id: "thinking",
        type: "select",
        testID: "agent-thinking-selector",
        title: "Thinking",
        tooltip: "Select thinking option (Extra high)",
        value: "xhigh",
        choices: [{ value: "xhigh", label: "Extra high" }],
      }],
      featureItems: [
        {
          id: "feature-service_tier",
          type: "select",
          testID: "agent-feature-service_tier",
          title: "Speed",
          tooltip: "Speed: Fast",
          value: "priority",
          choices: [{ value: "priority", label: "Fast" }, { value: "default", label: "Standard" }],
        },
        {
          id: "feature-plan_mode",
          type: "toggle",
          testID: "agent-feature-plan_mode",
          title: "Plan",
          tooltip: "Toggle plan mode",
          value: false,
        },
      ],
      modeControl: {
        modeOptions: [{ id: "full-access", label: "Full access" }],
        selectedModeId: "full-access",
      },
      glyphs: { icon: { size: 20 }, label: { size: 20 } },
      presentation: {
        showCarets: true,
        showThinkingLabel: true,
        showModeLabel: true,
        foldControls: false,
        aggregateFeatures: false,
      },
    }));

    // Zero tablet probes injected into the GPUI desktop toolbar container.
    expect(renderer!.root.findAllByProps({ testID: "agent-controls-zh-toolbar-measure" })).toHaveLength(0);
    expect(controls().map((node) => ({
      testID: node.props.testID,
      label: node.props.label,
      value: node.props.value,
      tooltip: node.props.tooltip,
    }))).toEqual([
      { testID: "agent-thinking-selector", label: "思考强度", value: "极高", tooltip: "选择思考强度（极高）" },
      { testID: "agent-feature-service_tier", label: "速度", value: "快速", tooltip: "速度：快速" },
      { testID: "agent-feature-plan_mode", label: "计划", value: undefined, tooltip: "切换计划模式" },
      { testID: "mode-control", label: "模式", value: "完全访问", tooltip: undefined },
    ]);
    const menus = renderer!.root.findAllByType("NativeMenu");
    expect(menus[0].props.header.title).toBe("速度");
    expect(menus[1].props.header.title).toBe("模式");
    expect(menus[1].props.header.search.placeholder).toBe("搜索模式…");
    expect(options()).toEqual(["快速", "标准", "完全访问"]);
  });

  it.each(["macos", "windows", "linux"])(
    "renders GPUI desktop settings copy for Platform.OS=%s even when layout.platform is web, and toggles translation",
    async (os) => {
      nativePlatform.OS = os;
      controller = installNative();
      const Settings = createSettingsScreen(controller);
      let settingsRenderer: ReactTestRenderer | undefined;
      try {
        await act(() => {
          settingsRenderer = create(React.createElement(Settings, {
            theme,
            host: { id: "local", label: "Local" },
            layout: { compact: false, platform: "web" },
          }));
        });
        const copy = allSettingsText(settingsRenderer!);
        expect(copy).toContain("原生端开关在当前运行期间有效，重新启动后默认开启。");
        expect(copy).not.toContain("开关保存在当前客户端。");
        expect(copy).toContain("安装或更新后，请切换会话或重新进入当前会话，让已渲染的控件刷新。");
        expect(copy).not.toContain("平板工具栏");
        expect(copy).toContain("已开启");

        await act(() => settingsRenderer!.root.findByType("NativePressable").props.onPress());
        expect(controller.getEnabled()).toBe(false);
        expect(allSettingsText(settingsRenderer!)).toContain("已关闭");

        await act(() => settingsRenderer!.root.findByType("NativePressable").props.onPress());
        expect(controller.getEnabled()).toBe(true);
        expect(allSettingsText(settingsRenderer!)).toContain("已开启");
      } finally {
        if (settingsRenderer) await act(() => settingsRenderer!.unmount());
      }
    },
  );

  it("distinguishes mobile (ios/android), web-without-DOM, and persisted web DOM copy in settings", async () => {
    controller = installNative();
    const renderCopy = async (
      os: string,
      layoutPlatform: "ios" | "android" | "web",
      options?: { persisted?: boolean },
    ) => {
      nativePlatform.OS = os;
      const Settings = createSettingsScreen(controller!, options);
      let tree: ReactTestRenderer | undefined;
      try {
        await act(() => {
          tree = create(React.createElement(Settings, {
            theme,
            host: { id: "local", label: "Local" },
            layout: { compact: os === "ios" || os === "android", platform: layoutPlatform },
          }));
        });
        return allSettingsText(tree!);
      } finally {
        if (tree) await act(() => tree!.unmount());
      }
    };

    for (const mobile of ["ios", "android"] as const) {
      const mobileCopy = await renderCopy(mobile, mobile);
      expect(mobileCopy).toContain("原生端开关在当前运行期间有效，重新启动后默认开启。");
      expect(mobileCopy).toContain("平板工具栏");
      expect(mobileCopy).toContain("返回会话列表");
    }

    // Platform.OS === "web" with no document in Node/GPUI falls back to non-persisted desktop native copy.
    expect(typeof (globalThis as Record<string, unknown>).document).toBe("undefined");
    const headlessWebCopy = await renderCopy("web", "web");
    expect(headlessWebCopy).toContain("原生端开关在当前运行期间有效，重新启动后默认开启。");
    expect(headlessWebCopy).not.toContain("开关保存在当前客户端。");
    expect(headlessWebCopy).toContain("切换会话或重新进入当前会话");
    expect(headlessWebCopy).not.toContain("平板工具栏");

    // Electron / Web DOM explicitly passes { persisted: true }.
    const electronCopy = await renderCopy("web", "web", { persisted: true });
    expect(electronCopy).toContain("开关保存在当前客户端。");
    expect(electronCopy).not.toContain("原生端开关在当前运行期间有效");
    expect(electronCopy).not.toContain("切换会话或重新进入当前会话");
    expect(electronCopy).not.toContain("平板工具栏");
  });

  it.each(["macos", "windows", "linux", "web"])(
    "routes contribute() to native + i18n and subscribes to client.paseo.agents.list when Platform.OS=%s without document",
    async (os) => {
      nativePlatform.OS = os;
      expect(typeof (globalThis as Record<string, unknown>).document).toBe("undefined");
      expect(typeof (globalThis as Record<string, unknown>).localStorage).toBe("undefined");

      let handlers: {
        snapshot?: (payload: { entries: { agent: { id: string; provider: string } }[] }) => void;
        update?: (message: {
          type: string;
          payload: { kind: "upsert"; agent: { id: string; provider: string } }
            | { kind: "remove"; agentId: string };
        }) => void;
      } | undefined;
      let observedSignal: AbortSignal | undefined;
      let Settings: React.ComponentType<PluginSurfaceProps> | undefined;

      const cleanup = contribute({
        paseo: {
          agents: {
            list: vi.fn(async ({ signal }: { signal?: AbortSignal }) => {
              observedSignal = signal;
              return {
                subscription: {
                  subscribe: (cb: typeof handlers) => {
                    handlers = cb;
                  },
                },
              };
            }),
          },
        },
        addSettingsScreen: ({ Component }: { Component: React.ComponentType<PluginSurfaceProps> }) => {
          Settings = Component;
          return () => {};
        },
        addCommandCenterItem: () => () => {},
      } as unknown as PluginClientContext);

      let settingsTree: ReactTestRenderer | undefined;
      try {
        await act(async () => { await Promise.resolve(); });
        expect(rawJsx.jsx).not.toBe(initialJsx);
        expect(handlers).toBeDefined();
        expect(observedSignal?.aborted).toBe(false);

        function PaneSubtitle({ serverId: _s, agentId: _a, text }: { serverId: string; agentId: string; text: string }) {
          return rawJsx.jsx("NativeText", { testID: "agent-pane-subtitle", children: text });
        }
        await mount(rawJsx.jsxs("NativeView", {
          children: [
            rawJsx.jsx(PaneSubtitle, {
              serverId: "srv-1",
              agentId: "ag-1",
              text: "Custom Model · Low · Full access",
            }),
            rawJsx.jsx("NativeText", {
              testID: "subagents-track-row-facts-sub-1",
              children: "Custom Sub · Max · Accept edits",
            }),
          ],
        }));

        const textById = (id: string) => renderer!.root
          .findAllByType("NativeText")
          .find((node) => node.props.testID === id)!.props.children;

        expect(textById("agent-pane-subtitle")).toBe("Custom Model · 轻度 · 完全访问");
        expect(textById("subagents-track-row-facts-sub-1")).toBe("Custom Sub · 最大 · 自动接受编辑");

        await act(() => {
          handlers!.snapshot!({
            entries: [
              { agent: { id: "ag-1", provider: "claude" } },
              { agent: { id: "sub-1", provider: "claude" } },
            ],
          });
        });
        expect(textById("agent-pane-subtitle")).toBe("Custom Model · 低 · 完全访问");
        expect(textById("subagents-track-row-facts-sub-1")).toBe("Custom Sub · 最高 · 自动接受编辑");

        await act(() => {
          handlers!.update!({
            type: "agent_update",
            payload: { kind: "upsert", agent: { id: "ag-1", provider: "codex" } },
          });
        });
        expect(textById("agent-pane-subtitle")).toBe("Custom Model · 轻度 · 完全访问");
        expect(textById("subagents-track-row-facts-sub-1")).toBe("Custom Sub · 最高 · 自动接受编辑");

        await act(() => {
          handlers!.update!({
            type: "agent_update",
            payload: { kind: "remove", agentId: "sub-1" },
          });
        });
        expect(textById("subagents-track-row-facts-sub-1")).toBe("Custom Sub · 最大 · 自动接受编辑");

        await act(() => {
          settingsTree = create(React.createElement(Settings!, {
            theme,
            host: { id: "local", label: "Local" },
            layout: { compact: false, platform: "web" },
          }));
        });
        const settingsCopy = allSettingsText(settingsTree!);
        expect(settingsCopy).toContain("原生端开关在当前运行期间有效，重新启动后默认开启。");
        expect(settingsCopy).toContain("切换会话或重新进入当前会话");
        expect(settingsCopy).not.toContain("平板工具栏");
      } finally {
        if (settingsTree) await act(() => settingsTree!.unmount());
        if (renderer) await act(() => renderer!.unmount());
        renderer = undefined;
        await act(() => { cleanup(); });
      }
      expect(observedSignal?.aborted).toBe(true);
    },
  );

  it("tolerates minimal PluginClientContext without client.paseo on native platforms", () => {
    nativePlatform.OS = "macos";
    const cleanup = contribute({
      addSettingsScreen: () => () => {},
      addCommandCenterItem: () => () => {},
    } as unknown as PluginClientContext);
    expect(rawJsx.jsx).not.toBe(initialJsx);
    cleanup();
    expect(rawJsx.jsx).toBe(initialJsx);
  });
});
