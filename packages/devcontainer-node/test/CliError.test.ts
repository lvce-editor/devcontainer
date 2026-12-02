import { expect, test } from '@jest/globals'
import * as CliError from '../src/parts/CliError/CliError.ts'

test('extracts a missing custom executable from the real CLI output format', () => {
  const stdout = JSON.stringify({
    description: 'An error occurred setting up the container.',
    message: 'spawn /missing docker ENOENT',
    outcome: 'error',
  })
  expect(
    CliError.getCliError(stdout, 'log and stack trace', '/missing docker'),
  ).toEqual({
    errorCode: 'ENOENT',
    errorMessage:
      'Container executable /missing docker was not found. Install it or check devcontainer.containerCli.\nAn error occurred setting up the container.\nspawn /missing docker ENOENT',
    missingExecutable: '/missing docker',
  })
})

test('prefers structured errors over progress logs and preserves their code', () => {
  const stdout =
    'Starting container\n' +
    JSON.stringify({
      code: 'EACCES',
      description: 'Cannot connect to Docker.',
      message: 'Permission denied',
      outcome: 'error',
    })
  expect(CliError.getCliError(stdout, 'progress log', 'docker')).toEqual({
    errorCode: 'EACCES',
    errorMessage: 'Cannot connect to Docker.\nPermission denied',
  })
})

test('accepts a structured error on stderr and avoids duplicate messages', () => {
  const stderr = JSON.stringify({
    description: 'Build failed',
    errorCode: 'BUILD_FAILED',
    message: 'Build failed',
    outcome: 'error',
  })
  expect(CliError.getCliError('', stderr, 'docker')).toEqual({
    errorCode: 'BUILD_FAILED',
    errorMessage: 'Build failed',
  })
})

test.each([
  ['{invalid json', 'Build failed', 'Build failed'],
  ['Command failed', '', 'Command failed'],
  ['', '', ''],
  [
    '{"outcome":"error","message":42,"description":null}',
    'Build failed',
    'Build failed',
  ],
  ['', '\u{001B}[31mPermission denied\u{001B}[0m', 'Permission denied'],
])('falls back to text output (%s, %s)', (stdout, stderr, errorMessage) => {
  expect(CliError.getCliError(stdout, stderr, 'docker')).toEqual({
    errorCode: 'DEVCONTAINER_CLI_ERROR',
    errorMessage,
  })
})

test.each([
  '[2026-12-02T18:08:17.800Z] failed to connect to the docker API at unix:///var/run/docker.sock; check if the path is correct and if the daemon is running: dial unix /var/run/docker.sock: connect: no such file or directory',
  'Cannot connect to the Docker daemon at unix:///var/run/docker.sock. Is the docker daemon running?',
  'error during connect: Get "http://%2F%2F.%2Fpipe%2FdockerDesktopLinuxEngine/_ping": open //./pipe/dockerDesktopLinuxEngine: The system cannot find the file specified.',
])('diagnoses an unavailable Docker daemon from its log (%s)', (stderr) => {
  const stdout = JSON.stringify({
    message: 'Command failed: docker ps -q -a',
    outcome: 'error',
  })
  expect(CliError.getCliError(stdout, stderr, 'docker')).toEqual({
    errorCode: 'E_DOCKER_DAEMON_NOT_RUNNING',
    errorMessage: 'Command failed: docker ps -q -a',
  })
})

test.each([
  [
    'docker',
    'failed to connect to the docker API; check if the daemon is running: connect: permission denied',
  ],
  ['podman', 'Cannot connect to the Docker daemon'],
  ['docker', 'Command failed: docker ps -q -a'],
])(
  'preserves the fallback for other failures (%s, %s)',
  (executable, stderr) => {
    expect(CliError.getCliError('', stderr, executable)).toEqual({
      errorCode: 'DEVCONTAINER_CLI_ERROR',
      errorMessage: stderr,
    })
  },
)

test('does not diagnose missing Docker for a missing container file', () => {
  const stdout = JSON.stringify({
    message: 'ENOENT: no such file or directory, open /workspace/Dockerfile',
    outcome: 'error',
  })
  expect(CliError.getCliError(stdout, '', 'docker')).toEqual({
    errorCode: 'DEVCONTAINER_CLI_ERROR',
    errorMessage:
      'ENOENT: no such file or directory, open /workspace/Dockerfile',
  })
})

test('keeps the end of long fallback logs for the dialog', () => {
  const stderr = 'progress\n'.repeat(1000) + 'Build failed'
  const result = CliError.getCliError('', stderr, 'docker')
  expect(result.errorMessage).toHaveLength(2000)
  expect(result.errorMessage.endsWith('Build failed')).toBe(true)
})

test('explains an empty CLI result with the command and runtime guidance', () => {
  expect(
    CliError.getCliJsonError(
      'DevContainerNode.cliUp',
      'Expected devcontainer cli output to contain a json result',
      0,
      '',
      '',
    ),
  ).toEqual({
    errorCode: 'DEVCONTAINER_JSON_PARSE_ERROR',
    errorMessage:
      'DevContainerNode.cliUp exited with code 0 without a usable JSON result (Expected devcontainer cli output to contain a json result).\nThe CLI returned no output. Check that the configured container runtime is installed and running, then try again.',
  })
})

test('includes bounded CLI diagnostics for malformed output', () => {
  const result = CliError.getCliJsonError(
    'DevContainerNode.cliUp',
    'Failed to parse devcontainer cli json result',
    0,
    'starting container\n{invalid json',
    'permission denied',
  )
  expect(result).toEqual({
    errorCode: 'DEVCONTAINER_JSON_PARSE_ERROR',
    errorMessage: expect.stringContaining(
      'DevContainerNode.cliUp exited with code 0 without a usable JSON result',
    ),
  })
  expect(result.errorMessage).toContain('Standard error:\npermission denied')
  expect(result.errorMessage).toContain(
    'Standard output:\nstarting container\n{invalid json',
  )
})
