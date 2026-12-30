// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { install, type TranslationController } from "../client/web";
import {
  INFINITY_ICON_PATH,
  isPersistentThinkingLabel,
  isPersistentThinkingValue,
} from "../shared/thinking-icon";
import {
  translateFactsLine,
  translatePhrase,
  translateQuestionAction,
  translateQuestionHeader,
  translateQuestionOptionPrefix,
  translateQuestionPlaceholder,
  translateToolGroupSummary,
  translateToolLabel,
} from "../shared/translations";

let controller: TranslationController | undefined;
const settle = async () => { await new Promise((resolve) => setTimeout(resolve, 0)); };
const query = (selector: string) => document.querySelector(selector)!;
function activate(selector: string) {
  query(selector).dispatchEvent(new Event("pointerdown", { bubbles: true }));
}
function menu(content: string, compact = false) {
  const element = document.createElement("div");
  if (compact) element.setAttribute("role", "dialog");
  else element.setAttribute("data-testid", "combobox-desktop-container");
  element.innerHTML = content;
  document.body.append(element);
  return element;
}
beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = `
    <section data-testid="assistant-message"><span>High</span><span>Full access</span></section>
    <section data-testid="message-input-root">
      <textarea>Extra high</textarea>
      <button data-testid="combined-model-selector">Max</button>
      <button data-testid="agent-thinking-selector" aria-label="选择 thinking 选项（Extra high）"><span>Extra high</span></button>
      <button data-testid="mode-control" aria-label="Select agent mode (Full access)"><span>Full access</span></button>
      <button data-testid="agent-feature-speed" aria-label="Speed: Fast"><svg><title>Fast</title></svg></button>
      <button data-testid="agent-feature-plan_mode" aria-label="Toggle plan mode"></button>
      <button id="unrelated">High</button>
    </section>`;
});
afterEach(() => { controller?.dispose(); controller = undefined; });

