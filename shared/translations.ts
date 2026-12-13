export const ULTRAFAST_LABEL = "超级快速";

/** Exact UI phrases only. New providers can reuse these without changing their IDs. */
export const phrases: Readonly<Record<string, string>> = {
  "Low": "轻度",
  "Medium": "中",
  "High": "高",
  "Extra": "极高",
  "Extra high": "极高",
  "Extra High": "极高",
  "Very high": "极高",
  "Unknown": "未知",
  "Max": "最大",
  "Maximum": "最大",
  "Ultra": "极致",
  "Ultra code": "极致",
  "Ultra Code": "极致",
  "Persistent": "持久",
  "Minimal": "最低",
  "None": "无",
  "Off": "关闭",
  "On": "开启",
  "Auto": "自动",
  "Automatic": "自动",
  "Adaptive": "自适应",
  "Default": "默认",
  "Thinking": "思考强度",
  "Thinking mode": "思考模式",
  "Reasoning": "推理强度",
  "Reasoning effort": "推理强度",
  "Effort": "思考强度",
  "Select thinking option": "选择思考强度",
  "选择 thinking 选项": "选择思考强度",
  "Full access": "完全访问",
  "Full Access": "完全访问",
  "Read only": "只读",
  "Read-only": "只读",
  "Default permissions": "默认权限",
  "Default Permissions": "默认权限",
  "Auto-review": "自动审查",
  "Auto review": "自动审查",
  "Auto Review": "自动审查",
  "Ask": "询问",
  "Always ask": "始终询问",
  "Always Ask": "始终询问",
  "Ask before edits": "编辑前询问",
  "Auto edit": "自动编辑",
  "Auto-edit": "自动编辑",
  "Auto approve": "自动批准",
  "Auto-approve": "自动批准",
  "Accept edits": "自动接受编辑",
  "Accept Edits": "自动接受编辑",
  "Accept file edits": "自动接受文件编辑",
  "Accept File Edits": "自动接受文件编辑",
  "Allow all": "全部允许",
  "Allow All": "全部允许",
  "Write approval": "写入审批",
  "Write Approval": "写入审批",
  "Auto mode": "自动模式",
  "Bypass": "跳过权限确认",
  "Auto accept edits": "自动接受编辑",
  "Bypass permissions": "跳过权限确认",
  "Bypass Permissions": "跳过权限确认",
  "Don't ask": "不再询问",
  "Plan": "计划",
  "Plan mode": "计划模式",
  "Plan Mode": "计划模式",
  "Build": "构建",
  "Code": "编码",
  "Chat": "对话",
  "Agent": "智能体",
  "Mode": "模式",
  "Change mode": "切换模式",
  "Search modes...": "搜索模式…",
  "搜索 modes...": "搜索模式…",
  "搜索modes...": "搜索模式…",
  "Select agent mode": "选择权限模式",
  "选择 Agent mode": "选择权限模式",
  "Toggle plan mode": "切换计划模式",
  "Enable plan mode": "启用计划模式",
  "Disable plan mode": "关闭计划模式",
  "Enter plan mode": "进入计划模式",
  "Exit plan mode": "退出计划模式",
  "Speed": "速度",
  "Select speed": "选择速度",
  "Fast": "快速",
  "Ultrafast": ULTRAFAST_LABEL,
  "Flex": "弹性",
  "Standard": "标准",
  "Normal": "普通",
  "Fast mode": "快速模式",
  "Fast Mode": "快速模式",
  "Toggle fast mode": "切换快速模式",
  "Enable fast mode": "启用快速模式",
  "Disable fast mode": "关闭快速模式",
  "Features": "功能",
  "Open agent features": "打开智能体功能",
  "打开 Agent features": "打开智能体功能",
  "Auto accept": "自动接受",
  "Auto-accept": "自动接受",
  "Auto Accept": "自动接受",
  "Toggle auto accept": "切换自动接受",
};

export interface TranslationContext {
  provider?: string;
  thinking?: boolean;
}

