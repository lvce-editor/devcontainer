import { afterAll, beforeAll, describe, expect, test } from '@jest/globals'
import { execFile } from 'node:child_process'
import { statSync } from 'node:fs'
import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import * as AppleContainer from '../src/parts/AppleContainer/AppleContainer.ts'

const execFileAsync = promisify(execFile)

// Apple container runs on macOS: these tests use POSIX paths and shell scripts.
const describePosix = process.platform === 'win32' ? describe.skip : describe

let directory = ''
let fakeContainer = ''

// Answers the commands of Apple's `container` CLI that the tests run.
const fakeContainerScript = `#!/bin/sh
case "$1" in
  --version) echo "container CLI version 1.7.1 (build: release, commit: a15b460)" ;;
  list) echo '[{"id":"project","configuration":{"labels":{"devcontainer.local_folder":"/Users/me/project"}},"status":"running","startedDate":"2026-11-30T09:30:02Z"}]' ;;
  stop) echo "$3" ;;
  exec) shift; echo "exec $*" ;;
  *) echo "unexpected $*" >&2; exit 1 ;;
esac
`

beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), 'apple-container-test-'))
  fakeContainer = join(directory, 'container')
  await writeFile(fakeContainer, fakeContainerScript)
  await chmod(fakeContainer, 0o755)
})

afterAll(async () => {
  await rm(directory, { force: true, recursive: true })
})

test('isAppleContainerCli detects Apple container on macOS only', () => {
  expect(AppleContainer.isAppleContainerCli('container', 'darwin')).toBe(true)
  expect(
    AppleContainer.isAppleContainerCli('/usr/local/bin/container', 'darwin'),
  ).toBe(true)
  expect(AppleContainer.isAppleContainerCli('docker', 'darwin')).toBe(false)
  expect(AppleContainer.isAppleContainerCli('podman', 'darwin')).toBe(false)
  expect(AppleContainer.isAppleContainerCli('container', 'linux')).toBe(false)
})

test('resolveContainerCli keeps other container CLIs unchanged', () => {
  expect(AppleContainer.resolveContainerCli('docker', 'darwin')).toBe('docker')
  expect(AppleContainer.resolveContainerCli('/usr/bin/podman', 'darwin')).toBe(
    '/usr/bin/podman',
  )
  expect(AppleContainer.resolveContainerCli('container', 'linux')).toBe(
    'container',
  )
})

test('findContainerExecutable searches the PATH, then /usr/local/bin', () => {
  const executables = new Set([
    '/opt/bin/container',
    '/usr/local/bin/container',
  ])
  const canExecute = (path: string) => executables.has(path)
  expect(
    AppleContainer.findContainerExecutable(
      'container',
      { PATH: '/usr/bin:/opt/bin' },
      canExecute,
    ),
  ).toBe('/opt/bin/container')
  expect(
    AppleContainer.findContainerExecutable(
      'container',
      { PATH: '/usr/bin' },
      canExecute,
    ),
  ).toBe('/usr/local/bin/container')
  expect(
    AppleContainer.findContainerExecutable('container', {}, () => false),
  ).toBeUndefined()
  expect(
    AppleContainer.findContainerExecutable(
      '/custom/container',
      {},
      () => false,
    ),
  ).toBe('/custom/container')
})

test('getUnsupportedConfigurationError rejects Docker Compose for Apple container', () => {
  const compose = { dockerComposeFile: 'compose.yml', service: 'app' }
  expect(
    AppleContainer.getUnsupportedConfigurationError(
      'container',
      compose,
      'darwin',
    ),
  ).toContain('Docker Compose')
  expect(
    AppleContainer.getUnsupportedConfigurationError(
      'container',
      { image: 'alpine' },
      'darwin',
    ),
  ).toBeUndefined()
  expect(
    AppleContainer.getUnsupportedConfigurationError(
      'docker',
      compose,
      'darwin',
    ),
  ).toBeUndefined()
  expect(
    AppleContainer.getUnsupportedConfigurationError(
      'container',
      compose,
      'linux',
    ),
  ).toBeUndefined()
})

test('getWrapperScript quotes its paths for the shell', () => {
  expect(
    AppleContainer.getWrapperScript(
      "/Applications/Lvce's Editor/node",
      '/app/containerWrapperMain.js',
      '/usr/local/bin/container',
    ),
  ).toBe(`#!/bin/sh
# Lvce Editor container wrapper: a Docker CLI that runs Apple's container CLI.
export ELECTRON_RUN_AS_NODE=1
export LVCE_CONTAINER_WRAPPER_CONTAINER_PATH='/usr/local/bin/container'
exec '/Applications/Lvce'\\''s Editor/node' '/app/containerWrapperMain.js' "$@"
`)
})

describePosix('on POSIX hosts', () => {
  test('getWrapperMainPath finds the source or the bundled entry', () => {
    expect(
      AppleContainer.getWrapperMainPath(
        'file:///repo/packages/devcontainer-node/src/parts/AppleContainer/AppleContainer.ts',
      ),
    ).toBe('/repo/packages/devcontainer-node/src/containerWrapperMain.ts')
    expect(
      AppleContainer.getWrapperMainPath(
        'file:///extension/dist/devcontainerProcess.js',
      ),
    ).toBe('/extension/dist/containerWrapperMain.js')
  })

  test('resolveContainerCli runs Docker commands with Apple container through the wrapper', async () => {
    const wrapper = AppleContainer.resolveContainerCli(fakeContainer, 'darwin')
    expect(wrapper).not.toBe(fakeContainer)
    expect(AppleContainer.resolveContainerCli(fakeContainer, 'darwin')).toBe(
      wrapper,
    )
    expect(statSync(wrapper).mode & 0o111).not.toBe(0)
    expect(await readFile(wrapper, 'utf8')).toContain(fakeContainer)

    const run = async (...args: string[]) => {
      const { stdout } = await execFileAsync(wrapper, args)
      return stdout
    }
    expect(await run('-v')).toBe(
      'Lvce Editor Container Wrapper version 0.1.0, Apple container version 1.7.1\n',
    )
    expect(
      await run(
        'ps',
        '-q',
        '-a',
        '--filter',
        'label=devcontainer.local_folder=/Users/me/project',
      ),
    ).toBe('project\n')
    expect(
      await run('inspect', '--format', '{{.State.Running}}', 'project'),
    ).toBe('true\n')
    expect(
      await run('exec', '-i', '--user', 'node', 'project', 'sh', '-c', 'true'),
    ).toBe('exec --interactive --user node project sh -c true\n')
    expect(await run('stop', 'project')).toBe('project\n')
  })
})
