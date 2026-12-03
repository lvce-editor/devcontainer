import type { Test } from '@lvce-editor/test-worker'
import { verifyDevContainer } from '../helpers/testDevContainer.ts'

export const name = 'devcontainer.c'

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
      fixture: 'c',
      runtimeArgs: [
        '-c',
        'gcc -Wall -Werror src/main.c -o /tmp/devcontainer-e2e-c && /tmp/devcontainer-e2e-c',
      ],
      runtimeCommand: 'sh',
      runtimeOutput: /^c workspace fixture\s*$/,
    },
  )
}