// javaht/claude-desktop-zh-cn, resources/frontend-hardcoded-zh-CN.json
// Reference revision: 25afa23cd37d32ec4f95a640213c2bb19fa4fa8d.
// Claude calls the fourth level "Extra"; Paseo exposes it as "Extra high".
// The reference does not define Ultra; "Ultracode" is this plugin's display choice.
export const claudeThinking: Readonly<Record<string, string>> = {
  "Low": "低",
  "Medium": "中",
  "High": "高",
  "Extra": "极高",
  "Extra high": "极高",
  "Extra High": "极高",
  "Max": "最高",
  "Maximum": "最高",
  "Ultra": "Ultracode",
  "Ultra code": "Ultracode",
  "Ultra Code": "Ultracode",
  "Ultracode": "Ultracode",
};

const patterns: readonly [RegExp, (match: RegExpMatchArray, context: TranslationContext) => string][] = [
  [/^Speed:\s*(.+)$/, (m, context) => `速度：${translatePhrase(m[1], context)}`],
  [/^Fast mode:\s*(.+)$/, (m, context) => `快速模式：${translatePhrase(m[1], context)}`],
  [/^Plan mode:\s*(.+)$/, (m, context) => `计划模式：${translatePhrase(m[1], context)}`],
  [/^Ultracode:\s*(.+)$/i, (m, context) => `Ultracode：${translatePhrase(m[1], context)}`],
  [/^(?:Select thinking option|选择 thinking 选项)\s*[（(](.+)[）)]$/,
    (m, context) => `选择思考强度（${translatePhrase(m[1], { ...context, thinking: true })}）`],
  [/^(?:Select agent mode|选择 Agent mode)\s*[（(](.+)[）)]$/,
    (m, context) => `选择权限模式（${translatePhrase(m[1], context)}）`],
];

export function translatePhrase(text: string, context: TranslationContext = {}): string {
  const trimmed = text.trim();
  const isClaude = /^(?:claude|claude-code)(?:\/|$)/i.test(context.provider ?? "");
  let translated = isClaude && context.thinking && Object.hasOwn(claudeThinking, trimmed)
    ? claudeThinking[trimmed]
    : Object.hasOwn(phrases, trimmed) ? phrases[trimmed] : undefined;
  if (!translated) {
    for (const [pattern, format] of patterns) {
      const match = trimmed.match(pattern);
      if (match) {
        translated = format(match, context);
        break;
      }
    }
  }
  if (!translated || translated === trimmed) return text;
  return text.slice(0, text.length - text.trimStart().length)
    + translated + text.slice(text.trimEnd().length);
}

const FACTS_SEPARATOR = " \u00b7 ";
const TOKEN_SUMMARY = /\btokens\s*\(\d+%\)$/i;

const FACTS_THINKING_TERMS: ReadonlySet<string> = new Set([
  "Low", "Medium", "High", "Extra", "Extra high", "Extra High", "Very high",
  "Unknown", "Max", "Maximum", "Ultra", "Ultra code", "Ultra Code", "Ultracode",
  "Persistent",
  "Minimal", "None", "Off", "On", "Auto", "Automatic", "Adaptive", "Default",
  "轻度", "低", "中", "高", "极高", "未知", "最大", "最高", "极致", "持久", "最低", "无",
  "关闭", "开启", "自动", "自适应", "默认",
]);

const FACTS_MODE_TERMS: ReadonlySet<string> = new Set([
  "Default", "Auto", "Plan", "Build", "Code", "Chat", "Agent", "Ask", "Bypass",
  "Full access", "Full Access",
  "Read only", "Read-only",
  "Default permissions", "Default Permissions",
  "Auto-review", "Auto review", "Auto Review",
  "Always ask", "Always Ask",
  "Ask before edits",
  "Auto edit", "Auto-edit",
  "Auto approve", "Auto-approve",
  "Accept edits", "Accept Edits",
  "Accept file edits", "Accept File Edits",
  "Auto accept edits",
  "Allow all", "Allow All",
  "Write approval", "Write Approval",
  "Auto mode",
  "Bypass permissions", "Bypass Permissions",
  "Don't ask",
  "Plan mode", "Plan Mode",
  "Auto accept", "Auto-accept", "Auto Accept",
  "默认", "自动", "计划", "构建", "编码", "对话", "智能体", "询问", "跳过权限确认",
  "完全访问", "只读", "默认权限", "自动审查", "始终询问", "编辑前询问",
  "自动编辑", "自动批准", "自动接受编辑", "自动接受文件编辑",
  "全部允许", "写入审批", "自动模式", "不再询问", "计划模式", "自动接受",
]);

