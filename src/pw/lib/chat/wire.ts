// The part of a chat's permission request (`can_use_tool`, as Claude Code's CLI or a Codex chat's
// shim sends it) that `./cards` reads: the Mac hands the phone the request as it is.

export type ChatAgent = "claude" | "codex" | "antigravity";

export type CanUseToolRequest = {
  subtype: "can_use_tool";
  tool_name: string;
  input: Record<string, unknown>;
  tool_use_id?: string;
  permission_suggestions?: PermissionUpdate[];
  blocked_path?: string;
  decision_reason?: string;
  decision_reason_type?: string;
  title?: string;
  display_name?: string;
  description?: string;
  default_to_no?: boolean;
  suppress_always_allow_rule?: boolean;
  /** Auto mode couldn't check the call: a yes covers this call alone. */
  auto_mode_unchecked?: boolean;
  /** Where "always" may be kept, when the request names them (a Codex chat's: `session` for the
   * chat alone, `userSettings` for Codex's own rules); else every place. */
  places?: PermissionDestination[];
  /** The agent on a card its chat's shim made (its words name it; Codex's "no" asks no reason). */
  agent?: ChatAgent;
  requires_user_interaction?: boolean;
  agent_id?: string;
  /** The MCP server the call goes to. `tool`: its tool by its own name (a Codex chat's card). */
  mcp_server?: { name: string; source?: string; tool?: string };
  /** A connector's arguments as Codex words them for the user, in its order (a Codex chat's card);
   * `input` holds them raw. */
  shown?: { label: string; value: unknown }[];
};

export type PermissionUpdate =
  | { type: "addRules" | "replaceRules" | "removeRules"; rules: { toolName: string; ruleContent?: string }[]; behavior: "allow" | "deny" | "ask"; destination: PermissionDestination }
  | { type: "setMode"; mode: string; destination: PermissionDestination }
  | { type: "addDirectories" | "removeDirectories"; directories: string[]; destination: PermissionDestination };
export type PermissionDestination = "userSettings" | "projectSettings" | "localSettings" | "session" | "cliArg";

type FormChoice = { const?: string; title?: string };
/** A field of such a form: one of a list as bare words (`enum`) or titled (`oneOf`), several of one (`array`). */
export type FormSpec = { type?: string; title?: string; description?: string; enum?: string[]; enumNames?: string[]; oneOf?: FormChoice[]; items?: { enum?: string[]; anyOf?: FormChoice[]; oneOf?: FormChoice[] }; minItems?: number; maxItems?: number; default?: unknown };
