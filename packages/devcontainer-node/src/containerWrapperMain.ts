// A Docker CLI that runs its commands with Apple's `container` CLI, for the
// Dev Containers CLI and the container commands of this extension. See
// parts/ContainerWrapper and parts/AppleContainer.
import { cpus, totalmem } from 'node:os'
import { findContainerExecutable, NodeAppleContainerCli } from './parts/ContainerWrapper/AppleContainerCli.ts'
import { containerWrapperName, runContainerWrapper } from './parts/ContainerWrapper/ContainerWrapper.ts'
import { containerPathEnvironmentVariable } from './parts/ContainerWrapper/ContainerWrapperLaunch.ts'

const main = async (): Promise<number> => {
  // Docker's CLI exits when its terminal goes away. Write errors after that
  // are ignored.
  for (const stream of [process.stdout, process.stderr]) {
    stream.on('error', () => {})
  }
  // Without Apple's CLI, running it fails like a missing executable, naming
  // the configured one, and `-v` still reports the wrapper's version.
  const executable = (await findContainerExecutable(process.env)) ?? process.env[containerPathEnvironmentVariable] ?? 'container'
  return runContainerWrapper(process.argv.slice(2), {
    cli: new NodeAppleContainerCli(executable),
    delay: (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
    now: () => Date.now(),
    resources: {
      architecture: process.arch === 'x64' ? 'amd64' : process.arch,
      cpus: cpus().length,
      memoryBytes: totalmem(),
    },
    writeStderr: (text) => process.stderr.write(text),
    writeStdout: (text) => process.stdout.write(text),
  })
}

const start = async (): Promise<void> => {
  try {
    process.exitCode = await main()
  } catch (error) {
    process.stderr.write(`${containerWrapperName}: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`)
    process.exitCode = 1
  }
}

start()
