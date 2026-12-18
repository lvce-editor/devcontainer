export interface Result {
  errorCode?: string
  errorMessage?: string
  exitCode?: number
  json?: Record<string, unknown>
  ok: boolean
  stderr?: string
  stdout?: string
}
const failure = (errorMessage: string): Result => ({ errorMessage, ok: false })
const encode = (value: string) => btoa(String.fromCodePoint(...new TextEncoder().encode(value)))
const decode = (value: string) => new TextDecoder().decode(Uint8Array.from(atob(value), (char) => char.codePointAt(0)!))

export const defaultBootTimeoutMs = 120_000
const minBootTimeoutMs = 10_000
const maxBootTimeoutMs = 600_000

// Reads the optional `bootTimeoutMs` page parameter. Only a whole number of
// milliseconds inside the supported range is honored; anything else keeps the
// user-facing default.
export const parseBootTimeout = (search: string): number => {
  const value = new URLSearchParams(search).get('bootTimeoutMs')
  if (!value || !/^\d+$/.test(value)) return defaultBootTimeoutMs
  const milliseconds = Number(value)
  return milliseconds >= minBootTimeoutMs && milliseconds <= maxBootTimeoutMs ? milliseconds : defaultBootTimeoutMs
}

export class Runtime {
  private worker?: Worker
  private pending = new Map<number, (result: Result) => void>()
  private ready?: (result: Result) => void
  private timer?: ReturnType<typeof setTimeout>
  private commandTimer?: ReturnType<typeof setTimeout>
  private sequence = 0
  private queue: Promise<unknown> = Promise.resolve()
  private progress: (message: string) => void
  private createWorker: () => Worker
  private lastPhase = 'worker start'
  private lastPhaseAt = performance.now()
  private lastLog = ''
  // Milliseconds allowed for the first boot; the page may raise it for slow CI runners.
  bootTimeoutMs = defaultBootTimeoutMs
  constructor(
    progress: (message: string) => void,
    createWorker = () =>
      new Worker(new URL('runtime-worker.js', import.meta.url), {
        type: 'module',
      }),
  ) {
    this.progress = progress
    this.createWorker = createWorker
  }

  private fail(message: string) {
    this.stop(message)
  }

  private setPhase(phase: string) {
    this.lastPhase = phase
    this.lastPhaseAt = performance.now()
  }

  private describeBootState() {
    const seconds = ((performance.now() - this.lastPhaseAt) / 1000).toFixed(1)
    return `last phase "${this.lastPhase}" (${seconds}s ago), last log "${this.lastLog}"`
  }

  start(): Promise<Result> {
    if (this.worker) return Promise.resolve(failure('The environment is already started'))
    return new Promise((resolve) => {
      this.ready = resolve
      try {
        const worker = this.createWorker()
        this.worker = worker
        this.setPhase('worker created')
        this.timer = setTimeout(() => {
          if (this.worker !== worker) return
          const seconds = Math.round(this.bootTimeoutMs / 1000)
          console.error(`[Linux] boot timed out after ${seconds}s: ${this.describeBootState()}`)
          this.fail(`Linux did not start within ${seconds} seconds (last step: ${this.lastPhase}). Stop and try again.`)
        }, this.bootTimeoutMs)
        worker.onerror = (event) => {
          event.preventDefault()
          console.error('[Linux] worker error', {
            colno: event.colno,
            filename: event.filename,
            lineno: event.lineno,
            message: event.message,
            phase: this.lastPhase,
          })
          if (this.worker !== worker) return
          this.fail('Linux failed to load. Check your connection and try Start again.')
        }
        worker.onmessage = ({ data }) => {
          if (this.worker !== worker) return
          switch (data.type) {
            case 'error': {
              console.error('[Linux]', data.message)
              this.fail('Linux failed to load or stopped unexpectedly. Check your connection and try Start again.')
              break
            }
            case 'log': {
              console.debug('[Linux]', data.message)
              this.lastLog = String(data.message).slice(0, 200)
              break
            }
            case 'ready': {
              clearTimeout(this.timer)
              this.ready?.({
                json: {
                  containerId: 'browser-alpine',
                  remoteUser: 'root',
                  remoteWorkspaceFolder: '/workspace',
                },
                ok: true,
              })
              this.ready = undefined

              break
            }
            case 'result': {
              const finish = this.pending.get(data.id)
              if (!finish) return
              clearTimeout(this.commandTimer)
              try {
                finish({
                  exitCode: data.exitCode,
                  ok: data.exitCode === 0,
                  stderr: decode(data.stderr || ''),
                  stdout: decode(data.stdout || ''),
                })
                this.pending.delete(data.id)
              } catch {
                this.fail('Linux returned an invalid command response. Start again.')
              }

              break
            }
            default:
              if (data.type === 'progress' && data.message) {
                this.setPhase(String(data.message).slice(0, 200))
                this.progress(data.message)
              }
          }
        }
        worker.postMessage({ type: 'boot' })
      } catch (error) {
        this.fail(`Unable to start Linux: ${String(error)}`)
      }
    })
  }

  exec(command: string): Promise<Result> {
    if (new TextEncoder().encode(command).byteLength > 8192)
      return Promise.resolve({
        errorCode: 'DEVCONTAINER_COMMAND_TOO_LONG',
        errorMessage: 'Commands are limited to 8 KiB',
        ok: false,
      })
    const { worker } = this
    const run = async (): Promise<Result> => {
      if (!worker || this.worker !== worker) return failure('The environment was stopped')
      const id = ++this.sequence
      return new Promise((resolve) => {
        this.pending.set(id, resolve)
        this.commandTimer = setTimeout(() => this.fail('Command timed out. Start again to reset Linux.'), 45_000)
        try {
          worker.postMessage({ command: encode(command), id, type: 'exec' })
        } catch {
          this.fail('Unable to send the command. Start again to reset Linux.')
        }
      })
    }
    const previous = this.queue
    const enqueue = async () => {
      await previous
      return run()
    }
    const result = enqueue()
    this.queue = result
    return result
  }

  stop(message = 'The environment was stopped'): Result {
    this.worker?.terminate()
    this.worker = undefined
    clearTimeout(this.timer)
    clearTimeout(this.commandTimer)
    this.ready?.(failure(message))
    this.ready = undefined
    for (const finish of this.pending.values()) finish(failure(message))
    this.pending.clear()
    this.queue = Promise.resolve()
    return { ok: true }
  }
}
