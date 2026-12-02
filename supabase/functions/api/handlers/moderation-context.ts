// deno-lint-ignore-file no-explicit-any

export type ModerationContext = {
  db: any;
  tid: number;
  body: any;
  rpc: (...args: any[]) => Promise<any>;
  displayName: string;
  user: any;
  verifiedBotToken: string;
  cacheTelegramProfilePhoto: (userId: number) => Promise<string | null>;
};
