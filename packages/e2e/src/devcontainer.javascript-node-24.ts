import type { Test } from '@lvce-editor/test-worker'
import { verifyDevContainer } from '../helpers/testDevContainer.ts'

export const name = 'devcontainer.javascript-node-24'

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
      fixture: 'javascript-node-24',
      runtimeArgs: ['--version'],
      runtimeCommand: 'node',
      runtimeOutput: /^v24\.\d+\.\d+\s*$/,
    },
  )
}
