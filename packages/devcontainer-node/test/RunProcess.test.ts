import { expect, test } from '@jest/globals'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runProcess } from '../src/parts/RunProcess/RunProcess.ts'

test('streams stdout and stderr before exit and preserves split UTF-8', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'devcontainer-progress-'))
  const release = join(directory, 'release')
  const messages: string[] = []
  const receivedOutput = Promise.withResolvers<void>()
  let finished = false
  const run = async () => {
    const result = await runProcess({
      args: [
        '--input-type=module',
        '-e',
        `
      import { existsSync } from 'node:fs'
      process.stdout.write(Buffer.from([0xe2]))
      setTimeout(() => {
        process.stdout.write(Buffer.from([0x9c, 0x93, 0x0a]))
        process.stderr.write('building layer 1\\n')
      }, 20)
      const timer = setInterval(() => { if (existsSync(process.argv[1])) { clearInterval(timer) } }, 10)
    `,
        release,
      ],
      command: process.execPath,
      onOutput: (text) => {
        messages.push(text)
        const output = messages.join('')
        if (output.includes('building layer 1') && output.includes('✓\n')) {
          receivedOutput.resolve()
        }
      },
    })
    finished = true
    return result
  }
  const pending = run()
  try {
    await Promise.race([
      receivedOutput.promise,
      (async () => {
        await pending
        throw new Error('Child exited before streaming both outputs')
      })(),
    ])
    expect(finished).toBe(false)
    expect(messages.join('')).toContain('✓\n')
    expect(messages.join('')).toContain('building layer 1\n')
  } finally {
    await writeFile(release, '')
    const result = await pending
    await rm(directory, { force: true, recursive: true })
    expect(result).toEqual({
      exitCode: 0,
      stderr: 'building layer 1\n',
      stdout: '✓\n',
    })
  }
})

test('passes the child process environment', async () => {
  const result = await runProcess({
    args: [
      '--input-type=module',
      '-e',
      'console.log(process.env.ELECTRON_RUN_AS_NODE)',
    ],
    command: process.execPath,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
    },
  })
  expect(result).toEqual({
    exitCode: 0,
    stderr: '',
    stdout: '1\n',
  })
})
