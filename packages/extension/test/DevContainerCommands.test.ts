import assert from 'node:assert/strict'
import { beforeEach, mock, test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'

const calls: unknown[][] = []
const progressCalls: unknown[][] = []
let workspaceUri = 'file:///workspace'
let result: unknown
let terminalFailure = false
let progressError: Error | undefined
let workspaceChange: Promise<void> | undefined
let workspaceChangeStarted: (() => void) | undefined
let installCommand = 'installer command'
mock.module('@lvce-editor/api', {
  namedExports: {
    closeUri: async () => {},
    createNodeRpc: async () => ({
      invoke: async (method: string) => {
        if (method === 'DevContainer.getDockerInstallCommand') return installCommand
        return result
      },
    }),
    executeCommand: async (...args: unknown[]) => {
      calls.push(args)
      if (args[0] === 'Workspace.setUri') {
        workspaceChangeStarted?.()
        await workspaceChange
      }
      if (terminalFailure && args[0] === 'Terminals.addTerminal') throw new Error('Terminal unavailable')
    },
    getPreference: async () => 'docker',
    getWorkspaceUri: async () => workspaceUri,
    openUri: async () => {},
    showNotification: async (...args: unknown[]) => {
      calls.push(['notification', ...args])
    },
  },
})
mock.module('../src/parts/Progress/Progress.ts', {
  namedExports: {
    appendLine: async () => {},
    run: async (...args: unknown[]) => {
      progressCalls.push(args)
      if (progressError) throw progressError
      return result
    },
  },
})
const Commands = await import('../src/parts/DevContainerCommands/DevContainerCommands.ts')
beforeEach(() => {
  calls.length = 0
  progressCalls.length = 0
  workspaceUri = 'file:///workspace'
  terminalFailure = false
  progressError = undefined
  workspaceChange = undefined
  workspaceChangeStarted = undefined
  result = undefined
})

await test('SSH rejection shows the real error and leaves the workspace unchanged', async () => {
  workspaceUri = 'remote-ssh://example.com/workspace'
  const message = 'Reopening an SSH workspace in a devcontainer is not supported yet.'
  progressError = new Error(message)
  await Commands.openWorkspace()
  assert.deepEqual(calls, [
    [
      'Dialog.show',
      {
        errorCode: undefined,
        message,
        title: 'Error: Could not open devcontainer',
        type: 'error',
      },
    ],
  ])
})

await test('missing Docker opens one structured dialog without a duplicate notification or rejection', async () => {
  result = {
    errorCode: 'E_DEVCONTAINER_START_DOCKER_NOT_INSTALLED',
    errorMessage: 'stack trace',
    missingExecutable: 'docker',
    ok: false,
  }
  await Commands.openWorkspace()
  assert.equal(calls.length, 1)
  assert.equal(calls[0][0], 'Dialog.show')
  assert.partialDeepStrictEqual(calls[0][1], {
    actionCommand: 'devcontainer.installDocker',
    errorCode: 'E_DEVCONTAINER_START_DOCKER_NOT_INSTALLED',
    title: 'Error: Docker executable not found',
  })
})

await test('an unavailable Docker daemon shows a readable dialog with its code and full logs', async () => {
  result = {
    errorCode: 'E_DEVCONTAINER_START_DOCKER_NOT_RUNNING',
    errorMessage: 'DevContainerNode.cliUp failed with exit code 1',
    ok: false,
  }
  await Commands.openWorkspace()
  assert.deepEqual(calls, [
    [
      'Dialog.show',
      {
        actionCommand: 'devcontainer.showLogs',
        actionLabel: 'Show Full Logs',
        errorCode: 'E_DEVCONTAINER_START_DOCKER_NOT_RUNNING',
        message: 'Could not connect to Docker. Start Docker or check your Docker connection, then run Reopen in Container again.',
        title: 'Could not open devcontainer',
        type: 'error',
      },
    ],
  ])
})

await test('an unsupported Docker version shows its code and versions in the error dialog', async () => {
  result = {
    errorCode: 'E_DEVCONTAINER_START_DOCKER_OLD',
    errorMessage: 'Docker is too old for this daemon: client API version 1.24, minimum supported API version 1.44.',
    ok: false,
  }
  await Commands.openWorkspace()
  assert.equal(calls.length, 1)
  assert.partialDeepStrictEqual(calls[0][1], {
    errorCode: 'E_DEVCONTAINER_START_DOCKER_OLD',
    title: 'Error: Could not open devcontainer',
  })
  assert.match((calls[0][1] as { message: string }).message, /client API version 1\.24, minimum supported API version 1\.44/)
})

await test('an unknown startup failure shows full logs with its code', async () => {
  result = {
    errorCode: 'E_DEVCONTAINER_START_UNKNOWN_ERROR',
    errorMessage: 'pull access denied for example/image',
    ok: false,
  }
  await Commands.openWorkspace()
  assert.equal(calls.length, 1)
  assert.equal(calls[0][0], 'Dialog.show')
  assert.partialDeepStrictEqual(calls[0][1], {
    actionCommand: 'devcontainer.showLogs',
    actionLabel: 'Show Full Logs',
    errorCode: 'E_DEVCONTAINER_START_UNKNOWN_ERROR',
    title: 'Could not open devcontainer',
  })
  assert.match((calls[0][1] as { message: string }).message, /pull access denied for example\/image/)
})

await test('install action opens a fresh terminal before sending the host install command', async () => {
  installCommand = 'installer command'
  await Commands.installDocker()
  assert.deepEqual(calls, [['Layout.showPanel', 'Terminals'], ['Terminals.addTerminal'], ['Terminals.sendText', 'installer command\r']])
})

await test('terminal launch failure produces one notification and never sends installation text', async () => {
  terminalFailure = true
  await Commands.installDocker()
  assert.equal(
    calls.some(([name]) => name === 'Terminals.sendText'),
    false,
  )
  assert.equal(calls.at(-1)?.[0], 'notification')
  assert.match(String(calls.at(-1)?.[2]), /Terminal unavailable/)
})

await test('a ready container switches the workspace URI after the extension command returns', async () => {
  result = { ok: true, workspaceUri: 'devcontainers:///abc123' }
  await Commands.openWorkspace()
  assert.equal(calls.length, 0)
  await delay(10)
  assert.deepEqual(calls, [['Workspace.setUri', 'devcontainers:///abc123', '/']])
})

for (const command of ['start', 'openWorkspace'] as const) {
  await test(`${command} waits for setup and connection before scheduling the workspace switch`, async () => {
    const pending = Promise.withResolvers<unknown>()
    result = pending.promise
    const operation = Commands[command]()
    await delay(10)
    assert.deepEqual(progressCalls, [['DevContainer.openWorkspace', 'file:///workspace', 'docker']])
    assert.deepEqual(calls, [])
    pending.resolve({ ok: true, workspaceUri: 'devcontainers:///abc123' })
    await operation
    assert.deepEqual(calls, [])
    await delay(10)
    assert.deepEqual(calls, [['Workspace.setUri', 'devcontainers:///abc123', '/']])
  })

  await test(`${command} leaves the workspace unchanged on failure`, async () => {
    result = { errorMessage: 'Container connection failed', ok: false }
    await Commands[command]()
    await delay(10)
    assert.equal(calls.length, 1)
    assert.equal(calls[0][0], 'Dialog.show')
  })

  await test(`${command} leaves a newly selected workspace open when setup completes`, async () => {
    const pending = Promise.withResolvers<unknown>()
    result = pending.promise
    const operation = Commands[command]()
    await delay(10)
    workspaceUri = 'file:///another-workspace'
    pending.resolve({ ok: true, workspaceUri: 'devcontainers:///abc123' })
    await operation
    await delay(10)
    assert.equal(calls.length, 1)
    assert.equal(calls[0][0], 'Dialog.show')
  })
}

await test('workspace readiness stays false until the deferred view refresh completes', async () => {
  const refresh = Promise.withResolvers<void>()
  const started = Promise.withResolvers<void>()
  workspaceChange = refresh.promise
  workspaceChangeStarted = started.resolve
  result = { ok: true, workspaceUri: 'devcontainers:///abc123' }
  await Commands.openWorkspace()
  const scheduled = await Commands.getState()
  assert.equal(scheduled.workspaceReady, false)
  await started.promise
  const refreshing = await Commands.getState()
  assert.equal(refreshing.workspaceReady, false)
  refresh.resolve()
  await refresh.promise
  await delay(0)
  const ready = await Commands.getState()
  assert.equal(ready.workspaceReady, true)
})

await test('tunnel workspaces reopen through the authenticated remote server without a local Node RPC', async () => {
  workspaceUri = 'remote-server://host/workspace'
  await Commands.openWorkspace()
  assert.deepEqual(calls, [['remote-server.reopenInContainer']])
  assert.deepEqual(progressCalls, [])
})
