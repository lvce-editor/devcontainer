import type { Test } from '@lvce-editor/test-worker'
import { verifyReopen } from '../helpers/testReopen.ts'

export const name = 'devcontainer.start'

export const test: Test = async ({
  Command,
  Devcontainer,
  Editor,
  expect,
  Explorer,
  FileSystem,
  Locator,
  Main,
  QuickPick,
  Settings,
}) => {
  await verifyReopen(
    {
      Command,
      Devcontainer,
      Editor,
      expect,
      Explorer,
      FileSystem,
      Locator,
      Main,
      QuickPick,
      Settings,
    },
    undefined,
    'Dev Containers: Start Current Workspace',
  )
}
