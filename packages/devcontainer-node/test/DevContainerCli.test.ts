import { afterEach, expect, test } from '@jest/globals'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as DevContainerCli from '../src/parts/DevContainerCli/DevContainerCli.js'

test('getCliReadConfigurationArgs', () => {
  expect(
    DevContainerCli.getCliReadConfigurationArgs({
      workspaceFolder: '/workspace',
    }),
  ).toEqual([
    'read-configuration',
    '--workspace-folder',
    '/workspace',
    '--docker-path',
    'docker',
  ])
})

test('getCliUpArgs', () => {
  expect(
    DevContainerCli.getCliUpArgs({
      workspaceFolder: '/workspace',
    }),
  ).toEqual([
    'up',
    '--workspace-folder',
    '/workspace',
    '--no-lockfile',
    '--include-merged-configuration',
    '--log-format',
    'text',
    '--log-level',
    'debug',
    '--docker-path',
    'docker',
  ])
})

test('getCliUpArgs stops at the readiness boundary when requested', () => {
  expect(
    DevContainerCli.getCliUpArgs({
      skipNonBlockingCommands: true,
      workspaceFolder: '/workspace',
    }),
  ).toContain('--skip-non-blocking-commands')
})

test('getCliUpArgs accepts a lifecycle readiness override', () => {
  expect(
    DevContainerCli.getCliUpArgs({
      overrideConfig: '/tmp/devcontainer-override.json',
      workspaceFolder: '/workspace',
    }),
  ).toContain('--override-config')
  expect(
    DevContainerCli.getCliUpArgs({
      overrideConfig: '/tmp/devcontainer-override.json',
      workspaceFolder: '/workspace',
    }),
  ).toContain('/tmp/devcontainer-override.json')
})

test('getDefaultWaitForOverride waits through post-create only when unset', () => {
  expect(
    DevContainerCli.getDefaultWaitForOverride({
      features: { 'example/feature': {} },
      image: 'alpine',
      postCreateCommand: 'npm install',
    }),
  ).toEqual({
    features: { 'example/feature': {} },
    image: 'alpine',
    postCreateCommand: 'npm install',
    waitFor: 'postCreateCommand',
  })
  expect(
    DevContainerCli.getDefaultWaitForOverride({ waitFor: 'postStartCommand' }),
  ).toBeUndefined()
  expect(DevContainerCli.getDefaultWaitForOverride(undefined)).toBeUndefined()
})

test('getCliExecArgs', () => {
  expect(
    DevContainerCli.getCliExecArgs({
      args: ['--version'],
      command: 'node',
      workspaceFolder: '/workspace',
    }),
  ).toEqual([
    'exec',
    '--workspace-folder',
    '/workspace',
    '--docker-path',
    'docker',
    'node',
    '--version',
  ])
})

test('getDockerStopArgs', () => {
  expect(
    DevContainerCli.getDockerStopArgs({
      containerId: 'abc123',
    }),
  ).toEqual(['stop', 'abc123'])
})

test('getDockerRemoveArgs', () => {
  expect(
    DevContainerCli.getDockerRemoveArgs({
      containerId: 'abc123',
    }),
  ).toEqual(['rm', '-f', 'abc123'])
})

afterEach(() => {
  DevContainerCli.setDockerPath('docker')
})

test('passes the configured Docker path as a separate CLI argument', () => {
  DevContainerCli.setDockerPath('/missing docker')
  expect(
    DevContainerCli.getCliUpArgs({ workspaceFolder: '/workspace' }),
  ).toContain('/missing docker')
  expect(
    DevContainerCli.getCliExecArgs({
      command: 'node',
      workspaceFolder: '/workspace',
    }),
  ).toEqual([
    'exec',
    '--workspace-folder',
    '/workspace',
    '--docker-path',
    '/missing docker',
    'node',
  ])
})

test('missing Docker returns an error result without throwing', async () => {
  DevContainerCli.setDockerPath('/nonexistent-lvce-docker/docker')
  await expect(
    DevContainerCli.dockerStopContainer({ containerId: 'unused' }),
  ).resolves.toMatchObject({ errorCode: 'ENOENT', ok: false })
})

test('cliUp preserves the missing Docker cause, error code, and raw output', async () => {
  const workspaceFolder = await mkdtemp(
    join(tmpdir(), 'devcontainer-cli-error-'),
  )
  const dockerPath = join(workspaceFolder, 'missing', 'docker')
  try {
    await mkdir(join(workspaceFolder, '.devcontainer'))
    await writeFile(
      join(workspaceFolder, '.devcontainer', 'devcontainer.json'),
      JSON.stringify({ image: 'ubuntu' }),
    )
    DevContainerCli.setDockerPath(dockerPath)
    const result = await DevContainerCli.cliUp({ workspaceFolder })
    expect(result).toMatchObject({
      errorCode: 'E_DOCKER_NOT_INSTALLED',
      errorMessage: expect.stringContaining(
        `Container executable ${dockerPath} was not found`,
      ),
      exitCode: 1,
      missingExecutable: dockerPath,
      ok: false,
      stderr: expect.stringContaining('ENOENT'),
      stdout: expect.stringContaining('"outcome":"error"'),
    })
    expect(result).toMatchObject({
      errorMessage: expect.stringContaining(`spawn ${dockerPath} ENOENT`),
    })
  } finally {
    await rm(workspaceFolder, { force: true, recursive: true })
  }
})

test('uses the per-connection CLI without changing the default', () => {
  const options = {
    containerCli: '/tools/podman cli',
    workspaceFolder: '/workspace',
  }
  for (const args of [
    DevContainerCli.getCliReadConfigurationArgs(options),
    DevContainerCli.getCliUpArgs(options),
    DevContainerCli.getCliExecArgs({
      ...options,
      args: ['file with spaces'],
      command: 'cat',
    }),
  ]) {
    expect(args[args.indexOf('--docker-path') + 1]).toBe('/tools/podman cli')
  }
  expect(DevContainerCli.getCliUpArgs({ workspaceFolder: '/other' })).toContain(
    'docker',
  )
})
