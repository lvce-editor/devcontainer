import type { Test } from '@lvce-editor/test-worker'
import { getWorkspaceUri } from '../helpers/getWorkspaceUri.ts'

// Enable after the editor ships dialog-worker's action button support.
export const skip = 1

export const name = 'devcontainer.reopen-build-logs'

export const test: Test = async ({ Command, ComponentState, expect, Locator }) => {
  const localUri = await getWorkspaceUri({ Command }, 'reopen-invalid')
  // eslint-disable-next-line e2e/prefer-typed-api -- pinned @lvce-editor/test-with-playwright does not type this fixture call
  await Command.execute('Workspace.setUri', localUri)
  await Command.executeExtensionCommand('devcontainer.openWorkspace')
  const dialog = Locator('.DialogContent')
  await expect(dialog).toBeVisible()
  const heading = Locator('.DialogHeading')
  await expect(heading).toHaveText('Could not open devcontainer')
  const message = Locator('.DialogMessage')
  await expect(message).toHaveText('The container could not be started. Run “Dev Containers: Show Full Logs” to see what went wrong.')
  const showLogs = Locator('.DialogContent button[name=Action]')
  await expect(showLogs).toBeVisible()
  const { uid } = await ComponentState.getComponent('Dialog')
  await Command.execute('Viewlet.executeViewletCommand', uid, 'handleClickButton', 'Action')
  await expect(dialog).toHaveCount(0)
  const editor = Locator('.Editor')
  await expect(editor).toContainText('missing-Dockerfile')
  if ((await Command.execute('Workspace.getUri')) !== localUri) {
    throw new Error('Viewing build logs must preserve the local workspace')
  }
}
