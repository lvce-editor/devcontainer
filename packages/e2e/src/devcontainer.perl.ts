import type { Test } from '@lvce-editor/test-worker'
import { verifyDevContainer } from '../helpers/testDevContainer.ts'

export const name = 'devcontainer.perl'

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
      fixture: 'perl',
      runtimeArgs: ['src/main.pl'],
      runtimeCommand: 'perl',
      runtimeOutput: /^perl workspace fixture\s*$/,
    },
  )
}
