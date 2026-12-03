import type { Test } from '@lvce-editor/test-worker'
import { verifyDevContainer } from '../helpers/testDevContainer.ts'

export const name = 'devcontainer.podman'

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
      fixture: 'ubuntu-24.04',
      runtimeArgs: ['/etc/os-release'],
      runtimeCommand: 'cat',
      runtimeOutput: /VERSION_ID="24.04"/,
    },
  )
}
