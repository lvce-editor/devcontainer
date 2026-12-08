export interface DevContainerError {
  errorCode?: string
  errorMessage?: string
  missingExecutable?: string
}

// Put the summary on its own line, followed by one line per detail. Docker
// joins several diagnostics with "; ", so those become separate lines too.
const formatMessage = (message: string): string => {
  const [summary, ...details] = message
    .replace(/^(?:Error:\s*)+/, '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  if (details.length === 0) {
    return summary || ''
  }
  const detailLines = details.flatMap((line) => line.split(/(?<=;)\s+/))
  return [summary, '', ...detailLines].join('\n')
}

export const getErrorDialog = (error: DevContainerError) => {
  if (error.missingExecutable) {
    const executableName = error.missingExecutable
      .split(/[\\/]/)
      .at(-1)
      ?.toLowerCase()
    if (executableName !== 'docker' && executableName !== 'docker.exe') {
      return {
        errorCode: error.errorCode || 'ENOENT',
        message: `The configured executable "${error.missingExecutable}" could not be found. Check devcontainer.containerCli, then run Reopen in Container again.`,
        title: 'Error: Container executable not found',
        type: 'error',
      }
    }
    return {
      actionCommand: 'devcontainer.installDocker',
      actionLabel: 'Install Docker',
      errorCode: error.errorCode || 'ENOENT',
      message:
        'Dev Containers needs Docker to start this workspace. Install Docker or check its configured path. Then run Reopen in Container again.\n\nInstall Docker opens a terminal on the container host. Linux uses rootless Docker; macOS and Windows use Docker Desktop.',
      title: 'Error: Docker executable not found',
      type: 'error',
    }
  }
  const message =
    formatMessage(error.errorMessage || '') ||
    'Could not open the workspace in a container.'
  return {
    errorCode: error.errorCode,
    message,
    title: 'Error: Could not open devcontainer',
    type: 'error',
  }
}
