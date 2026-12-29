import { expect, test } from '@jest/globals'
import * as CliError from '../src/parts/CliError/CliError.ts'
import * as StartupError from '../src/parts/StartupError/StartupError.ts'

const startupError = (dockerPath: string, stdout: string, stderr: string) => {
  const { errorCode, errorMessage, ...details } = CliError.getCliError(stdout, stderr, dockerPath)
  return StartupError.getStartupError({ ...details, errorCode, errorMessage, stderr, stdout })
}

test('a missing Docker executable keeps the raw spawn cause for the configured path', () => {
  const stderr = 'Error: spawn /custom/bin/docker ENOENT\n    at ChildProcess._handle.onexit'
  const result = startupError('/custom/bin/docker', '', stderr)
  expect(result).toMatchObject({
    errorCode: StartupError.NOT_INSTALLED,
    missingExecutable: '/custom/bin/docker',
    stderr,
  })
  expect(result.errorMessage).toContain('Container executable /custom/bin/docker was not found. Install it or check devcontainer.containerCli.')
})

test('a spawn error for a different executable is not reported as a missing Docker install', () => {
  const stderr = 'Error: spawn /other/docker ENOENT'
  const result = startupError('/custom/bin/docker', '', stderr)
  expect(result).toMatchObject({ errorCode: StartupError.UNKNOWN_ERROR, stderr })
  expect(result.errorMessage).toBe(stderr)
})

test('an unreachable Docker daemon gets its own code and keeps the daemon diagnostic', () => {
  const stderr = 'failed to connect to the docker API at unix:///var/run/docker.sock; check if the path is correct and if the daemon is running'
  const result = startupError('docker', '', stderr)
  expect(result).toMatchObject({ errorCode: StartupError.DOCKER_NOT_RUNNING, stderr })
  expect(result.errorCode).not.toBe(StartupError.NOT_INSTALLED)
})

test('a Docker permission error on the socket is not reported as not running', () => {
  const stderr = 'failed to connect to the docker API: permission denied while trying to connect to the Docker daemon socket'
  const result = startupError('docker', '', stderr)
  expect(result.errorCode).toBe(StartupError.UNKNOWN_ERROR)
  expect(result.errorMessage).toBe(stderr)
})

test('an old Docker client reports the detected and minimum API versions and keeps the raw message', () => {
  const stderr = [
    'Starting container',
    'Error response from daemon: client version 1.24 is too old. Minimum supported API version is 1.44, please upgrade your client to a newer version',
  ].join('\n')
  const result = startupError('docker', '', stderr)
  expect(result.errorCode).toBe(StartupError.DOCKER_OLD)
  expect(result.errorMessage).toContain('client API version 1.24, minimum supported API version 1.44')
  expect(result.errorMessage).toContain('Upgrade Docker')
  expect(result.errorMessage).toContain(stderr.split('\n', 2)[1])
  expect(result.stderr).toBe(stderr)
})

test('a version message in the final JSON result is recognized after CLI log lines', () => {
  const stdout = [
    'Building the devcontainer',
    JSON.stringify({
      description: 'An error occurred setting up the container.',
      message: 'client version 1.41 is too old. Minimum supported API version is 1.44',
      outcome: 'error',
    }),
  ].join('\n')
  const result = startupError('docker', stdout, '')
  expect(result).toMatchObject({ errorCode: StartupError.DOCKER_OLD, stdout })
  expect(result.errorMessage).toContain('client API version 1.41, minimum supported API version 1.44')
})

test.each([
  ['the client is too new', 'client version 1.52 is too new. Minimum supported API version is 1.44'],
  ['the minimum version is missing', 'client version 1.24 is too old'],
  ['only the daemon is mentioned', 'daemon version 20.10.0 is too old'],
])('near miss falls through to the unknown error when %s', (_description, stderr) => {
  const result = startupError('docker', '', stderr)
  expect(result).toMatchObject({ errorCode: StartupError.UNKNOWN_ERROR, stderr })
})

test('an unrecognized CLI failure keeps its structured message', () => {
  const stdout = JSON.stringify({
    description: 'Image pull failed',
    message: 'pull access denied for example/image',
    outcome: 'error',
  })
  const result = startupError('docker', stdout, '')
  expect(result.errorCode).toBe(StartupError.UNKNOWN_ERROR)
  expect(result.errorMessage).toBe('Image pull failed\npull access denied for example/image')
})

test('an unknown failure without a message uses the available output', () => {
  const result = StartupError.getStartupError({ errorCode: 'DEVCONTAINER_CLI_ERROR', errorMessage: '', stderr: 'raw stderr text\n', stdout: '' })
  expect(result).toMatchObject({ errorCode: StartupError.UNKNOWN_ERROR, errorMessage: 'raw stderr text' })
})

test('an unknown failure with no output keeps an empty message', () => {
  const result = StartupError.getStartupError({ errorCode: 'DEVCONTAINER_CLI_ERROR', errorMessage: '' })
  expect(result).toStrictEqual({ errorCode: StartupError.UNKNOWN_ERROR, errorMessage: '' })
})
