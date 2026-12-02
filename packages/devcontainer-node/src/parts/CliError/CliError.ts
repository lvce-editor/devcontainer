import { stripVTControlCharacters } from 'node:util'
import * as CliJson from '../CliJson/CliJson.ts'

const getString = (value: unknown, key: string): string => {
  if (!value || typeof value !== 'object') {
    return ''
  }
  const property = (value as Record<string, unknown>)[key]
  return typeof property === 'string' ? property.trim() : ''
}

const getOutputDetails = (stdout: string, stderr: string): string => {
  const cleanStdout = stripVTControlCharacters(stdout).trim()
  const cleanStderr = stripVTControlCharacters(stderr).trim()
  return [
    cleanStderr ? `Standard error:\n${cleanStderr}` : '',
    cleanStdout ? `Standard output:\n${cleanStdout}` : '',
  ]
    .filter(Boolean)
    .join('\n')
    .slice(-2000)
}

const parseError = (output: string) => {
  try {
    const { json } = CliJson.parseFinalJson(output)
    if (getString(json, 'outcome') !== 'error') {
      return undefined
    }
    const message = getString(json, 'message')
    const description = getString(json, 'description')
    return {
      errorCode: getString(json, 'errorCode') || getString(json, 'code'),
      errorMessage: [...new Set([description, message].filter(Boolean))].join(
        '\n',
      ),
    }
  } catch {
    return undefined
  }
}

const dockerDaemonErrors = [
  /cannot connect to the docker daemon/i,
  /failed to connect to the docker api[^\r\n]*daemon is running/i,
  /error during connect:[^\r\n]*(?:dockerDesktopLinuxEngine|docker_engine)[^\r\n]*the system cannot find the file specified/i,
]

const isDockerDaemonDiagnostic = (line: string): boolean => {
  return (
    dockerDaemonErrors.some((pattern) => pattern.test(line)) &&
    !/permission denied|access is denied/i.test(line)
  )
}

export const getCliError = (
  stdout: string,
  stderr: string,
  dockerPath: string,
) => {
  const cleanStdout = stripVTControlCharacters(stdout).trim()
  const cleanStderr = stripVTControlCharacters(stderr).trim()
  const parsed = parseError(cleanStdout) || parseError(cleanStderr)
  const detail = parsed?.errorMessage || cleanStderr || cleanStdout
  const isDocker = /(?:^|[\\/])docker(?:\.exe)?$/i.test(dockerPath)
  const missingExecutable = detail.split('\n').some((line) => {
    return (
      line === `spawn ${dockerPath} ENOENT` ||
      line === `Error: spawn ${dockerPath} ENOENT`
    )
  })
  if (missingExecutable) {
    return {
      errorCode: isDocker
        ? 'E_DOCKER_NOT_INSTALLED'
        : parsed?.errorCode || 'ENOENT',
      errorMessage: `Container executable ${dockerPath} was not found. Install it or check devcontainer.containerCli.\n${detail}`,
      missingExecutable: dockerPath,
    }
  }

  // The final JSON can contain only "Command failed" while Docker's
  // connectivity diagnostic is in the preceding log.
  const daemonUnavailable =
    isDocker &&
    [detail, cleanStderr, cleanStdout].some((output) =>
      output.split('\n').some(isDockerDaemonDiagnostic),
    )
  return {
    errorCode:
      parsed?.errorCode ||
      (daemonUnavailable
        ? 'E_DOCKER_DAEMON_NOT_RUNNING'
        : 'DEVCONTAINER_CLI_ERROR'),
    errorMessage: detail.slice(-2000),
  }
}

export const getCliJsonError = (
  commandName: string,
  parseError: string,
  exitCode: number | null,
  stdout: string,
  stderr: string,
) => {
  const outputDetails = getOutputDetails(stdout, stderr)
  const status =
    exitCode === null
      ? 'was terminated before it completed'
      : `exited with code ${exitCode}`
  const cause = outputDetails
    ? `The CLI output did not contain a usable JSON result.\n${outputDetails}`
    : 'The CLI returned no output. Check that the configured container runtime is installed and running, then try again.'
  return {
    errorCode: 'DEVCONTAINER_JSON_PARSE_ERROR',
    errorMessage: [
      `${commandName} ${status} without a usable JSON result (${parseError}).`,
      cause,
    ].join('\n'),
  }
}
