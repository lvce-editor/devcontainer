import type { Test } from '@lvce-editor/test-worker'
import { getWorkspaceUri } from '../helpers/getWorkspaceUri.ts'

export const name = 'devcontainer.reopen-docker-daemon-unavailable'

export const test: Test = async ({ Command, Devcontainer, expect, Locator }) => {
  const localUri = await getWorkspaceUri({ Command }, 'docker-daemon-unavailable')
  // eslint-disable-next-line e2e/prefer-typed-api -- pinned @lvce-editor/test-with-playwright does not type this fixture call
  await Command.execute('Workspace.setUri', localUri)
  await Devcontainer.setDockerPath(`${new URL(localUri).pathname}/docker`)
  try {
    await Command.executeExtensionCommand('devcontainer.openWorkspace')
    const message = Locator('.DialogMessage')
    await expect(message).toContainText('Could not connect to Docker. Start Docker')
    const code = Locator('.DialogErrorCode')
    await expect(code).toContainText('E_DOCKER_DAEMON_NOT_RUNNING')
    if ((await Command.execute('Workspace.getUri')) !== localUri) {
      throw new Error('Failed startup must preserve the local workspace')
    }
    await Command.execute('Viewlet.closeWidget', 'Dialog')
    await Command.executeExtensionCommand('devcontainer.showLogs')
    const editor = Locator('.Editor')
    await expect(editor).toContainText('failed to connect to the docker API')
  } finally {
    await Devcontainer.setDockerPath('docker')
  }
}
