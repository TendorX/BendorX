// deno-lint-ignore-file no-explicit-any

export type CommunitySubmissionContext = {
  db: any;
  tid: number;
  body: any;
  rpc: (...args: any[]) => Promise<any>;
  displayName: string;
  user: any;
  verifiedBotToken: string;
};
