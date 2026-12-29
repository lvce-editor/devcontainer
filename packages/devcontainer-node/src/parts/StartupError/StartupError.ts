// Maps a failed "devcontainer up" result to a stable startup error code.
// The raw stdout, stderr and errorMessage are kept unchanged so diagnostics and
// consumers that inspect the CLI output still see the original failure.

export interface StartupFailure {
  errorCode?: string
  errorMessage?: string
  stderr?: string
  stdout?: string
}

export const NOT_INSTALLED = 'E_DEVCONTAINER_START_DOCKER_NOT_INSTALLED'
export const DOCKER_OLD = 'E_DEVCONTAINER_START_DOCKER_OLD'
export const DOCKER_NOT_RUNNING = 'E_DEVCONTAINER_START_DOCKER_NOT_RUNNING'
export const UNKNOWN_ERROR = 'E_DEVCONTAINER_START_UNKNOWN_ERROR'

// Docker's own daemon response when the client API version is older than the
// daemon's minimum, for example:
// "client version 1.24 is too old. Minimum supported API version is 1.44, please upgrade your client to a newer version"
// The bundled @devcontainers/cli does not enforce a Docker version, so this
// response is the observable signal for an unsupported Docker installation.
const dockerTooOld = /client version (\d+(?:\.\d+)*) is too old\. Minimum supported API version is (\d+(?:\.\d+)*)/i

const getDetail = (error: StartupFailure): string => {
  return [error.errorMessage, error.stderr, error.stdout].filter(Boolean).join('\n')
}

export const getStartupError = <T extends StartupFailure>(error: T): T & { errorCode: string } => {
  if (error.errorCode === 'E_DOCKER_NOT_INSTALLED') {
    return { ...error, errorCode: NOT_INSTALLED }
  }
  if (error.errorCode === 'E_DOCKER_DAEMON_NOT_RUNNING') {
    return { ...error, errorCode: DOCKER_NOT_RUNNING }
  }
  const match = dockerTooOld.exec(getDetail(error))
  if (match) {
    const [, clientVersion, minimumApiVersion] = match
    const summary = `Docker is too old for this daemon: client API version ${clientVersion}, minimum supported API version ${minimumApiVersion}. Upgrade Docker, then run Reopen in Container again.`
    return {
      ...error,
      errorCode: DOCKER_OLD,
      errorMessage: [summary, error.errorMessage].filter(Boolean).join('\n'),
    }
  }
  // Keep the most useful underlying text when the classifier has no summary.
  const details = error.errorMessage?.trim() || error.stderr?.trim() || error.stdout?.trim()
  return { ...error, errorCode: UNKNOWN_ERROR, ...(details && { errorMessage: details }) }
}