export function translateFactsLine(text: string, provider?: string): string {
  const trimmed = text.trim();
  const parts = trimmed.split(FACTS_SEPARATOR);
  if (parts.length < 2) return text;
  const end = TOKEN_SUMMARY.test(parts[parts.length - 1]) ? parts.length - 2 : parts.length - 1;
  if (end < 1) return text;

  const effectiveProvider = provider
    ?? (/\b(?:claude|opus|sonnet|haiku)\b/i.test(parts[0]) ? "claude" : undefined);
  const next = [...parts];
  let changed = false;

  if (FACTS_MODE_TERMS.has(parts[end])) {
    const modeLabel = translatePhrase(parts[end], { provider: effectiveProvider, thinking: false });
    if (modeLabel !== parts[end]) {
      next[end] = modeLabel;
      changed = true;
    }
    if (end - 1 >= 1 && FACTS_THINKING_TERMS.has(parts[end - 1])) {
      const thinkingLabel = translatePhrase(parts[end - 1], { provider: effectiveProvider, thinking: true });
      if (thinkingLabel !== parts[end - 1]) {
        next[end - 1] = thinkingLabel;
        changed = true;
      }
    }
  } else if (FACTS_THINKING_TERMS.has(parts[end])) {
    const thinkingLabel = translatePhrase(parts[end], { provider: effectiveProvider, thinking: true });
    if (thinkingLabel !== parts[end]) {
      next[end] = thinkingLabel;
      changed = true;
    }
  }

  if (!changed) return text;
  return text.slice(0, text.length - text.trimStart().length)
    + next.join(FACTS_SEPARATOR) + text.slice(text.trimEnd().length);
}

/**
 * Dedicated tool-call action labels (kept separate from UI control `phrases`
 * so action words like Read/Edit/Write/Search/Task/Shell never leak into
 * unrelated controls). Covers Paseo's buildToolCallDisplayModel,
 * all 68 entries of PASEO_TOOL_CATALOG, and common normalized tool names.
 */
const PASEO_TOOL_COMPLETED_LABELS: Readonly<Record<string, string>> = {
  "Created agent": "已创建智能体",
  "Sent message": "已发送消息",
  "Checked agent": "已查看智能体",
  "Read agent activity": "已读取智能体动态",
  "Listed agents": "已列出智能体",
  "Updated agent": "已更新智能体",
  "Set agent mode": "已设置智能体模式",
  "Canceled agent": "已取消智能体",
  "Archived agent": "已归档智能体",
  "Killed agent": "已终止智能体",
  "Listed permissions": "已列出权限请求",
  "Responded to permission": "已回复权限请求",
  "Created workspace": "已创建工作区",
  "Listed hosts": "已列出主机",
  "Listed workspaces": "已列出工作区",
  "Inspected workspace": "已查看工作区",
  "Renamed workspace": "已重命名工作区",
  "Updated workspace": "已更新工作区",
  "Archived workspace": "已归档工作区",
  "Listed scripts": "已列出脚本",
  "Started script": "已启动脚本",
  "Stopped script": "已停止脚本",
  "Created terminal": "已创建终端",
  "Listed terminals": "已列出终端",
  "Read terminal": "已读取终端",
  "Sent keys": "已发送按键",
  "Killed terminal": "已终止终端",
  "Watching change request": "已关注变更请求",
  "Stopped watching change request": "已取消关注变更请求",
  "Change request update": "变更请求更新",
  "Created schedule": "已创建定时任务",
  "Created heartbeat": "已创建心跳任务",
  "Updated schedule": "已更新定时任务",
  "Listed schedules": "已列出定时任务",
  "Inspected schedule": "已查看定时任务",
  "Read schedule logs": "已读取定时任务日志",
  "Ran schedule": "已运行定时任务",
  "Paused schedule": "已暂停定时任务",
  "Resumed schedule": "已恢复定时任务",
  "Deleted schedule": "已删除定时任务",
  "Deleted heartbeat": "已删除心跳任务",
  "Listed providers": "已列出提供方",
  "Listed models": "已列出模型",
  "Listed profiles": "已列出预设",
  "Inspected provider": "已查看提供方",
  "Listed browser hosts": "已列出浏览器主机",
  "Listed browser tabs": "已列出浏览器标签页",
  "Opened browser tab": "已打开浏览器标签页",
  "Closed browser tab": "已关闭浏览器标签页",
  "Navigated": "已打开网页",
  "Went back": "已后退",
  "Went forward": "已前进",
  "Reloaded page": "已刷新页面",
  "Snapshotted page": "已获取页面快照",
  "Took screenshot": "已截取屏幕截图",
  "Clicked element": "已点击元素",
  "Hovered element": "已悬停元素",
  "Dragged element": "已拖拽元素",
  "Filled field": "已填写输入框",
  "Selected option": "已选择选项",
  "Typed text": "已输入文本",
  "Pressed key": "已按下按键",
  "Uploaded files": "已上传文件",
  "Waited for page": "已等待页面",
  "Scrolled page": "已滚动页面",
  "Resized browser": "已调整浏览器尺寸",
  "Read browser logs": "已读取浏览器日志",
  "Ran JavaScript": "已执行 JavaScript",
};

