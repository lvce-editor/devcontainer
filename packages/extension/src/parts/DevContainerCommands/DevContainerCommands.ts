import {
  executeCommand,
  getPreference,
  showNotification,
} from '@lvce-editor/api'
import * as BuildError from '../BuildError/BuildError.ts'
import * as GetErrorDialog from '../GetErrorDialog/GetErrorDialog.ts'
import * as Progress from '../Progress/Progress.ts'
import * as Rpc from '../Rpc/Rpc.ts'
import * as Workspace from '../Workspace/Workspace.ts'

let containerCliOverride: string | undefined
let pendingWorkspaceChanges = 0

const getContainerCli = async (): Promise<string> => {
  const value =
    containerCliOverride ??
    (await getPreference('devcontainer.containerCli')) ??
    'docker'
  if (typeof value !== 'string' || !value.trim()) {
    throw new TypeError(
      'devcontainer.containerCli must be a non-empty executable name or path',
    )
  }
  return value
}

const invokeForCurrentWorkspace = async (
  method: string,
  options: Record<string, unknown> = {},
) => {
  const workspaceFolder = await Workspace.getFolder()
  return Rpc.invoke(method, {
    ...options,
    workspaceFolder,
  })
}

export const stop = () => {
  return invokeForCurrentWorkspace('DevContainer.stop')
}

export const getState = async () => {
  const state = await invokeForCurrentWorkspace('DevContainer.getState')
  if (!state || typeof state !== 'object')
    throw new TypeError('Invalid devcontainer state')
  return { ...state, workspaceReady: pendingWorkspaceChanges === 0 }
}

export const exec = (command: string, args: readonly string[] = []) => {
  return invokeForCurrentWorkspace('DevContainer.exec', { args, command })
}

export const remove = () => {
  return invokeForCurrentWorkspace('DevContainer.remove')
}

export const setDockerPath = (path: string) => {
  containerCliOverride = path === 'docker' ? undefined : path
  return Rpc.invoke('DevContainer.setDockerPath', path)
}

export const openWorkspace = async (): Promise<void> => {
  try {
    const originalWorkspace = await Workspace.getFolder()
    if (originalWorkspace.startsWith('remote-server://')) {
      await executeCommand('remote-server.reopenInContainer')
      return
    }
    const result = (await Progress.run(
      'DevContainer.openWorkspace',
      originalWorkspace,
      await getContainerCli(),
    )) as {
      ok?: boolean
      workspaceUri?: string
      missingExecutable?: string
      errorCode?: string
      errorMessage?: string
    }
    if (!result.ok || !result.workspaceUri?.startsWith('devcontainers:///')) {
      await Progress.appendLine(
        `Failed to open devcontainer workspace: ${result.errorMessage || 'Unknown error'}`,
      )
      if (
        result.errorCode &&
        [
          'E_DOCKER_DAEMON_NOT_RUNNING',
          'DEVCONTAINER_CLI_ERROR',
          'DEVCONTAINER_JSON_PARSE_ERROR',
        ].includes(result.errorCode)
      ) {
        await BuildError.showError(result, originalWorkspace)
        return
      }
      await executeCommand('Dialog.show', GetErrorDialog.getErrorDialog(result))
      return
    }
    if ((await Workspace.getFolder()) !== originalWorkspace) {
      throw new Error(
        'The workspace changed while the devcontainer was building. Run Reopen in Container again for the desired workspace.',
      )
    }
    await Progress.appendLine('Container ready. Opening the workspace…')
    const { workspaceUri } = result
    // Workspace refresh reads this extension's provider. Let the originating
    // command return before re-entering its RPC with filesystem requests.
    pendingWorkspaceChanges++
    setTimeout(() => {
      void executeCommand('Workspace.setUri', workspaceUri, '/')
        .then(
          () => Progress.appendLine('Connected to the devcontainer workspace.'),
          async (error: unknown) => {
            await Progress.appendLine(
              `Failed to open devcontainer workspace: ${String(error)}`,
            )
            void showNotification(
              'error',
              `Failed to open devcontainer workspace: ${String(error)}`,
            )
          },
        )
        .finally(() => {
          pendingWorkspaceChanges--
        })
    }, 0)
  } catch (error) {
    await Progress.appendLine(
      `Failed to open devcontainer workspace: ${error instanceof Error ? error.message : String(error)}`,
    )
    await executeCommand(
      'Dialog.show',
      GetErrorDialog.getErrorDialog({
        errorMessage: error instanceof Error ? error.message : String(error),
      }),
    )
  }
}

export const start = (): Promise<void> => {
  return openWorkspace()
}

export const installDocker = async (): Promise<void> => {
  try {
    const command = (await Rpc.invoke(
      'DevContainer.getDockerInstallCommand',
    )) as string
    await executeCommand('Layout.showPanel', 'Terminals')
    await executeCommand('Terminals.addTerminal')
    await executeCommand('Terminals.sendText', `${command}\r`)
  } catch (error) {
    await showNotification(
      'error',
      `Could not open Docker installation: ${error instanceof Error ? error.message : String(error)}. Install Docker from https://docs.docker.com/get-docker/`,
    )
  }
}

export const getTerminalSpawnOptions = (workspaceUri: string, cwd = '') => {
  return Rpc.invoke('DevContainer.getTerminalSpawnOptions', workspaceUri, cwd)
}

export const disposeTerminal = (token: string) => {
  return Rpc.invoke('DevContainer.disposeTerminal', token)
}
