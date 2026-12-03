import type { Test } from '@lvce-editor/test-worker'
import { verifyDevContainer } from '../helpers/testDevContainer.ts'

export const name = 'devcontainer.ruby'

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
      fixture: 'ruby',
      runtimeArgs: ['src/main.rb'],
      runtimeCommand: 'ruby',
      runtimeOutput: /^ruby workspace fixture\s*$/,
    },
  )
}