describe("UI phrase dictionary", () => {
  it("translates screenshot phrases and preserves whitespace and unknown strings", () => {
    expect(translatePhrase("  Extra high\n")).toBe("  极高\n");
    expect(["Low", "Medium", "High", "Extra high", "Max", "Ultra", "Persistent"].map((text) => translatePhrase(text)))
      .toEqual(["轻度", "中", "高", "极高", "最大", "极致", "持久"]);
    expect(translatePhrase("Speed: Fast")).toBe("速度：快速");
    expect(translatePhrase("Ultrafast")).toBe("超级快速");
    expect(translatePhrase("Speed: Ultrafast")).toBe("速度：超级快速");
    expect(translatePhrase("Toggle plan mode")).toBe("切换计划模式");
    expect(translatePhrase("Auto-review")).toBe("自动审查");
    expect(translatePhrase("Ultra code")).toBe("极致");
    expect(translatePhrase("Persistent")).toBe("持久");
    expect(translatePhrase("Always ask")).toBe("始终询问");
    expect(translatePhrase("Accept file edits")).toBe("自动接受文件编辑");
    expect(translatePhrase("Auto mode")).toBe("自动模式");
    expect(translatePhrase("Bypass")).toBe("跳过权限确认");
    for (const text of ["GPT-6.1 Sol", "New provider mode", "constructor", "__proto__"]) {
      expect(translatePhrase(text)).toBe(text);
    }
  });

  it("uses the reference's effort labels only for Claude thinking controls", () => {
    const levels = ["Low", "Medium", "High", "Extra high", "Max", "Ultra", "Persistent"];
    expect(levels.map((text) => translatePhrase(text, { provider: "claude", thinking: true })))
      .toEqual(["低", "中", "高", "极高", "最高", "Ultracode", "持久"]);
    expect(translatePhrase("Ultra code", { provider: "claude", thinking: true })).toBe("Ultracode");
    expect(levels.map((text) => translatePhrase(text, { provider: "codex", thinking: true })))
      .toEqual(["轻度", "中", "高", "极高", "最大", "极致", "持久"]);
    expect(translatePhrase("Extra", { provider: "claude", thinking: true })).toBe("极高");
    expect(translatePhrase("Max", { provider: "claude", thinking: false })).toBe("最大");
    expect(translatePhrase("选择 thinking 选项（Max）", { provider: "claude" }))
      .toBe("选择思考强度（最高）");
  });

  it("translates Antigravity and Paseo 0.17.1 zh-CN/provider control phrases without touching model names", () => {
    expect(["Low", "Medium", "High", "Extra"].map((text) => translatePhrase(text, { provider: "antigravity", thinking: true })))
      .toEqual(["轻度", "中", "高", "极高"]);
    expect(["Default", "Accept edits", "Auto", "Plan", "Full access"].map((text) => translatePhrase(text, { provider: "antigravity" })))
      .toEqual(["默认", "自动接受编辑", "自动", "计划", "完全访问"]);
    expect(translatePhrase("搜索 modes...")).toBe("搜索模式…");
    expect(translatePhrase("搜索modes...")).toBe("搜索模式…");
    expect(translatePhrase("选择 thinking 选项")).toBe("选择思考强度");
    expect(translatePhrase("选择 thinking 选项（Extra）", { provider: "antigravity" })).toBe("选择思考强度（极高）");
    expect(translatePhrase("选择思考强度（Persistent）", { thinking: true })).toBe("选择思考强度（持久）");
    expect(translatePhrase("选择思考选项（Persistent）", { thinking: true })).toBe("选择思考选项（持久）");
    expect(translatePhrase("选择思考选项（Max）", { provider: "claude" })).toBe("选择思考选项（最高）");
    expect(translatePhrase("选择思考选项（Max）", { provider: "codex" })).toBe("选择思考选项（最大）");
    expect(translatePhrase("选择思考选项（持久）", { thinking: true })).toBe("选择思考选项（持久）");
    expect(translatePhrase("选择 Agent mode")).toBe("选择权限模式");
    expect(translatePhrase("选择 Agent mode（Full access）")).toBe("选择权限模式（完全访问）");
    expect(translatePhrase("选择权限模式（Full access）")).toBe("选择权限模式（完全访问）");
    expect(translatePhrase("选择智能体模式（Full access）")).toBe("选择智能体模式（完全访问）");
    expect(translatePhrase("选择智能体模式（完全访问）")).toBe("选择智能体模式（完全访问）");
    expect(translatePhrase("打开 Agent features")).toBe("打开智能体功能");
    expect(translatePhrase("更改模式")).toBe("更改模式");
    expect(translatePhrase("Default Permissions")).toBe("默认权限");
    expect(translatePhrase("Always Ask")).toBe("始终询问");
    expect(translatePhrase("Accept File Edits")).toBe("自动接受文件编辑");
    expect(translatePhrase("Select speed")).toBe("选择速度");
    expect(translatePhrase("Flex")).toBe("弹性");
    expect(translatePhrase("Speed: Flex")).toBe("速度：弹性");
    expect(translatePhrase("Ultracode: On")).toBe("Ultracode：开启");
    expect(translatePhrase("Ultracode: Off")).toBe("Ultracode：关闭");
    expect(translatePhrase("Ultracode: 开启")).toBe("Ultracode：开启");
    expect(translatePhrase("Ultracode: 关闭")).toBe("Ultracode：关闭");
    expect(translatePhrase("ultracode: On")).toBe("Ultracode：开启");
    expect(translatePhrase("Unknown")).toBe("未知");
    expect(translatePhrase("Gemini 4 Neon")).toBe("Gemini 4 Neon");
  });

  it("translates agent facts lines while preserving model names, routing groups, token summaries and single-segment host labels", () => {
    expect(translateFactsLine("Gemini 4 Neon · High · Full access · 258k / 1m tokens (25%)"))
      .toBe("Gemini 4 Neon · 高 · 完全访问 · 258k / 1m tokens (25%)");
    expect(translateFactsLine("GPT-6.2 Sol · routing group · 极高 · Full access · 140k / 950k tokens (15%)"))
      .toBe("GPT-6.2 Sol · routing group · 极高 · 完全访问 · 140k / 950k tokens (15%)");
    expect(translateFactsLine("GPT-6.2 Sol · routing group · 极高 · Default permissions · 159k / 950k tokens (17%)"))
      .toBe("GPT-6.2 Sol · routing group · 极高 · 默认权限 · 159k / 950k tokens (17%)");

    // Claude vs Codex/Antigravity thinking differentiation (inferred and explicit provider).
    expect(translateFactsLine("Claude Opus 4.5 · Low · Accept edits · 50k / 200k tokens (25%)"))
      .toBe("Claude Opus 4.5 · 低 · 自动接受编辑 · 50k / 200k tokens (25%)");
    expect(translateFactsLine("Claude Sonnet 4 · Max · Bypass permissions"))
      .toBe("Claude Sonnet 4 · 最高 · 跳过权限确认");
    expect(translateFactsLine("Claude Opus 5.5 · Ultra code · Auto mode · 10k / 200k tokens (5%)"))
      .toBe("Claude Opus 5.5 · Ultracode · 自动模式 · 10k / 200k tokens (5%)");
    expect(translateFactsLine("Opus 5.5 · Max · Full access", "codex"))
      .toBe("Opus 5.5 · 最大 · 完全访问");
    expect(translateFactsLine("GPT-6.3-Astra · Ultra · Full access · 12k / 200k tokens (6%)", "codex"))
      .toBe("GPT-6.3-Astra · 极致 · 完全访问 · 12k / 200k tokens (6%)");
    expect(translateFactsLine("GPT-6.3-Astra · Persistent · Full access · 12k / 200k tokens (6%)", "codex"))
      .toBe("GPT-6.3-Astra · 持久 · 完全访问 · 12k / 200k tokens (6%)");
    expect(translateFactsLine("GPT-6.3-Astra · Persistent", "codex"))
      .toBe("GPT-6.3-Astra · 持久");
    expect(translateFactsLine("Gemini 4 Neon · Low · Default", "antigravity"))
      .toBe("Gemini 4 Neon · 轻度 · 默认");
    expect(translateFactsLine("Gemini 4 Neon · Extra · Plan · 20k / 1m tokens (2%)", "antigravity"))
      .toBe("Gemini 4 Neon · 极高 · 计划 · 20k / 1m tokens (2%)");

    // No mode segment (thinking only) and already-translated Chinese mode + English thinking.
    expect(translateFactsLine("Claude Opus 4.5 · Max · 50k / 200k tokens (25%)"))
      .toBe("Claude Opus 4.5 · 最高 · 50k / 200k tokens (25%)");
    expect(translateFactsLine("GPT-6.2 Sol · routing group · High"))
      .toBe("GPT-6.2 Sol · routing group · 高");
    expect(translateFactsLine("Gemini 4 Neon · High · 完全访问 · 258k / 1m tokens (25%)"))
      .toBe("Gemini 4 Neon · 高 · 完全访问 · 258k / 1m tokens (25%)");

    // Single-segment remote host names and non-matching middle segments must remain untouched.
    expect(translateFactsLine("Default")).toBe("Default");
    expect(translateFactsLine("Auto")).toBe("Auto");
    expect(translateFactsLine("GPT-6.2 Sol · routing group · 140k / 950k tokens (15%)"))
      .toBe("GPT-6.2 Sol · routing group · 140k / 950k tokens (15%)");
    expect(translateFactsLine("  Gemini 4 Neon · High · Full access\n"))
      .toBe("  Gemini 4 Neon · 高 · 完全访问\n");
  });

  it("translates tool-call action labels and Paseo tool group summaries without affecting phrases or custom MCP names", () => {
    expect([
      "Read", "Edit", "Write", "Search", "Fetch", "Shell",
      "Worktree setup", "Task", "Plan", "Thinking", "Terminal",
    ].map(translateToolLabel)).toEqual([
      "读取", "编辑", "写入", "搜索", "获取", "执行",
      "工作树初始化", "任务", "计划", "思考", "终端",
    ]);
    expect(translateToolLabel("  Read\n")).toBe("  读取\n");
    // Must remain isolated from general control phrases.
    expect(translatePhrase("Read")).toBe("Read");
    expect(translatePhrase("Shell")).toBe("Shell");
    expect(translatePhrase("Edit")).toBe("Edit");

    // Paseo catalog labels & completed labels.
    expect(translateToolLabel("Create agent")).toBe("创建智能体");
    expect(translateToolLabel("Created agent")).toBe("已创建智能体");
    expect(translateToolLabel("Send message")).toBe("发送消息");
    expect(translateToolLabel("Sent message")).toBe("已发送消息");
    expect(translateToolLabel("Subscribe to agent")).toBe("订阅智能体");
    expect(translateToolLabel("Subscribed to agent")).toBe("已订阅智能体");
    expect(translateToolLabel("Unsubscribe from agent")).toBe("取消订阅智能体");
    expect(translateToolLabel("Unsubscribed from agent")).toBe("已取消订阅智能体");
    expect(translateToolLabel("List agent subscriptions")).toBe("列出智能体订阅");
    expect(translateToolLabel("Listed agent subscriptions")).toBe("已列出智能体订阅");
    expect(translateToolLabel("Subscribe agent")).toBe("订阅智能体");
    expect(translateToolLabel("Unsubscribe agent")).toBe("取消订阅智能体");
    expect(translateToolLabel("Check agent")).toBe("查看智能体");
    expect(translateToolLabel("Checked agent")).toBe("已查看智能体");
    expect(translateToolLabel("List agents")).toBe("列出智能体");
    expect(translateToolLabel("Inspect workspace")).toBe("查看工作区");
    expect(translateToolLabel("Inspected workspace")).toBe("已查看工作区");
    expect(translateToolLabel("Take screenshot")).toBe("截取屏幕截图");
    expect(translateToolLabel("Run JavaScript")).toBe("执行 JavaScript");

    // Normalized tool names.
    expect([
      "Glob", "Grep", "Web search", "Web fetch", "Read file", "Edit file",
      "Write file", "Run command", "Apply patch", "Invoke subagent", "Run workflow",
    ].map(translateToolLabel)).toEqual([
      "查找文件", "内容搜索", "联网搜索", "抓取网页", "读取文件", "编辑文件",
      "写入文件", "执行命令", "应用补丁", "启动子智能体", "运行工作流",
    ]);

    // Timeline agent lifecycle / notification event tool names.
    expect([
      "Agent finished", "Agent errored", "Agent needs permission", "Agent closed",
      "Agent message", "Heartbeat", "Message received", "Agent needs attention",
    ].map(translateToolLabel)).toEqual([
      "智能体已完成", "智能体出错", "智能体需要权限", "智能体已关闭",
      "智能体消息", "心跳", "收到消息", "智能体需要关注",
    ]);

    // Unknown / custom MCP tool names stay verbatim.
    for (const custom of ["mcp__foo__bar", "github:list_issues", "Custom tool", "constructor"]) {
      expect(translateToolLabel(custom)).toBe(custom);
    }

    // Tool-call group summary Paseo completed fragments.
    expect(translateToolGroupSummary("Created agent")).toBe("已创建智能体");
    expect(translateToolGroupSummary("Checked agent")).toBe("已查看智能体");
    expect(translateToolGroupSummary("Sent message ×2")).toBe("已发送消息 ×2");
    expect(translateToolGroupSummary("读取了 1 个文件 并 checked agent"))
      .toBe("读取了 1 个文件 并 已查看智能体");
    expect(translateToolGroupSummary("读取了 1 个文件 并 inspected workspace"))
      .toBe("读取了 1 个文件 并 已查看工作区");
    expect(translateToolGroupSummary("运行了 1 个命令, 读取了 1 个文件, 并 subscribed to agent"))
      .toBe("运行了 1 个命令, 读取了 1 个文件, 并 已订阅智能体");
    expect(translateToolGroupSummary("运行了 1 个命令，取消了任务，并 unsubscribed from agent ×2"))
      .toBe("运行了 1 个命令，取消了任务，并 已取消订阅智能体 ×2");
    expect(translateToolGroupSummary("读取了 1 个文件 并 listed agent subscriptions"))
      .toBe("读取了 1 个文件 并 已列出智能体订阅");
    expect(translateToolGroupSummary("运行了 1 个命令, 读取了 1 个文件, 并 checked agent"))
      .toBe("运行了 1 个命令, 读取了 1 个文件, 并 已查看智能体");
    expect(translateToolGroupSummary("运行了 1 个命令，读取了 1 个文件，并 checked agent ×2"))
      .toBe("运行了 1 个命令，读取了 1 个文件，并 已查看智能体 ×2");
    expect(translateToolGroupSummary("读取了 2 个文件 和 checked agent"))
      .toBe("读取了 2 个文件 和 已查看智能体");
    expect(translateToolGroupSummary("编辑了 1 个文件, created agent, 和 listed agents ×3"))
      .toBe("编辑了 1 个文件, 已创建智能体, 和 已列出智能体 ×3");
    expect(translateToolGroupSummary("读取了 2 个文件")).toBe("读取了 2 个文件");
  });

  it("translates question form headers, placeholders, option prefixes and English actions only", () => {
    expect(translateQuestionHeader("Question 1")).toBe("问题 1");
    expect(translateQuestionHeader("Question 2 of 3")).toBe("第 2 / 3 题");
    expect(translateQuestionHeader("  Question 4  ")).toBe("  问题 4  ");
    expect(translateQuestionHeader("Deployment")).toBe("Deployment");

    expect(translateQuestionPlaceholder("Optional free-form answer to: Choose a theme"))
      .toBe("补充回答（可选）：Choose a theme");
    expect(translateQuestionPlaceholder("Optional free-form answer")).toBe("补充回答（可选）");
    expect(translateQuestionPlaceholder("Free-form answer to: Extra notes")).toBe("补充回答：Extra notes");
    expect(translateQuestionPlaceholder("Free-form answer")).toBe("补充回答");
    expect(translateQuestionPlaceholder("Type your answer...")).toBe("输入你的回答…");
    expect(translateQuestionPlaceholder("Other...")).toBe("其他…");
    expect(translateQuestionPlaceholder("Custom placeholder")).toBe("Custom placeholder");

    expect(translateQuestionOptionPrefix("(Recommended) #1 Dark theme")).toBe("（推荐）#1 Dark theme");
    expect(translateQuestionOptionPrefix("  (recommended) Light theme")).toBe("  （推荐）Light theme");
    expect(translateQuestionOptionPrefix("Light theme (Recommended)")).toBe("Light theme (Recommended)");
    expect(translateQuestionOptionPrefix("（推荐）深色主题")).toBe("（推荐）深色主题");

    expect(["Dismiss", "Skip", "Cancel", "Next", "Submit"].map(translateQuestionAction))
      .toEqual(["关闭", "跳过", "取消", "下一步", "提交"]);
    expect(translateQuestionAction("关闭")).toBe("关闭");
    expect(translateQuestionAction("下一步")).toBe("下一步");
    expect(translateQuestionAction("Custom")).toBe("Custom");
  });
});

