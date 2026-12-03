import type { Test } from '@lvce-editor/test-worker'
import { verifyDevContainer } from '../helpers/testDevContainer.ts'

export const name = 'devcontainer.rust'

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
      fixture: 'rust',
      runtimeArgs: [
        '-c',
        'rustc src/main.rs -o /tmp/devcontainer-e2e-rust && /tmp/devcontainer-e2e-rust',
      ],
      runtimeCommand: 'sh',
      runtimeOutput: /^rust workspace fixture\s*$/,
    },
  )
}
