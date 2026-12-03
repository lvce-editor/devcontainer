import type { Test } from '@lvce-editor/test-worker'
import { verifyDevContainer } from '../helpers/testDevContainer.ts'

export const name = 'devcontainer.podman-dockerfile'

export const test: Test = async ({
  Command,
  Devcontainer,
  Editor,
  expect,
  Explorer,
  FileSystem,
  Locator,
  Settings,
}) => {
  await verifyDevContainer(
    {
      Command,
      Devcontainer,
      Editor,
      expect,
      Explorer,
      FileSystem,
      Locator,
      Settings,
    },
    {
      containerCli: 'podman',
      fixture: 'dockerfile',
      runtimeArgs: ['/etc/os-release'],
      runtimeCommand: 'cat',
      runtimeOutput: /VERSION_ID="24.04"/,
    },
  )
}
