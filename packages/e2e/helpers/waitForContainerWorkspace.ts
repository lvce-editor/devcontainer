import type { Test } from '@lvce-editor/test-worker'

export const waitForContainerWorkspace = async ({
  Command,
}: Pick<Parameters<Test>[0], 'Command'>): Promise<string> => {
  const deadline = Date.now() + 120_000
  let workspaceUri: unknown
  // eslint-disable-next-line e2e/no-manual-retry -- Readiness is an extension RPC state and the pinned runner has no polling assertion for command results.
  while (Date.now() < deadline) {
    workspaceUri = await Command.execute('Workspace.getUri')
    if (
      typeof workspaceUri !== 'string' ||
      (!workspaceUri.endsWith('!') &&
        !/^devcontainers:\/\/\/[a-f0-9]+$/.test(workspaceUri))
    ) {
      continue
    }
    const state = await Command.executeExtensionCommand('devcontainer.getState')
    if (
      state &&
      typeof state === 'object' &&
      'workspaceReady' in state &&
      state.workspaceReady === true
    )
      return workspaceUri
  }
  throw new Error(`Timed out reopening workspace: ${workspaceUri}`)
}
