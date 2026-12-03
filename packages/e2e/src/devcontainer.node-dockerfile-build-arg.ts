import type { Test } from '@lvce-editor/test-worker'
import { verifyDevContainer } from '../helpers/testDevContainer.ts'

export const name = 'devcontainer.node-dockerfile-build-arg'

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
      fixture: 'node-dockerfile-build-arg',
      runtimeArgs: ['src/main.mjs'],
      runtimeCommand: 'node',
      runtimeOutput: /^node-dockerfile-build-arg workspace fixture\s*$/,
    },
  )
}
