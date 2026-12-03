import type { Test } from '@lvce-editor/test-worker'
import { verifyDevContainer } from '../helpers/testDevContainer.ts'

export const name = 'devcontainer.dockerfile'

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
      fixture: 'dockerfile',
      runtimeArgs: ['/etc/devcontainer-e2e-build'],
      runtimeCommand: 'cat',
      runtimeOutput: /^built from the fixture Dockerfile\s*$/,
    },
  )
}
