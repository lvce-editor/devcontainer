import type { Test } from '@lvce-editor/test-worker'
import { verifyDevContainer } from '../helpers/testDevContainer.ts'

export const name = 'devcontainer.node-custom-workspace'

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
      fixture: 'node-custom-workspace',
      runtimeArgs: ['src/main.mjs'],
      runtimeCommand: 'node',
      runtimeOutput: /^node-custom-workspace workspace fixture\s*$/,
    },
  )
}
