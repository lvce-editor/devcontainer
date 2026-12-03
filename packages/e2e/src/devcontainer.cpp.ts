import type { Test } from '@lvce-editor/test-worker'
import { verifyDevContainer } from '../helpers/testDevContainer.ts'

export const name = 'devcontainer.cpp'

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
      fixture: 'cpp',
      runtimeArgs: [
        '-c',
        'g++ -Wall -Werror src/main.cpp -o /tmp/devcontainer-e2e-cpp && /tmp/devcontainer-e2e-cpp',
      ],
      runtimeCommand: 'sh',
      runtimeOutput: /^cpp workspace fixture\s*$/,
    },
  )
}