const PASEO_TOOL_COMPLETED_LOWER: ReadonlyMap<string, string> = new Map(
  Object.entries(PASEO_TOOL_COMPLETED_LABELS).map(([key, value]) => [key.toLowerCase(), value]),
);

export const toolLabels: Readonly<Record<string, string>> = {
  // Module 5596 standard tool call actions.
  "Read": "读取",
  "Edit": "编辑",
  "Write": "写入",
  "Search": "搜索",
  "Fetch": "获取",
  "Shell": "执行",
  "Worktree setup": "工作树初始化",
  "Task": "任务",
  "Plan": "计划",
  "Thinking": "思考",
  "Terminal": "终端",

  // Module 5599 PASEO_TOOL_CATALOG completed labels (present-tense labels below override shared keys).
  ...PASEO_TOOL_COMPLETED_LABELS,

  // PASEO_TOOL_CATALOG active labels (all 68 entries).
  "Create agent": "创建智能体",
  "Send message": "发送消息",
  "Check agent": "查看智能体",
  "Read agent activity": "读取智能体动态",
  "List agents": "列出智能体",
  "Update agent": "更新智能体",
  "Set agent mode": "设置智能体模式",
  "Cancel agent": "取消智能体",
  "Archive agent": "归档智能体",
  "Kill agent": "终止智能体",
  "List permissions": "列出权限请求",
  "Respond to permission": "回复权限请求",
  "Create workspace": "创建工作区",
  "List hosts": "列出主机",
  "List workspaces": "列出工作区",
  "Inspect workspace": "查看工作区",
  "Rename workspace": "重命名工作区",
  "Update workspace": "更新工作区",
  "Archive workspace": "归档工作区",
  "List scripts": "列出脚本",
  "Start script": "启动脚本",
  "Stop script": "停止脚本",
  "Create terminal": "创建终端",
  "List terminals": "列出终端",
  "Read terminal": "读取终端",
  "Send keys": "发送按键",
  "Kill terminal": "终止终端",
  "Watch change request": "关注变更请求",
  "Stop watching change request": "取消关注变更请求",
  "Change request update": "变更请求更新",
  "Create schedule": "创建定时任务",
  "Create heartbeat": "创建心跳任务",
  "Update schedule": "更新定时任务",
  "List schedules": "列出定时任务",
  "Inspect schedule": "查看定时任务",
  "Read schedule logs": "读取定时任务日志",
  "Run schedule": "运行定时任务",
  "Pause schedule": "暂停定时任务",
  "Resume schedule": "恢复定时任务",
  "Delete schedule": "删除定时任务",
  "Delete heartbeat": "删除心跳任务",
  "List providers": "列出提供方",
  "List models": "列出模型",
  "List profiles": "列出预设",
  "Inspect provider": "查看提供方",
  "List browser hosts": "列出浏览器主机",
  "List browser tabs": "列出浏览器标签页",
  "Open browser tab": "打开浏览器标签页",
  "Close browser tab": "关闭浏览器标签页",
  "Navigate": "打开网页",
  "Go back": "后退",
  "Go forward": "前进",
  "Reload page": "刷新页面",
  "Snapshot page": "获取页面快照",
  "Take screenshot": "截取屏幕截图",
  "Click element": "点击元素",
  "Hover element": "悬停元素",
  "Drag element": "拖拽元素",
  "Fill field": "填写输入框",
  "Select option": "选择选项",
  "Type text": "输入文本",
  "Press key": "按下按键",
  "Upload files": "上传文件",
  "Wait for page": "等待页面",
  "Scroll page": "滚动页面",
  "Resize browser": "调整浏览器尺寸",
  "Read browser logs": "读取浏览器日志",
  "Run JavaScript": "执行 JavaScript",

  // Common normalized tool names produced by buildToolCallDisplayModel's normalizer.
  "Glob": "查找文件",
  "Grep": "内容搜索",
  "Web search": "联网搜索",
  "Web fetch": "抓取网页",
  "Read file": "读取文件",
  "Edit file": "编辑文件",
  "Write file": "写入文件",
  "Run command": "执行命令",
  "List dir": "列出目录",
  "Find by name": "按名称查找",
  "Grep search": "内容搜索",
  "Search web": "联网搜索",
  "Todo write": "更新待办",
  "Ask question": "询问用户",
  "Apply patch": "应用补丁",
  "Update plan": "更新计划",
  "Multi edit": "批量编辑",
  "Bash": "执行命令",
  "Invoke subagent": "启动子智能体",
  "Define subagent": "定义子智能体",
  "Manage subagents": "管理子智能体",
  "Manage task": "管理任务",
  "Schedule": "定时任务",
  "Run workflow": "运行工作流",
  "Read resource": "读取资源",
  "List resources": "列出资源",
  "Call mcp tool": "调用 MCP 工具",
  "Update steps": "更新步骤",
  "View file": "查看文件",
  "Write to file": "写入文件",
  "Replace file content": "编辑文件",
  "Multi replace file content": "批量编辑",

  // Timeline notification / agent lifecycle event tool names (modules 3806 & 5601).
  "Agent finished": "智能体已完成",
  "Agent errored": "智能体出错",
  "Agent needs permission": "智能体需要权限",
  "Agent closed": "智能体已关闭",
  "Agent message": "智能体消息",
  "Heartbeat": "心跳",
  "Message received": "收到消息",
  "Agent needs attention": "智能体需要关注",
};

