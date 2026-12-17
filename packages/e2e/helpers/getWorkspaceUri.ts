import type { Test } from '@lvce-editor/test-worker'

const toFileUri = (url: URL): string => {
  return url.protocol === 'file:' ? url.href : `file://${url.pathname.slice('/remote'.length)}`
}

export const getWorkspaceUri = async ({ Command }: Pick<Parameters<Test>[0], 'Command'>, fixture: string): Promise<string> => {
  const source = toFileUri(new URL(import.meta.resolve(`../fixtures/${fixture}`)))
  // eslint-disable-next-line e2e/no-nondeterministic-values -- each run needs its own workspace folder: dev container connections/containers are keyed by workspace path and the copy persists across reloads
  const id = crypto.randomUUID()
  const workspace = toFileUri(new URL(import.meta.resolve(`../.tmp/fixtures/${fixture}-${id}`)))
  await Command.execute('FileSystem.copy', source, workspace)
  return workspace
}
