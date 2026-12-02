// deno-lint-ignore-file no-explicit-any

export type SupportContext = {
  db: any;
  tid: number;
  body: any;
  displayName: string;
  user: { username?: string };
  rpc: (functionName: string, args: Record<string, unknown>) => Promise<any>;
  sendAdminReport: (eventName: string, message: string) => Promise<void>;
};
