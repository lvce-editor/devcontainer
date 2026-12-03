import type { Test } from '@lvce-editor/test-worker'
import { verifyContainerTerminal } from '../helpers/testContainerTerminal.ts'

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
    'Dev Containers: Reopen in Container',
    true,
  )
}
