import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as GetErrorDialog from '../src/parts/GetErrorDialog/GetErrorDialog.ts'

await test('missing Docker has a concise heading, separate code, hint and install action', () => {
  assert.partialDeepStrictEqual(
    GetErrorDialog.getErrorDialog({
      errorCode: 'ENOENT',
      errorMessage: 'CLI stack trace',
      missingExecutable: 'docker',
    }),
    {
      actionCommand: 'devcontainer.installDocker',
      actionLabel: 'Install Docker',
      errorCode: 'ENOENT',
      title: 'Error: Docker executable not found',
    },
  )
  assert.ok(
    !GetErrorDialog.getErrorDialog({
      missingExecutable: 'docker',
    }).message.includes('CLI stack trace'),
  )
})

await test('ENOENT alone never offers to install Docker', () => {
  const result = GetErrorDialog.getErrorDialog({
    errorCode: 'ENOENT',
    errorMessage: 'Error: Error: Dockerfile not found',
  })
  assert.equal(result.actionCommand, undefined)
  assert.equal(result.message, 'Dockerfile not found')
})

await test('unknown errors have a useful fallback', () => {
  assert.equal(
    GetErrorDialog.getErrorDialog({}).message,
    'Could not open the workspace in a container.',
  )
})

await test('missing Podman or custom executables never offer to install Docker', () => {
  for (const executable of [
    'podman',
    '/usr/local/bin/podman',
    '/custom/container-engine',
  ]) {
    const result = GetErrorDialog.getErrorDialog({
      errorCode: 'ENOENT',
      missingExecutable: executable,
    })
    assert.equal(result.actionCommand, undefined)
    assert.equal(result.title, 'Error: Container executable not found')
    assert.ok(result.message.includes(executable))
  }
})

await test('multi-line errors show the summary and each detail on its own line', () => {
  const result = GetErrorDialog.getErrorDialog({
    errorMessage:
      'DevContainerNode.dockerInspectContainer failed with exit code 1\nfailed to connect to the docker API at unix:///var/run/docker.sock; check if the path is correct and if the daemon is running: dial unix /var/run/docker.sock: connect: no such file or directory',
  })
  assert.equal(result.title, 'Error: Could not open devcontainer')
  assert.equal(
    result.message,
    [
      'DevContainerNode.dockerInspectContainer failed with exit code 1',
      '',
      'failed to connect to the docker API at unix:///var/run/docker.sock;',
      'check if the path is correct and if the daemon is running: dial unix /var/run/docker.sock: connect: no such file or directory',
    ].join('\n'),
  )
})

await test('blank and padded detail lines are removed', () => {
  assert.equal(
    GetErrorDialog.getErrorDialog({
      errorMessage: 'Error: summary\n\n  first detail  \n\nsecond detail\n',
    }).message,
    'summary\n\nfirst detail\nsecond detail',
  )
})

await test('single-line errors stay on one line', () => {
  assert.equal(
    GetErrorDialog.getErrorDialog({
      errorMessage: 'Workspace changed; run Reopen in Container again',
    }).message,
    'Workspace changed; run Reopen in Container again',
  )
})
