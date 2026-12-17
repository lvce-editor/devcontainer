import {
  accessSync,
  constants,
  existsSync,
  mkdtempSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, posix } from 'node:path'
import { fileURLToPath } from 'node:url'
import { containerPathEnvironmentVariable } from '../ContainerWrapper/ContainerWrapperLaunch.ts'

/**
Whether a devcontainer.containerCli value names Apple's `container` CLI,
e.g. `container` or `/usr/local/bin/container`. Apple container runs only
on macOS, so the value keeps its plain meaning elsewhere.
*/
export const isAppleContainerCli = (
  containerCli: string,
  platform: NodeJS.Platform = process.platform,
): boolean => {
  return platform === 'darwin' && posix.basename(containerCli) === 'container'
}

/**
Why Apple container cannot start a configuration, if it cannot: it has no
Docker Compose. Without this check, the Dev Containers CLI could fall back to
a `docker-compose` on the host that uses another engine.
*/
export const getUnsupportedConfigurationError = (
  containerCli: string,
  configuration: unknown,
  platform: NodeJS.Platform = process.platform,
): string | undefined => {
  if (
    !configuration ||
    typeof configuration !== 'object' ||
    !Object.hasOwn(configuration, 'dockerComposeFile') ||
    !isAppleContainerCli(containerCli, platform)
  ) {
    return undefined
  }
  return 'Apple container does not support Docker Compose devcontainer configurations (dockerComposeFile). Set devcontainer.containerCli to docker or podman to open this workspace.'
}

/**
The wrapper's entry: the TypeScript source when this module runs from
source, or the bundle next to this module's bundle in the release build.
*/
export const getWrapperMainPath = (moduleUrl = import.meta.url): string => {
  const relativePath = moduleUrl.endsWith('.ts')
    ? '../../containerWrapperMain.ts'
    : 'containerWrapperMain.js'
  return fileURLToPath(new URL(relativePath, moduleUrl))
}

const isExecutable = (path: string): boolean => {
  try {
    accessSync(path, constants.X_OK)
    return true
  } catch {
    return false
  }
}

/**
Finds Apple's CLI like the wrapper does: a configured path as is, or else
`container` on the `PATH` or in `/usr/local/bin`, where Apple's installer
puts it and which the `PATH` of macOS apps often lacks.
*/
export const findContainerExecutable = (
  containerCli: string,
  env: Readonly<Record<string, string | undefined>> = process.env,
  canExecute: (path: string) => boolean = isExecutable,
): string | undefined => {
  if (containerCli.includes('/')) {
    return containerCli
  }
  const candidates = [
    ...(env.PATH ?? '')
      .split(':')
      .filter(Boolean)
      .map((directory) => posix.join(directory, containerCli)),
    posix.join('/usr/local/bin', containerCli),
  ]
  return candidates.find(canExecute)
}

const quote = (value: string): string => {
  const escaped = value.replaceAll("'", String.raw`'\''`)
  return `'${escaped}'`
}

/**
The executable that the Dev Containers CLI and this extension run as their
Docker CLI: it runs the wrapper with this process's runtime.
*/
export const getWrapperScript = (
  nodePath: string,
  mainPath: string,
  containerExecutable: string | undefined,
): string => {
  return [
    '#!/bin/sh',
    "# Lvce Editor container wrapper: a Docker CLI that runs Apple's container CLI.",
    'export ELECTRON_RUN_AS_NODE=1',
    ...(containerExecutable
      ? [
          `export ${containerPathEnvironmentVariable}=${quote(containerExecutable)}`,
        ]
      : []),
    `exec ${quote(nodePath)} ${quote(mainPath)} "$@"`,
    '',
  ].join('\n')
}

let directory: string | undefined
const scripts = new Map<string, string>()

/**
The command to run for a devcontainer.containerCli value. Apple's
`container` CLI is not compatible with Docker's, so it runs through a
wrapper script that this process writes once. Other values are returned
unchanged.
*/
export const resolveContainerCli = (
  containerCli: string,
  platform: NodeJS.Platform = process.platform,
): string => {
  if (!isAppleContainerCli(containerCli, platform)) {
    return containerCli
  }
  const existing = scripts.get(containerCli)
  if (existing && existsSync(existing)) {
    return existing
  }
  if (!directory || !existsSync(directory)) {
    directory = mkdtempSync(join(tmpdir(), 'lvce-devcontainer-'))
  }
  const path = join(directory, `container-wrapper-${scripts.size}.sh`)
  writeFileSync(
    path,
    getWrapperScript(
      process.execPath,
      getWrapperMainPath(),
      findContainerExecutable(containerCli),
    ),
    { mode: 0o755 },
  )
  scripts.set(containerCli, path)
  return path
}
