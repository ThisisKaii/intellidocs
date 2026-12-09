/**
 * True on the deployed server. NODE_ENV alone is not enough: the Render service does not get
 * NODE_ENV=production, but Render sets RENDER=true on every service it runs.
 */
export function isProduction(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV === 'production' || env.RENDER === 'true'
}
