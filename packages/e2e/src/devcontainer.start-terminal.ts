import type { Test } from '@lvce-editor/test-worker'
import { verifyContainerTerminal } from '../helpers/testContainerTerminal.ts'

export const name = 'devcontainer.start-terminal'

export const test: Test = async ({
  Command,
  Devcontainer,
  expect,
  FileSystem,
  Locator,
  QuickPick,
}) => {
  await verifyContainerTerminal(
    {
      Command,
      Devcontainer,
      expect,
      FileSystem,
      Locator,
      QuickPick,
    },
    'Dev Containers: Start Current Workspace',
  )
}