export function translateToolLabel(text: string): string {
  const trimmed = text.trim();
  if (!Object.hasOwn(toolLabels, trimmed)) return text;
  const translated = toolLabels[trimmed];
  if (translated === trimmed) return text;
  return text.slice(0, text.length - text.trimStart().length)
    + translated + text.slice(text.trimEnd().length);
}

const TOOL_GROUP_DELIMITERS = /([,，]\s*(?:并|和|and)\s+|\s+(?:并|和|and)\s+|[,，]\s*)/;
const TOOL_GROUP_ITEM = /^(.+?)(\s*\u00d7\d+)?$/;

export function translateToolGroupSummary(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return text;
  const tokens = trimmed.split(TOOL_GROUP_DELIMITERS);
  let changed = false;
  for (let i = 0; i < tokens.length; i += 2) {
    const match = tokens[i].match(TOOL_GROUP_ITEM);
    if (!match) continue;
    const translated = PASEO_TOOL_COMPLETED_LOWER.get(match[1].trim().toLowerCase());
    if (translated) {
      tokens[i] = `${translated}${match[2] ?? ""}`;
      changed = true;
    }
  }
  if (!changed) return text;
  return text.slice(0, text.length - text.trimStart().length)
    + tokens.join("") + text.slice(text.trimEnd().length);
}

function preserveWhitespace(text: string, translated: string): string {
  const trimmed = text.trim();
  if (!translated || translated === trimmed) return text;
  return text.slice(0, text.length - text.trimStart().length)
    + translated + text.slice(text.trimEnd().length);
}