describe("scoped host controls", () => {
  it("shows two bolts only for the active Ultrafast speed trigger and restores its original SVG", async () => {
    const speed = query('[data-testid="agent-feature-speed"]');
    speed.setAttribute("data-testid", "agent-feature-service_tier");
    speed.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" stroke="orange"><path fill="none" d="M4 12l12-9-4 9h8L8 21l4-9z"/></svg>';
    const svg = speed.querySelector("svg")!;
    const original = svg.firstElementChild;
    const setSpeed = (label: string) => speed.setAttribute("aria-label", `Speed: ${label}`);
    controller = install(true);
    expect(svg.querySelectorAll("path")).toHaveLength(1);
    setSpeed("Ultrafast");
    await settle();
    expect(svg.querySelectorAll("path")).toHaveLength(2);
    expect(Number(svg.getAttribute("width"))).toBeCloseTo(20.667);
    expect(svg.getAttribute("height")).toBe("16");
    expect(original?.getAttribute("fill")).toBe("none");
    expect(svg.lastElementChild?.getAttribute("transform")).toBe("translate(-7 0)");
    expect(svg.lastElementChild?.getAttribute("fill")).toBe("orange");
    expect(svg.firstElementChild).toBe(original);
    expect(speed.getAttribute("aria-label")).toBe("速度：超级快速");
    svg.setAttribute("stroke", "gold");
    await settle();
    expect(svg.querySelectorAll("path")).toHaveLength(2);
    expect(svg.lastElementChild?.getAttribute("fill")).toBe("gold");
    svg.setAttribute("width", "20");
    svg.setAttribute("height", "20");
    await settle();
    expect(Number(svg.getAttribute("width"))).toBeCloseTo(25.833);
    expect(svg.getAttribute("height")).toBe("20");
    expect(svg.querySelectorAll("path")).toHaveLength(2);
    setSpeed("Fast");
    await settle();
    expect(svg.querySelectorAll("path")).toHaveLength(1);
    expect(svg.getAttribute("viewBox")).toBe("0 0 24 24");
    expect(svg.getAttribute("width")).toBe("20");
    expect(svg.getAttribute("height")).toBe("20");
    setSpeed("Ultrafast");
    await settle();
    controller.setEnabled(false);
    expect(svg.firstElementChild).toBe(original);
    expect(svg.querySelectorAll("path")).toHaveLength(1);
    expect(svg.getAttribute("width")).toBe("20");
    expect(svg.getAttribute("height")).toBe("20");
    expect(speed.getAttribute("aria-label")).toBe("Speed: Ultrafast");
  });

  it("translates 0.16's folded thinking label separately from the model name", async () => {
    query('[data-testid="combined-model-selector"]').innerHTML = `
      <span data-testid="combined-model-selector-model-label">Opus Max</span>
      <span data-testid="combined-model-selector-thinking-label">Max</span>`;
    controller = install(true);
    expect(query('[data-testid="combined-model-selector-thinking-label"]').textContent).toBe("最高");
    expect(query('[data-testid="combined-model-selector-model-label"]').textContent).toBe("Opus Max");
    activate('[data-testid="combined-model-selector-thinking-label"]');
    const modelMenu = menu('<span>Max</span><span>High</span>', true);
    await settle();
    expect(modelMenu.textContent).toBe("MaxHigh");
    controller.setEnabled(false);
    expect(query('[data-testid="combined-model-selector-thinking-label"]').textContent).toBe("Max");
    controller.setEnabled(true);
    expect(query('[data-testid="combined-model-selector-thinking-label"]').textContent).toBe("最高");
    controller.dispose();
    expect(query('[data-testid="combined-model-selector-thinking-label"]').textContent).toBe("Max");
  });

  it("keeps Codex and Claude isolated across panes and portal menus, even with misleading model names", async () => {
    document.body.innerHTML = ["codex", "claude"].map((provider) => `
      <section data-testid="workspace-pane-${provider}">
        <button data-testid="workspace-tab-agent_${provider}" aria-selected="true"></button>
        <section data-testid="message-input-root">
          <button data-testid="combined-model-selector">${provider === "codex" ? "Opus 5.5" : "GPT-6.1"}</button>
          <button id="${provider}-thinking" data-testid="agent-thinking-selector" aria-label="Select thinking option (Max)"><span>Max</span></button>
        </section>
      </section>`).join("");
    controller = install(true, (id) => id);
    expect(query("#codex-thinking").textContent).toBe("最大");
    expect(query("#claude-thinking").textContent).toBe("最高");
    expect(query("#claude-thinking").getAttribute("aria-label")).toBe("选择思考强度（最高）");
    activate("#claude-thinking");
    const claudeMenu = menu("<span>Low</span><span>Max</span>");
    await settle();
    expect(claudeMenu.textContent).toBe("低最高");
    claudeMenu.remove();
    activate("#codex-thinking");
    const codexMenu = menu("<span>Low</span><span>Max</span>");
    await settle();
    expect(codexMenu.textContent).toBe("轻度最大");
    controller.setEnabled(false);
    expect(query("#claude-thinking").textContent).toBe("Max");
    expect(query("#codex-thinking").textContent).toBe("Max");
  });

  it("uses Claude model labels in a draft, then follows the authoritative provider snapshot", async () => {
    query('[data-testid="combined-model-selector"]').textContent = "Opus 5.5";
    const control = query('[data-testid="agent-thinking-selector"]');
    control.firstElementChild!.textContent = "Max";
    control.setAttribute("aria-label", "Select thinking option (Max)");
    controller = install(true);
    expect(control.textContent).toBe("最高");
    query('[data-testid="combined-model-selector"]').textContent = "GPT-6.1";
    await settle();
    expect(control.textContent).toBe("最大");
    controller.setEnabled(false);
    expect(control.textContent).toBe("Max");
    expect(control.getAttribute("aria-label")).toBe("Select thinking option (Max)");
  });

  it("retranslates an existing menu from original text when provider metadata arrives", async () => {
    document.body.innerHTML = `<section data-testid="workspace-pane-test">
      <button data-testid="workspace-tab-agent_a" aria-selected="true"></button>${document.body.innerHTML}</section>`;
    let provider: string | undefined;
    controller = install(true, () => provider);
    activate('[data-testid="agent-thinking-selector"]');
    const portal = menu("<span>Low</span><span>Max</span>");
    await settle();
    expect(portal.textContent).toBe("轻度最大");
    provider = "claude";
    controller.refresh();
    await settle();
    expect(portal.textContent).toBe("低最高");
    provider = "codex";
    controller.refresh();
    await settle();
    expect(portal.textContent).toBe("轻度最大");
  });

  it("translates labels and accessibility text without touching chat, drafts, models or SVGs", () => {
    controller = install(true);
    expect(query('[data-testid="agent-thinking-selector"]').textContent).toBe("极高");
    expect(query('[data-testid="agent-thinking-selector"]').getAttribute("aria-label")).toBe("选择思考强度（极高）");
    expect(query('[data-testid="mode-control"]').getAttribute("aria-label")).toBe("选择权限模式（完全访问）");
    expect(query('[data-testid="agent-feature-speed"]').getAttribute("aria-label")).toBe("速度：快速");
    expect(query('[data-testid="agent-feature-plan_mode"]').getAttribute("aria-label")).toBe("切换计划模式");
    expect(query('[data-testid="assistant-message"]').textContent).toBe("HighFull access");
    expect(query("textarea").value).toBe("Extra high");
    expect(query('[data-testid="combined-model-selector"]').textContent).toBe("Max");
    expect(query("svg title").textContent).toBe("Fast");
    expect(query("#unrelated").textContent).toBe("High");
  });

  it("translates a portal menu opened by a control and retains original selection values and handlers", async () => {
    controller = install(true);
    activate('[data-testid="agent-thinking-selector"]');
    const portal = menu('<button data-value="xhigh">Extra high</button><button data-value="high">High</button>');
    let selected = "";
    portal.firstElementChild!.addEventListener("click", () => { selected = portal.firstElementChild!.getAttribute("data-value")!; });
    await settle();
    expect(portal.textContent).toBe("极高高");
    (portal.firstElementChild as HTMLElement).click();
    expect(selected).toBe("xhigh");
    expect(portal.firstElementChild!.getAttribute("data-value")).toBe("xhigh");
  });

  it("leaves unrelated menus untouched, including after closing a translated menu", async () => {
    controller = install(true);
    const existing = menu("<span>High</span>");
    await settle();
    expect(existing.textContent).toBe("High");
    activate('[data-testid="mode-control"]');
    const own = menu("<span>Full access</span>");
    await settle();
    expect(own.textContent).toBe("完全访问");
    expect(existing.textContent).toBe("High");
    activate("#unrelated");
    own.remove();
    const unrelated = menu("<span>High</span><span>Default</span>");
    await settle();
    expect(unrelated.textContent).toBe("HighDefault");
  });

  it("supports keyboard-opened and compact dialog menus", async () => {
    controller = install(true);
    query('[data-testid="mode-control"]').dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    const portal = menu('<span>Accept edits</span><span>Bypass permissions</span><span>New provider mode</span><input data-testid="mode-search-input" placeholder="Search modes..." value="High">', true);
    await settle();
    expect(portal.textContent).toBe("自动接受编辑跳过权限确认New provider mode");
    expect(portal.querySelector("input")!.value).toBe("High");
    expect(portal.querySelector("input")!.placeholder).toBe("搜索模式…");
  });

  it("translates Paseo 0.17.1 Antigravity thinking and mode controls, zh-CN placeholders and keeps search input values", async () => {
    document.body.innerHTML = `
      <section data-testid="workspace-pane-ag">
        <button data-testid="workspace-tab-agent_ag" aria-selected="true"></button>
        <section data-testid="message-input-root">
          <button data-testid="combined-model-selector">Gemini 4 Neon</button>
          <button data-testid="agent-thinking-selector" aria-label="选择 thinking 选项（Extra）"><span>Extra</span></button>
          <button data-testid="mode-control" aria-label="选择 Agent mode（Full access）"><span>Full access</span></button>
        </section>
      </section>`;
    controller = install(true, () => "antigravity");
    expect(query('[data-testid="combined-model-selector"]').textContent).toBe("Gemini 4 Neon");
    expect(query('[data-testid="agent-thinking-selector"]').textContent).toBe("极高");
    expect(query('[data-testid="agent-thinking-selector"]').getAttribute("aria-label")).toBe("选择思考强度（极高）");
    expect(query('[data-testid="mode-control"]').textContent).toBe("完全访问");
    expect(query('[data-testid="mode-control"]').getAttribute("aria-label")).toBe("选择权限模式（完全访问）");

    activate('[data-testid="agent-thinking-selector"]');
    const thinkingMenu = menu('<button data-value="low">Low</button><button data-value="medium">Medium</button><button data-value="high">High</button><button data-value="xhigh">Extra</button>');
    await settle();
    expect(Array.from(thinkingMenu.querySelectorAll("button")).map((el) => el.textContent))
      .toEqual(["轻度", "中", "高", "极高"]);
    thinkingMenu.remove();

    activate('[data-testid="mode-control"]');
    const modeMenu = menu(
      '<input data-testid="mode-search-input" placeholder="搜索 modes..." value="Plan">'
      + '<span>Default</span><span>Accept edits</span><span>Auto</span><span>Plan</span><span>Full access</span>',
    );
    await settle();
    expect(modeMenu.querySelector("input")!.placeholder).toBe("搜索模式…");
    expect(modeMenu.querySelector("input")!.value).toBe("Plan");
    expect(Array.from(modeMenu.querySelectorAll("span")).map((el) => el.textContent))
      .toEqual(["默认", "自动接受编辑", "自动", "计划", "完全访问"]);

    modeMenu.querySelector("input")!.setAttribute("placeholder", "搜索modes...");
    await settle();
    expect(modeMenu.querySelector("input")!.placeholder).toBe("搜索模式…");
  });

  it("translates subagent track row facts and agent pane subtitles on web and restores on disable/dispose", async () => {
    document.body.innerHTML = `
      <section data-testid="workspace-pane-main">
        <button data-testid="workspace-tab-agent_claude-1" aria-selected="true"></button>
        <div data-testid="agent-pane-subtitle">Opus 5.5 · Low · Accept edits · 50k / 200k tokens (25%)</div>
      </section>
      <div role="dialog">
        <span data-testid="subagents-track-row-facts-ag-1">Gemini 4 Neon · High · Full access · 258k / 1m tokens (25%)</span>
        <span data-testid="subagents-track-row-facts-codex-1">GPT-6.2 Sol · routing group · 极高 · Default permissions · 159k / 950k tokens (17%)</span>
        <span data-testid="subagents-track-row-facts-codex-opus">Opus 5.5 · Max · Full access · 10k / 200k tokens (5%)</span>
        <span data-testid="subagents-track-row-facts-remote-1">Default</span>
      </div>`;
    const providerMap: Record<string, string> = {
      "claude-1": "claude",
      "ag-1": "antigravity",
      "codex-1": "codex",
      "codex-opus": "codex",
    };
    controller = install(true, (agentId) => providerMap[agentId]);
    expect(query('[data-testid="agent-pane-subtitle"]').textContent)
      .toBe("Opus 5.5 · 低 · 自动接受编辑 · 50k / 200k tokens (25%)");
    expect(query('[data-testid="subagents-track-row-facts-ag-1"]').textContent)
      .toBe("Gemini 4 Neon · 高 · 完全访问 · 258k / 1m tokens (25%)");
    expect(query('[data-testid="subagents-track-row-facts-codex-1"]').textContent)
      .toBe("GPT-6.2 Sol · routing group · 极高 · 默认权限 · 159k / 950k tokens (17%)");
    expect(query('[data-testid="subagents-track-row-facts-codex-opus"]').textContent)
      .toBe("Opus 5.5 · 最大 · 完全访问 · 10k / 200k tokens (5%)");
    expect(query('[data-testid="subagents-track-row-facts-remote-1"]').textContent).toBe("Default");

    controller.setEnabled(false);
    expect(query('[data-testid="agent-pane-subtitle"]').textContent)
      .toBe("Opus 5.5 · Low · Accept edits · 50k / 200k tokens (25%)");
    expect(query('[data-testid="subagents-track-row-facts-ag-1"]').textContent)
      .toBe("Gemini 4 Neon · High · Full access · 258k / 1m tokens (25%)");
    expect(query('[data-testid="subagents-track-row-facts-codex-1"]').textContent)
      .toBe("GPT-6.2 Sol · routing group · 极高 · Default permissions · 159k / 950k tokens (17%)");

    controller.setEnabled(true);
    expect(query('[data-testid="subagents-track-row-facts-ag-1"]').textContent)
      .toBe("Gemini 4 Neon · 高 · 完全访问 · 258k / 1m tokens (25%)");

    controller.dispose();
    expect(query('[data-testid="agent-pane-subtitle"]').textContent)
      .toBe("Opus 5.5 · Low · Accept edits · 50k / 200k tokens (25%)");
    expect(query('[data-testid="subagents-track-row-facts-ag-1"]').textContent)
      .toBe("Gemini 4 Neon · High · Full access · 258k / 1m tokens (25%)");
  });

  it("translates only the primary label of web tool-call badges, shimmer overlays, sheets and groups without touching paths or details", async () => {
    document.body.innerHTML = `
      <div id="badge-file" data-testid="tool-call-badge">
        <div>
          <button>
            <div><svg></svg></div>
            <div>
              <span class="primary">Read</span>
              <span class="secondary">src/pages/Example.tsx</span>
            </div>
          </button>
        </div>
        <div class="details"><pre>Read</pre><span>Edit</span></div>
      </div>
      <div id="badge-shimmer" data-testid="tool-call-badge">
        <div>
          <button>
            <div><svg></svg></div>
            <div>
              <span class="primary">Read</span>
              <span class="secondary">Read</span>
              <div class="shimmer-overlay">
                <span class="shimmer-primary">Read</span>
                <span class="shimmer-secondary">Read</span>
              </div>
            </div>
          </button>
        </div>
      </div>
      <div id="badge-shimmer-nested" data-testid="tool-call-badge">
        <div>
          <button>
            <div><svg></svg></div>
            <div>
              <span class="primary">Read</span>
              <span class="secondary">Read</span>
              <div data-testid="label-shimmer">
                <div class="shimmer-mask">
                  <div class="shimmer-row">
                    <span class="shimmer-primary">Read</span>
                    <span class="shimmer-secondary">Read</span>
                  </div>
                </div>
              </div>
            </div>
          </button>
        </div>
      </div>
      <div id="badge-shimmer-no-secondary" data-testid="tool-call-badge">
        <div>
          <button>
            <div><svg></svg></div>
            <div>
              <span class="primary">Search</span>
              <div class="shimmer-overlay">
                <span class="shimmer-primary">Search</span>
                <div class="spacer"></div>
              </div>
            </div>
          </button>
        </div>
      </div>
      <div id="tool-sheet">
        <div class="header-row">
          <div class="leading"><svg></svg></div>
          <div class="title-group"><span class="sheet-title">Read</span></div>
          <div class="trailing"><button data-testid="tool-call-sheet-close">X</button></div>
        </div>
        <div class="sheet-body"><span>Read</span></div>
      </div>
      <div id="tool-group" data-testid="tool-call-group">
        <div>
          <button>
            <div><svg></svg></div>
            <div><span class="group-label">读取了 2 个文件 和 checked agent</span></div>
          </button>
        </div>
        <div class="group-details"><span>Created agent</span></div>
      </div>
      <div id="badge-subscribe" data-testid="tool-call-badge">
        <div>
          <button>
            <div><svg></svg></div>
            <div>
              <span class="primary">Subscribe to agent</span>
              <span class="secondary">agent-123</span>
            </div>
          </button>
        </div>
      </div>
      <div id="turn-summary" data-testid="turn-summary">
        <div>
          <button>
            <div><svg></svg></div>
            <div><span class="summary-label">运行了 1 个命令，读取了 1 个文件，并 checked agent</span></div>
          </button>
        </div>
        <div class="summary-details"><span>Checked agent</span></div>
      </div>
      <div id="turn-summary-subscribe" data-testid="turn-summary">
        <div>
          <button>
            <div><svg></svg></div>
            <div><span class="summary-label">读取了 1 个文件，并 subscribed to agent</span></div>
          </button>
        </div>
      </div>
      <span data-testid="tool-call-group-sheet-summary">Created agent ×2</span>`;

    controller = install(true);
    expect(query("#badge-file .primary").textContent).toBe("读取");
    expect(query("#badge-file .secondary").textContent).toBe("src/pages/Example.tsx");
    expect(query("#badge-file .details").textContent).toBe("ReadEdit");
    expect(query("#badge-subscribe .primary").textContent).toBe("订阅智能体");
    expect(query("#badge-subscribe .secondary").textContent).toBe("agent-123");

    expect(query("#badge-shimmer .primary").textContent).toBe("读取");
    expect(query("#badge-shimmer .secondary").textContent).toBe("Read");
    expect(query("#badge-shimmer .shimmer-primary").textContent).toBe("读取");
    expect(query("#badge-shimmer .shimmer-secondary").textContent).toBe("Read");

    expect(query("#badge-shimmer-nested .primary").textContent).toBe("读取");
    expect(query("#badge-shimmer-nested .secondary").textContent).toBe("Read");
    expect(query("#badge-shimmer-nested .shimmer-primary").textContent).toBe("读取");
    expect(query("#badge-shimmer-nested .shimmer-secondary").textContent).toBe("Read");

    expect(query("#badge-shimmer-no-secondary .primary").textContent).toBe("搜索");
    expect(query("#badge-shimmer-no-secondary .shimmer-primary").textContent).toBe("搜索");

    expect(query("#tool-sheet .sheet-title").textContent).toBe("读取");
    expect(query("#tool-sheet .sheet-body").textContent).toBe("Read");

    expect(query("#tool-group .group-label").textContent).toBe("读取了 2 个文件 和 已查看智能体");
    expect(query("#tool-group .group-details").textContent).toBe("Created agent");
    expect(query("#turn-summary .summary-label").textContent)
      .toBe("运行了 1 个命令，读取了 1 个文件，并 已查看智能体");
    expect(query("#turn-summary .summary-details").textContent).toBe("Checked agent");
    expect(query("#turn-summary-subscribe .summary-label").textContent)
      .toBe("读取了 1 个文件，并 已订阅智能体");
    expect(query('[data-testid="tool-call-group-sheet-summary"]').textContent).toBe("已创建智能体 ×2");

    controller.setEnabled(false);
    expect(query("#badge-file .primary").textContent).toBe("Read");
    expect(query("#badge-shimmer .shimmer-primary").textContent).toBe("Read");
    expect(query("#badge-shimmer-nested .shimmer-primary").textContent).toBe("Read");
    expect(query("#tool-sheet .sheet-title").textContent).toBe("Read");
    expect(query("#tool-group .group-label").textContent).toBe("读取了 2 个文件 和 checked agent");
    expect(query("#turn-summary .summary-label").textContent)
      .toBe("运行了 1 个命令，读取了 1 个文件，并 checked agent");
    expect(query("#badge-subscribe .primary").textContent).toBe("Subscribe to agent");
    expect(query("#turn-summary-subscribe .summary-label").textContent)
      .toBe("读取了 1 个文件，并 subscribed to agent");
    expect(query('[data-testid="tool-call-group-sheet-summary"]').textContent).toBe("Created agent ×2");

    controller.setEnabled(true);
    expect(query("#badge-file .primary").textContent).toBe("读取");
    expect(query("#tool-sheet .sheet-title").textContent).toBe("读取");
    expect(query("#turn-summary .summary-label").textContent)
      .toBe("运行了 1 个命令，读取了 1 个文件，并 已查看智能体");

    controller.dispose();
    expect(query("#badge-file .primary").textContent).toBe("Read");
    expect(query("#badge-shimmer .primary").textContent).toBe("Read");
    expect(query("#badge-shimmer .shimmer-primary").textContent).toBe("Read");
    expect(query("#badge-shimmer-nested .shimmer-primary").textContent).toBe("Read");
    expect(query("#tool-sheet .sheet-title").textContent).toBe("Read");
    expect(query("#tool-group .group-label").textContent).toBe("读取了 2 个文件 和 checked agent");
    expect(query("#turn-summary .summary-label").textContent)
      .toBe("运行了 1 个命令，读取了 1 个文件，并 checked agent");
    expect(query("#badge-subscribe .primary").textContent).toBe("Subscribe to agent");
    expect(query("#turn-summary-subscribe .summary-label").textContent)
      .toBe("读取了 1 个文件，并 subscribed to agent");
  });

  it("translates web question form cards without modifying question copy, descriptions, previews or user input", () => {
    document.body.innerHTML = `
      <section data-testid="question-form-card">
        <div data-testid="question-form-question-nav" role="tablist">
          <button data-testid="question-form-question-nav-1" aria-label="Question 1 of 2"><span>Question 1</span></button>
          <button data-testid="question-form-question-nav-2" aria-label="Question 2 of 2"><span>Question 2</span></button>
        </div>
        <div data-testid="question-form-current-question"><p>(Recommended) Question 1 body</p></div>
        <div role="radiogroup">
          <div id="opt-1" role="radio" aria-label="(Recommended) #1 Dark theme">
            <div>
              <p class="opt-label">(Recommended) #1 Dark theme</p>
              <div data-testid="question-form-option-description"><p>(Recommended) Description text</p></div>
              <div data-testid="question-form-option-preview"><pre>(Recommended) preview: dark</pre></div>
            </div>
          </div>
          <div id="opt-2" role="radio" aria-label="#2 Light theme">
            <p class="opt-label">#2 Light theme</p>
          </div>
        </div>
        <input id="q-input" placeholder="Optional free-form answer to: Which theme?" value="(Recommended) user typed" />
        <button data-testid="question-form-dismiss" aria-label="Dismiss"><svg></svg><span>Dismiss</span></button>
        <button data-testid="question-form-primary-action" aria-label="下一步"><span>下一步</span></button>
      </section>
      <input id="outside-input" placeholder="Optional free-form answer" />`;

    controller = install(true);
    expect(query('[data-testid="question-form-question-nav-1"]').textContent).toBe("问题 1");
    expect(query('[data-testid="question-form-question-nav-1"]').getAttribute("aria-label")).toBe("第 1 / 2 题");
    expect(query('[data-testid="question-form-question-nav-2"]').textContent).toBe("问题 2");
    expect(query('[data-testid="question-form-question-nav-2"]').getAttribute("aria-label")).toBe("第 2 / 2 题");
    expect(query('[data-testid="question-form-current-question"]').textContent).toBe("(Recommended) Question 1 body");

    expect(query("#opt-1").getAttribute("aria-label")).toBe("（推荐）#1 Dark theme");
    expect(query("#opt-1 .opt-label").textContent).toBe("（推荐）#1 Dark theme");
    expect(query('[data-testid="question-form-option-description"]').textContent).toBe("(Recommended) Description text");
    expect(query('[data-testid="question-form-option-preview"]').textContent).toBe("(Recommended) preview: dark");
    expect(query("#opt-2 .opt-label").textContent).toBe("#2 Light theme");

    const qInput = query("#q-input") as HTMLInputElement;
    expect(qInput.placeholder).toBe("补充回答（可选）：Which theme?");
    expect(qInput.value).toBe("(Recommended) user typed");
    expect((query("#outside-input") as HTMLInputElement).placeholder).toBe("Optional free-form answer");

    expect(query('[data-testid="question-form-dismiss"]').textContent).toBe("关闭");
    expect(query('[data-testid="question-form-dismiss"]').getAttribute("aria-label")).toBe("关闭");
    expect(query('[data-testid="question-form-primary-action"]').textContent).toBe("下一步");

    controller.setEnabled(false);
    expect(query('[data-testid="question-form-question-nav-1"]').textContent).toBe("Question 1");
    expect(query('[data-testid="question-form-question-nav-1"]').getAttribute("aria-label")).toBe("Question 1 of 2");
    expect(query("#opt-1 .opt-label").textContent).toBe("(Recommended) #1 Dark theme");
    expect(qInput.placeholder).toBe("Optional free-form answer to: Which theme?");
    expect(query('[data-testid="question-form-dismiss"]').textContent).toBe("Dismiss");

    controller.setEnabled(true);
    expect(query("#opt-1 .opt-label").textContent).toBe("（推荐）#1 Dark theme");
    expect(qInput.placeholder).toBe("补充回答（可选）：Which theme?");

    controller.dispose();
    expect(query('[data-testid="question-form-question-nav-1"]').textContent).toBe("Question 1");
    expect(query("#opt-1 .opt-label").textContent).toBe("(Recommended) #1 Dark theme");
    expect(qInput.placeholder).toBe("Optional free-form answer to: Which theme?");
    expect(query('[data-testid="question-form-dismiss"]').textContent).toBe("Dismiss");
  });

  it("translates Paseo 0.19 compact settings drawer slider, select subpage and search dock without touching model or profile names", () => {
    document.body.innerHTML = `
      <div data-testid="agent-controls-model-sheet" role="dialog">
        <div data-testid="agent-controls-settings-list">
          <div class="top-card">
            <div data-testid="model-profiles-section"><span class="profile-name">Fast</span></div>
            <button data-testid="agent-controls-model" aria-label="Selected model: Claude Opus 4.5">
              <span class="model-summary">Auto</span>
            </button>
          </div>
          <div class="slider-card">
            <div class="slider-header">
              <span class="slider-title">Thinking</span>
              <span class="slider-value">Low</span>
            </div>
            <div data-testid="agent-controls-thinking" aria-label="Thinking">
              <button data-testid="agent-controls-thinking-max">Max</button>
            </div>
          </div>
          <div data-testid="mode-control">
            <button data-testid="mode-option-full">Full access</button>
          </div>
        </div>
        <div data-testid="agent-controls-select-page">
          <button data-testid="agent-controls-thinking-low">Low</button>
          <button data-testid="mode-option-accept">Accept edits</button>
        </div>
        <div data-testid="agent-controls-select-search">
          <input id="sheet-search" placeholder="搜索 modes..." value="Plan" />
        </div>
      </div>`;

    controller = install(true);
    expect(query(".profile-name").textContent).toBe("Fast");
    expect(query(".model-summary").textContent).toBe("Auto");
    expect(query(".slider-title").textContent).toBe("思考强度");
    expect(query(".slider-value").textContent).toBe("低");
    expect(query('[data-testid="agent-controls-thinking-max"]').textContent).toBe("最高");
    expect(query('[data-testid="mode-option-full"]').textContent).toBe("完全访问");
    expect(query('[data-testid="agent-controls-thinking-low"]').textContent).toBe("低");
    expect(query('[data-testid="mode-option-accept"]').textContent).toBe("自动接受编辑");
    const search = query("#sheet-search") as HTMLInputElement;
    expect(search.placeholder).toBe("搜索模式…");
    expect(search.value).toBe("Plan");

    controller.setEnabled(false);
    expect(query(".slider-value").textContent).toBe("Low");
    expect(query('[data-testid="agent-controls-thinking-low"]').textContent).toBe("Low");
    expect(query('[data-testid="mode-option-accept"]').textContent).toBe("Accept edits");
    expect(search.placeholder).toBe("搜索 modes...");

    controller.setEnabled(true);
    expect(query(".slider-value").textContent).toBe("低");
    expect(query('[data-testid="agent-controls-thinking-low"]').textContent).toBe("低");
    expect(search.placeholder).toBe("搜索模式…");

    controller.dispose();
    expect(query(".slider-value").textContent).toBe("Low");
    expect(query('[data-testid="agent-controls-thinking-low"]').textContent).toBe("Low");
    expect(search.placeholder).toBe("搜索 modes...");
  });

  it("keeps menus translated through backdrop clicks, Escape and exit animations", async () => {
    controller = install(true);
    activate('[data-testid="agent-thinking-selector"]');
    const portal = menu("<span>Extra high</span><span>Ultra</span><span>Persistent</span>");
    await settle();
    expect(portal.textContent).toBe("极高极致持久");
    activate("#unrelated"); // The backdrop intercepts a second click on the trigger.
    await settle();
    expect(portal.textContent).toBe("极高极致持久");
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await settle();
    expect(portal.textContent).toBe("极高极致持久");
    portal.remove();
    const unrelated = menu("<span>Extra high</span>");
    await settle();
    expect(unrelated.textContent).toBe("Extra high");
  });

  it("keeps tooltips translated through exit animations without claiming unrelated tooltips", async () => {
    controller = install(true);
    query('[data-testid="agent-feature-speed"]').dispatchEvent(new Event("pointerover", { bubbles: true }));
    const tooltip = document.createElement("div");
    tooltip.setAttribute("role", "tooltip");
    tooltip.textContent = "Speed: Fast";
    document.body.append(tooltip);
    await settle();
    expect(tooltip.textContent).toBe("速度：快速");
    query("#unrelated").dispatchEvent(new Event("pointerover", { bubbles: true }));
    await settle();
    expect(tooltip.textContent).toBe("速度：快速");
    tooltip.remove();
    const unrelated = document.createElement("div");
    unrelated.setAttribute("role", "tooltip");
    unrelated.textContent = "Fast";
    document.body.append(unrelated);
    await settle();
    expect(unrelated.textContent).toBe("Fast");
  });

  it("keeps a tooltip translated when its trigger unmounts during the exit animation", async () => {
    controller = install(true);
    const control = query('[data-testid="agent-feature-speed"]');
    control.dispatchEvent(new Event("pointerover", { bubbles: true }));
    const tooltip = document.createElement("div");
    tooltip.setAttribute("role", "tooltip");
    tooltip.textContent = "Speed: Fast";
    document.body.append(tooltip);
    await settle();
    expect(tooltip.textContent).toBe("速度：快速");

    control.remove();
    controller.refresh();
    await settle();
    expect(tooltip.textContent).toBe("速度：快速");

    tooltip.firstChild!.nodeValue = "Speed: Fast";
    await settle();
    expect(tooltip.textContent).toBe("速度：快速");
  });

  it.each([
    ["Fast", "速度：快速"],
    ["Ultrafast", "速度：超级快速"],
  ])("keeps %s translated when the exit animation reparents its contents", async (label, translated) => {
    controller = install(true);
    const control = query('[data-testid="agent-feature-speed"]');
    control.dispatchEvent(new Event("pointerover", { bubbles: true }));
    const tooltip = document.createElement("div");
    tooltip.setAttribute("role", "tooltip");
    const content = document.createElement("span");
    content.textContent = `Speed: ${label}`;
    tooltip.append(content);
    document.body.append(tooltip);
    await settle();
    expect(tooltip.textContent).toBe(translated);

    query("#unrelated").dispatchEvent(new Event("pointerover", { bubbles: true }));
    await settle();
    // Reanimated shallow-clones the tooltip and moves its actual children.
    const exiting = tooltip.cloneNode(false) as HTMLElement;
    exiting.append(content);
    document.body.append(exiting);
    tooltip.remove();
    await settle();
    expect(exiting.textContent).toBe(translated);

    content.textContent = `Speed: ${label}`;
    const unrelated = document.createElement("div");
    unrelated.setAttribute("role", "tooltip");
    unrelated.textContent = "Fast";
    document.body.append(unrelated);
    await settle();
    expect(exiting.textContent).toBe(translated);
    expect(unrelated.textContent).toBe("Fast");
    controller.setEnabled(false);
    expect(exiting.textContent).toBe(`Speed: ${label}`);
    expect(exiting.hasAttribute("data-paseo-agent-controls-zh-tooltip")).toBe(false);
  });

  it("retranslates React updates and restores the newest English value when disabled", async () => {
    controller = install(true);
    const control = query('[data-testid="agent-thinking-selector"]');
    control.firstElementChild!.firstChild!.nodeValue = "High";
    control.setAttribute("aria-label", "Select thinking option (High)");
    await settle();
    expect(control.textContent).toBe("高");
    expect(control.getAttribute("aria-label")).toBe("选择思考强度（高）");
    controller.setEnabled(false);
    expect(control.textContent).toBe("High");
    expect(control.getAttribute("aria-label")).toBe("Select thinking option (High)");
    expect(localStorage.getItem("paseo.agent-controls-zh.enabled")).toBe("false");
    controller.setEnabled(true);
    expect(control.textContent).toBe("高");
  });

  it("does not overwrite a host update made just before disposal", () => {
    controller = install(true);
    query('[data-testid="mode-control"]').firstElementChild!.firstChild!.nodeValue = "Custom permission";
    controller.dispose();
    expect(query('[data-testid="mode-control"]').textContent).toBe("Custom permission");
  });

  it("cleans up all nodes and observers on reload or disposal", async () => {
    controller = install(true);
    const replacement = install(true);
    controller.dispose();
    controller = replacement;
    expect(query('[data-testid="mode-control"]').textContent).toBe("完全访问");
    controller.dispose();
    expect(query('[data-testid="mode-control"]').textContent).toBe("Full access");
    const later = document.createElement("button");
    later.setAttribute("data-testid", "agent-thinking-selector");
    later.textContent = "Low";
    document.body.append(later);
    await settle();
    expect(later.textContent).toBe("Low");
  });

  it("remembers the client switch across plugin reloads", () => {
    controller = install(true);
    controller.setEnabled(false);
    controller.dispose();
    controller = install(true);
    expect(controller.getEnabled()).toBe(false);
    expect(query('[data-testid="mode-control"]').textContent).toBe("Full access");
  });

  it("has a safe native fallback", () => {
    controller = install(false);
    expect(controller.supported).toBe(false);
    expect(query('[data-testid="mode-control"]').textContent).toBe("Full access");
    controller.setEnabled(true);
    expect(controller.getEnabled()).toBe(false);
  });

  it("replaces brain SVG with infinity for persistent thinking trigger, dropdown option and compact slider, and restores cleanly", async () => {
    expect(isPersistentThinkingValue("persistent")).toBe(true);
    expect(isPersistentThinkingValue("Persistent")).toBe(true);
    expect(isPersistentThinkingValue("max")).toBe(false);
    expect(isPersistentThinkingLabel("Persistent")).toBe(true);
    expect(isPersistentThinkingLabel(" 持久 ")).toBe(true);
    expect(isPersistentThinkingLabel("Max")).toBe(false);

    const brainSvg = (id: string, stroke = "currentColor") => `
      <svg id="${id}" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="${stroke}">
        <path d="M12 18V5" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
        <path d="M15 13a4 4 0 0 1-3-4" stroke="${stroke}" stroke-width="2" />
        <path d="M6 18a4 4 0 0 1-2-7" display="inline" stroke="${stroke}" stroke-width="2" />
      </svg>`;
    const singlePathSvg = (id: string) => `
      <svg id="${id}" viewBox="0 0 24 24" width="14" height="14" fill="none">
        <path d="m6 9 6 6 6-6" stroke="currentColor" stroke-width="2" />
      </svg>`;

    document.body.innerHTML = `
      <section data-testid="message-input-root">
        <button data-testid="agent-thinking-selector" aria-label="Select thinking option (Persistent)">
          ${brainSvg("trigger-brain", "rgb(240, 240, 240)")}
          <span class="trigger-label">Persistent</span>
          ${singlePathSvg("trigger-chevron")}
        </button>
        <button id="icon-only-trigger" data-testid="agent-thinking-selector" aria-label="选择思考强度（Persistent）">
          ${brainSvg("icon-only-brain")}
        </button>
      </section>
      <div data-testid="agent-controls-model-sheet" role="dialog">
        <div data-testid="agent-controls-settings-list">
          <div class="slider-card">
            <div class="slider-header">
              <div class="slider-leading">${brainSvg("slider-brain")}</div>
              <span class="slider-title">Thinking</span>
              <span class="slider-value">Persistent</span>
            </div>
            <div data-testid="agent-controls-thinking" aria-label="Thinking">
              <button data-testid="agent-controls-thinking-max">Max</button>
              <button data-testid="agent-controls-thinking-persistent">Persistent</button>
            </div>
          </div>
        </div>
      </div>`;

    controller = install(true);

    const expectInfinity = (svgId: string) => {
      const svg = query(`#${svgId}`);
      const paths = Array.from(svg.querySelectorAll("path"));
      expect(paths).toHaveLength(4);
      expect(paths.slice(0, 3).every((p) => p.getAttribute("display") === "none")).toBe(true);
      expect(paths[3].getAttribute("d")).toBe(INFINITY_ICON_PATH);
      expect(paths[3].getAttribute("fill")).toBe("none");
      expect(paths[3].getAttribute("display")).toBeNull();
      return paths;
    };
    const expectBrain = (svgId: string) => {
      const svg = query(`#${svgId}`);
      const paths = Array.from(svg.querySelectorAll("path"));
      expect(paths).toHaveLength(3);
      expect(paths[0].getAttribute("display")).toBeNull();
      expect(paths[1].getAttribute("display")).toBeNull();
      expect(paths[2].getAttribute("display")).toBe("inline");
    };

    const triggerPaths = expectInfinity("trigger-brain");
    expect(triggerPaths[3].getAttribute("stroke")).toBe("rgb(240, 240, 240)");
    expect(query("#icon-only-trigger").getAttribute("aria-label")).toBe("选择思考强度（持久）");
    expectInfinity("icon-only-brain");
    expect(query("#trigger-chevron").querySelectorAll("path")).toHaveLength(1);
    expect(query("#trigger-chevron path").getAttribute("d")).toBe("m6 9 6 6 6-6");
    expectInfinity("slider-brain");

    // Open thinking dropdown menu: only the Persistent option row gets infinity; check SVG untouched.
    activate('[data-testid="agent-thinking-selector"]');
    const portal = menu(`
      <div role="option" aria-label="Low">${brainSvg("opt-low")}<span>Low</span></div>
      <div role="option" aria-label="Max">${brainSvg("opt-max")}<span>Max</span></div>
      <div role="option" aria-label="Ultra">${brainSvg("opt-ultra")}<span>Ultra</span></div>
      <div role="option" aria-label="Persistent" aria-selected="true">
        ${brainSvg("opt-persistent")}<span>Persistent</span>${singlePathSvg("opt-check")}
      </div>`);
    await settle();
    expectBrain("opt-low");
    expectBrain("opt-max");
    expectBrain("opt-ultra");
    expectInfinity("opt-persistent");
    expect(query("#opt-check").querySelectorAll("path")).toHaveLength(1);
    expect(query("#opt-check path").getAttribute("d")).toBe("m6 9 6 6 6-6");

    // Switching trigger and slider away from Persistent restores brain SVGs.
    const trigger = query('[data-testid="agent-thinking-selector"]');
    trigger.setAttribute("aria-label", "Select thinking option (Max)");
    query(".trigger-label").textContent = "Max";
    query(".slider-value").textContent = "Max";
    await settle();
    expectBrain("trigger-brain");
    expectBrain("slider-brain");
    expectInfinity("opt-persistent");

    // Switching back to Persistent restores infinity.
    trigger.setAttribute("aria-label", "Select thinking option (Persistent)");
    query(".trigger-label").textContent = "Persistent";
    query(".slider-value").textContent = "Persistent";
    await settle();
    expectInfinity("trigger-brain");
    expectInfinity("slider-brain");

    // Disabling and re-enabling restores and re-applies cleanly.
    controller.setEnabled(false);
    expectBrain("trigger-brain");
    expectBrain("icon-only-brain");
    expect(query("#icon-only-trigger").getAttribute("aria-label")).toBe("选择思考强度（Persistent）");
    expectBrain("slider-brain");
    expectBrain("opt-persistent");

    controller.setEnabled(true);
    expectInfinity("trigger-brain");
    expectInfinity("icon-only-brain");
    expect(query("#icon-only-trigger").getAttribute("aria-label")).toBe("选择思考强度（持久）");
    expectInfinity("slider-brain");
    portal.remove();
    activate('[data-testid="agent-thinking-selector"]');
    const reopened = menu(`
      <div role="option" aria-label="Max">${brainSvg("opt-max-2")}<span>Max</span></div>
      <div role="option" aria-label="Persistent">${brainSvg("opt-persistent-2")}<span>Persistent</span></div>`);
    await settle();
    expectBrain("opt-max-2");
    expectInfinity("opt-persistent-2");

    controller.dispose();
    expectBrain("trigger-brain");
    expectBrain("icon-only-brain");
    expect(query("#icon-only-trigger").getAttribute("aria-label")).toBe("选择思考强度（Persistent）");
    expectBrain("slider-brain");
    expectBrain("opt-persistent-2");
    reopened.remove();
  });

  it("translates Paseo 0.23.0 iconOnly selectWithValue aria-label and switches to infinity icon", async () => {
    const brainSvg = (id: string) => `
      <svg id="${id}" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor">
        <path d="M12 18V5" stroke="currentColor" stroke-width="2" />
        <path d="M15 13a4 4 0 0 1-3-4" stroke="currentColor" stroke-width="2" />
        <path d="M6 18a4 4 0 0 1-2-7" stroke="currentColor" stroke-width="2" />
      </svg>`;

    document.body.innerHTML = `
      <section data-testid="message-input-root">
        <button id="v023-icon-only" data-testid="agent-thinking-selector" aria-label="选择思考选项（Persistent）">
          ${brainSvg("v023-brain")}
        </button>
        <button id="v023-mode" data-testid="mode-control" aria-label="选择智能体模式（Full access）">
          <span>Full access</span>
        </button>
      </section>`;

    controller = install(true);

    const expectInfinity = (svgId: string) => {
      const paths = Array.from(query(`#${svgId}`).querySelectorAll("path"));
      expect(paths).toHaveLength(4);
      expect(paths.slice(0, 3).every((p) => p.getAttribute("display") === "none")).toBe(true);
      expect(paths[3].getAttribute("d")).toBe(INFINITY_ICON_PATH);
      expect(paths[3].getAttribute("fill")).toBe("none");
    };
    const expectBrain = (svgId: string) => {
      const paths = Array.from(query(`#${svgId}`).querySelectorAll("path"));
      expect(paths).toHaveLength(3);
      expect(paths.every((p) => p.getAttribute("display") === null)).toBe(true);
    };

    const trigger = query("#v023-icon-only");
    expect(trigger.getAttribute("aria-label")).toBe("选择思考选项（持久）");
    expectInfinity("v023-brain");
    expect(query("#v023-mode").getAttribute("aria-label")).toBe("选择智能体模式（完全访问）");
    expect(query("#v023-mode").textContent?.trim()).toBe("完全访问");

    // Switching away from Persistent translates aria-label and restores brain SVG.
    trigger.setAttribute("aria-label", "选择思考选项（Max）");
    await settle();
    expect(trigger.getAttribute("aria-label")).toBe("选择思考选项（最大）");
    expectBrain("v023-brain");

    // Switching back to Persistent restores infinity icon and translated aria-label.
    trigger.setAttribute("aria-label", "选择思考选项（Persistent）");
    await settle();
    expect(trigger.getAttribute("aria-label")).toBe("选择思考选项（持久）");
    expectInfinity("v023-brain");

    // Disabling and disposing restore original Paseo 0.23.0 aria-labels and brain SVG.
    controller.setEnabled(false);
    expect(trigger.getAttribute("aria-label")).toBe("选择思考选项（Persistent）");
    expectBrain("v023-brain");
    expect(query("#v023-mode").getAttribute("aria-label")).toBe("选择智能体模式（Full access）");

    controller.setEnabled(true);
    expect(trigger.getAttribute("aria-label")).toBe("选择思考选项（持久）");
    expectInfinity("v023-brain");

    controller.dispose();
    expect(trigger.getAttribute("aria-label")).toBe("选择思考选项（Persistent）");
    expectBrain("v023-brain");
    expect(query("#v023-mode").getAttribute("aria-label")).toBe("选择智能体模式（Full access）");
  });

  it("updates the Persistent icon and Claude wording in Paseo 0.23.0's narrow settings drawer", async () => {
    const brainSvg = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor">
      <path d="M12 18V5" stroke="currentColor" /><path d="M15 13a4 4 0 0 1-3-4" stroke="currentColor" /></svg>`;
    const pill = (label: string, selected: boolean) =>
      `<button data-testid="agent-controls-thinking-${label.toLowerCase()}" aria-selected="${selected}"><div>${label}</div></button>`;
    // On narrow screens the sheet's test ID sits on its header, beside the list.
    const drawer = (model: string, thinking: string) => {
      document.body.innerHTML = `
        <div data-testid="agent-controls-model-sheet"><div data-testid="sheet-header-close-pill"></div></div>
        <div data-testid="agent-controls-settings-list">
          <div data-testid="agent-controls-model">
            <button aria-label="选择模型（${model}）"></button><div>模型</div><div>${model}</div>
          </div>
          ${thinking}
        </div>`;
    };
    const isInfinity = () => Array.from(query("svg").querySelectorAll("path"))
      .some((path) => path.getAttribute("d") === INFINITY_ICON_PATH);

    // Codex levels are pills: the icon belongs to the section header.
    drawer("GPT-5.6", `<div data-testid="agent-controls-thinking-section">
      <div>${brainSvg}<div>思考</div></div>
      <div data-testid="agent-controls-thinking">${pill("Max", false)}${pill("Persistent", true)}</div>
    </div>`);
    controller = install(true);
    const [max, persistent] = Array.from(document.querySelectorAll("[aria-selected]"));
    expect([max.textContent, persistent.textContent]).toEqual(["最大", "持久"]);
    expect(isInfinity()).toBe(true);
    persistent.setAttribute("aria-selected", "false");
    max.setAttribute("aria-selected", "true");
    await settle();
    expect(isInfinity()).toBe(false);
    max.setAttribute("aria-selected", "false");
    persistent.setAttribute("aria-selected", "true");
    await settle();
    expect(isInfinity()).toBe(true);
    controller.setEnabled(false);
    expect(isInfinity()).toBe(false);
    controller.setEnabled(true);
    expect(isInfinity()).toBe(true);
    controller.dispose();
    expect(isInfinity()).toBe(false);
    expect([max.textContent, persistent.textContent]).toEqual(["Max", "Persistent"]);

    // A longer list opens a second page; its row is named by an overlay button.
    drawer("Kimi K2", `<div data-testid="agent-controls-thinking">
      <button aria-label="选择思考选项（Persistent）"></button>${brainSvg}<div>思考</div><div>Persistent</div>
    </div>`);
    controller = install(true);
    const row = query('[data-testid="agent-controls-thinking"] button');
    expect(row.getAttribute("aria-label")).toBe("选择思考选项（持久）");
    expect(isInfinity()).toBe(true);
    row.setAttribute("aria-label", "选择思考选项（Max）");
    await settle();
    expect(isInfinity()).toBe(false);
    controller.dispose();

    // Claude's own wording needs the provider from the model row inside the list.
    drawer("Opus 4.8", `<div data-testid="agent-controls-thinking" aria-label="选择思考选项（Low）">
      ${brainSvg}<span>Low</span><span>Max</span></div>`);
    controller = install(true);
    const slider = query('[data-testid="agent-controls-thinking"]');
    expect(slider.getAttribute("aria-label")).toBe("选择思考选项（低）");
    expect(Array.from(slider.querySelectorAll("span")).map((label) => label.textContent)).toEqual(["低", "最高"]);
  });
});
