import type { Test } from '@lvce-editor/test-worker'
import { getWorkspaceUri } from './getWorkspaceUri.ts'
import { waitForContainerWorkspace } from './waitForContainerWorkspace.ts'

export const verifyContainerTerminal = async (
  {
    Command,
    Devcontainer,
    expect,
    FileSystem,
    Locator,
    QuickPick,
  }: Pick<Parameters<Test>[0], 'Command' | 'Devcontainer' | 'FileSystem' | 'Locator' | 'QuickPick' | 'expect'>,
  label = 'Dev Containers: Reopen in Container',
  verifyDisposal = false,
): Promise<void> => {
  const localUri = await getWorkspaceUri({ Command }, 'reopen')
  // eslint-disable-next-line e2e/prefer-typed-api -- pinned @lvce-editor/test-with-playwright does not type this fixture call
  await Command.execute('Workspace.setUri', localUri)
  await FileSystem.writeFile(`${localUri}/.progress-release`, '')
  try {
    await QuickPick.open()
    await QuickPick.setValue(`>${label}`)
    await QuickPick.selectItem(label)
    const workspaceUri = await waitForContainerWorkspace({ Command })
    const containerFile = Locator('.Explorer .TreeItem[aria-label="container-only.txt"]')
    await expect(containerFile).toBeVisible()
    // eslint-disable-next-line e2e/prefer-typed-api -- pinned @lvce-editor/test-with-playwright does not type this fixture call
    await Command.execute('Layout.showPanel', 'Terminals')
    const terminal = Locator('.XtermTerminal')
    await expect(terminal).toBeVisible()
    await expect(terminal).toContainText('# ')
    await Command.execute('Terminals.sendText', 'pwd; id -un; cat container-only.txt; printf "terminal-%s" created > terminal-created.txt\r')
    await expect(terminal).toContainText('/container-workspace')
    await expect(terminal).toContainText('root')
    await expect(terminal).toContainText('built inside the devcontainer')
    await Devcontainer.shouldHaveExecOutput('cat', ['/container-workspace/terminal-created.txt'], 'terminal-created')
    for (let index = 0; index < 3; index++) {
      // eslint-disable-next-line e2e/prefer-typed-api -- pinned @lvce-editor/test-with-playwright does not type this fixture call
      await Command.execute('Layout.showPanel', 'Problems')
      // eslint-disable-next-line e2e/prefer-typed-api -- pinned @lvce-editor/test-with-playwright does not type this fixture call
      await Command.execute('Layout.showPanel', 'Terminals')
      await expect(containerFile).toBeVisible()
      if ((await Command.execute('Workspace.getUri')) !== workspaceUri) {
        throw new Error('Opening the terminal changed the container workspace')
      }
    }

    await Command.execute('Terminals.sendText', 'printf "%s" "$DEVCONTAINER_TERMINAL_TEST" > terminal-env.txt; printf "environment-%s\\n" ready\r')
    await expect(terminal).toContainText('environment-ready')
    await Devcontainer.shouldHaveExecOutput('cat', ['/container-workspace/terminal-env.txt'], 'configured environment')
    await FileSystem.mkdir(`${workspaceUri}/sub folder`)
    await Command.execute('Terminals.addTerminal', `${workspaceUri}/sub%20folder`)
    await expect(terminal).toContainText('# ')
    await Command.execute('Terminals.sendText', 'pwd; printf "subfolder-%s" created > marker.txt\r')
    await expect(terminal).toContainText('/container-workspace/sub folder')
    await Devcontainer.shouldHaveExecOutput('cat', ['/container-workspace/sub folder/marker.txt'], 'subfolder-created')
    if (verifyDisposal) {
      await Command.execute('Terminals.sendText', 'echo $$ > terminal-shell-pid; printf "dispose-%s\\n" ready\r')
      await expect(terminal).toContainText('dispose-ready')
      await Command.execute('Terminals.killTerminal')
      await Devcontainer.shouldHaveExecOutput(
        'sh',
        [
          '-c',
          'pid=$(cat "/container-workspace/sub folder/terminal-shell-pid"); for attempt in $(seq 1 50); do state=$(awk \'{print $3}\' "/proc/$pid/stat" 2>/dev/null || true); if [ -z "$state" ] || [ "$state" = Z ]; then printf disposed; exit; fi; sleep 0.1; done; printf alive',
        ],
        'disposed',
      )
    }
  } finally {
    // eslint-disable-next-line e2e/prefer-typed-api -- pinned @lvce-editor/test-with-playwright does not type this fixture call
    await Command.execute('Workspace.setUri', localUri)
    await Devcontainer.remove()
  }
}