export function translateQuestionHeader(text: string): string {
  const trimmed = text.trim();
  let match = trimmed.match(/^Question\s+(\d+)\s+of\s+(\d+)$/i);
  if (match) return preserveWhitespace(text, `第 ${match[1]} / ${match[2]} 题`);
  match = trimmed.match(/^Question\s+(\d+)$/i);
  if (match) return preserveWhitespace(text, `问题 ${match[1]}`);
  return text;
}

const QUESTION_PLACEHOLDERS: Readonly<Record<string, string>> = {
  "Type your answer...": "输入你的回答…",
  "Other...": "其他…",
};

export function translateQuestionPlaceholder(text: string): string {
  const trimmed = text.trim();
  if (Object.hasOwn(QUESTION_PLACEHOLDERS, trimmed)) {
    return preserveWhitespace(text, QUESTION_PLACEHOLDERS[trimmed]);
  }
  let match = trimmed.match(/^Optional free-form answer to:\s*(.+)$/i);
  if (match) return preserveWhitespace(text, `补充回答（可选）：${match[1]}`);
  if (/^Optional free-form answer$/i.test(trimmed)) {
    return preserveWhitespace(text, "补充回答（可选）");
  }
  match = trimmed.match(/^Free-form answer to:\s*(.+)$/i);
  if (match) return preserveWhitespace(text, `补充回答：${match[1]}`);
  if (/^Free-form answer$/i.test(trimmed)) {
    return preserveWhitespace(text, "补充回答");
  }
  return text;
}

export function translateQuestionOptionPrefix(text: string): string {
  return text.replace(/^(\s*)\(Recommended\)\s*/i, "$1（推荐）");
}

const QUESTION_ACTIONS: Readonly<Record<string, string>> = {
  "Dismiss": "关闭",
  "Skip": "跳过",
  "Cancel": "取消",
  "Next": "下一步",
  "Submit": "提交",
};

/**
 * Surfaces that Paseo still renders with hardcoded English in 0.21.x:
 * host settings cards and the workspace Undo entry in the Command Center.
 * Exact full-phrase matches only; keep this list free of short generic words
 * so chat text and file names are never rewritten.
 */
const SURFACE_PHRASES: Readonly<Record<string, string>> = {
  "Terminal agents": "终端智能体",
  "Enable terminal agent hooks": "启用终端智能体钩子",
  "Get notifications and status from terminal agents. This installs hooks in your agent config files.":
    "从终端智能体获取通知和状态。这会在你的智能体配置文件中安装钩子。",
  "Archive merged PR workspaces": "归档已合并 PR 的工作区",
  "Automatically archive clean Paseo workspaces after their pull request is merged":
    "拉取请求合并后，自动归档干净的 Paseo 工作区",
  "Undo archive workspace": "撤销归档工作区",
  // Core action titles used verbatim as shortcut labels (Paseo 0.21.x).
  "Pin chat": "置顶会话",
  // Installed-plugin rows use the manifest name; Paseo ignores translations here.
  "Paseo Chinese Localization": "Paseo 整体汉化",
};

/** Usage window names supplied by providers as English data. Scoped to the Usage surface. */
const USAGE_PHRASES: Readonly<Record<string, string>> = {
  "Rolling": "滚动窗口",
  "Rolling window": "滚动窗口",
};

export function translateSurfacePhrase(text: string): string {
  const trimmed = text.trim();
  if (!Object.hasOwn(SURFACE_PHRASES, trimmed)) return text;
  return preserveWhitespace(text, SURFACE_PHRASES[trimmed]);
}

export function translateUsagePhrase(text: string): string {
  const trimmed = text.trim();
  if (!Object.hasOwn(USAGE_PHRASES, trimmed)) return text;
  return preserveWhitespace(text, USAGE_PHRASES[trimmed]);
}

export function translateQuestionAction(text: string): string {
  const trimmed = text.trim();
  if (!Object.hasOwn(QUESTION_ACTIONS, trimmed)) return text;
  return preserveWhitespace(text, QUESTION_ACTIONS[trimmed]);
}
