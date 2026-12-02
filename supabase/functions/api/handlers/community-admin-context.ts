// deno-lint-ignore-file no-explicit-any

export type CommunityAdminContext = {
  db: any;
  tid: number;
  body: any;
  rpc: (...args: any[]) => Promise<any>;
  displayName: string;
  user: any;
  verifiedBotToken: string;
  sendAdminReport: (eventName: string, message: string) => Promise<void>;
  getAdminActorLabel: () => Promise<{ role: string; label: string }>;
};
