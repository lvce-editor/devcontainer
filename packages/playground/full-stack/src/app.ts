import configuration from '../workspace/.devcontainer/devcontainer.json' with { type: 'json' }

const start = document.querySelector<HTMLButtonElement>('#start')!
const stop = document.querySelector<HTMLButtonElement>('#stop')!
const status = document.querySelector<HTMLParagraphElement>('#status')!
const output = document.querySelector<HTMLPreElement>('#output')!
document.querySelector('#config')!.textContent = JSON.stringify(configuration, null, 2)
// One automatic retry is allowed when the emulator Worker itself crashes.
const maxBootAttempts = 2
let worker: Worker | undefined
let timer: ReturnType<typeof setTimeout> | undefined
let elapsedTimer: ReturnType<typeof setInterval> | undefined
let began = 0
let attempt = 0
let lastPhase = 'worker start'
let phaseStarted = 0
const finish = (message: string) => {
  worker?.terminate()
  worker = undefined
  clearTimeout(timer)
  clearInterval(elapsedTimer)
  status.textContent = message
  start.disabled = false
  stop.disabled = true
}
const elapsedSeconds = () => ((performance.now() - began) / 1000).toFixed(1)
const logLine = (message: string) => {
  output.textContent = (output.textContent + message + '\n').slice(-100_000)
  output.scrollTop = output.scrollHeight
}
const recordPhase = (phase: string) => {
  const now = performance.now()
  const took = ((now - phaseStarted) / 1000).toFixed(1)
  // Chromium exposes JS heap usage; other engines do not, so it is optional.
  const memoryInfo = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
  const heap = memoryInfo?.usedJSHeapSize
  const memory = heap === undefined ? '' : `, JS heap ${(heap / 1024 / 1024).toFixed(0)} MiB`
  logLine(`[${elapsedSeconds()}s] attempt ${attempt} phase "${phase}" started after ${took}s${memory}`)
  phaseStarted = now
  lastPhase = phase
}
const showProgress = (message: string) => {
  status.textContent = message === 'Running...' ? 'Booting Linux…' : message
}
const describeWorkerError = (event: ErrorEvent) => {
  const location = event.filename ? `${event.filename}:${event.lineno}:${event.colno}` : 'unknown location'
  return `${event.message || 'uncaught error without a message'} at ${location}`
}
const launch = () => {
  let current: Worker
  try {
    current = new Worker(new URL('runtime-worker.js', import.meta.url), {
      type: 'module',
    })
  } catch {
    finish('Linux could not start. Use a modern desktop browser and try again.')
    return
  }
  worker = current
  current.onmessage = ({ data }) => {
    if (worker !== current) return
    if (data.type === 'progress' && data.message) showProgress(data.message)
    if (data.type === 'log') {
      logLine(data.message)
      if (data.message.startsWith('FULL_STACK_PHASE ')) {
        const phase = data.message.slice(17)
        status.textContent = phase
        recordPhase(phase)
      }
      if (data.message === 'FULL_STACK_PASS') finish(`Passed: real up → exec → remove (${elapsedSeconds()}s)`)
      else if (data.message.startsWith('FULL_STACK_FAIL ')) finish(`Test failed: ${data.message.slice(16)}. Run again to retry.`)
    } else if (data.type === 'error') finish(`Linux failed: ${data.message}. Try again.`)
  }
  current.onerror = (event) => {
    event.preventDefault()
    // Events from a stopped or replaced worker must not change the session.
    if (worker !== current) return
    const detail = describeWorkerError(event)
    console.error(`[full stack] worker crashed in phase "${lastPhase}": ${detail}`)
    logLine(`[${elapsedSeconds()}s] worker crashed in phase "${lastPhase}": ${detail}`)
    if (attempt < maxBootAttempts) {
      attempt++
      current.terminate()
      worker = undefined
      status.textContent = `Linux crashed during "${lastPhase}". Retrying once…`
      logLine(`[${elapsedSeconds()}s] retrying boot after worker crash (attempt ${attempt} of ${maxBootAttempts})`)
      phaseStarted = performance.now()
      lastPhase = 'retry worker start'
      launch()
      return
    }
    finish(`Linux failed to load: ${detail} (last phase: ${lastPhase}). Check your connection and try again.`)
  }
  try {
    current.postMessage({ type: 'boot' })
  } catch {
    finish('Linux could not start. Reload the page and try again.')
  }
}
start.onclick = () => {
  if (worker) return
  output.textContent = ''
  start.disabled = true
  stop.disabled = false
  began = performance.now()
  phaseStarted = began
  attempt = 1
  lastPhase = 'worker start'
  status.textContent = 'Downloading the environment and booting Linux…'
  document.querySelector('#elapsed')!.textContent = 'Elapsed 0:00'
  elapsedTimer = setInterval(() => {
    if (!worker) return
    const seconds = Math.floor((performance.now() - began) / 1000)
    document.querySelector('#elapsed')!.textContent = `Elapsed ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
  }, 1000)
  // The overall budget spans the automatic retry as well.
  timer = setTimeout(() => {
    if (!worker) return
    logLine(`[${elapsedSeconds()}s] timed out in phase "${lastPhase}"`)
    finish(`Startup test timed out after 45 minutes (last phase: ${lastPhase}). Try again in a desktop browser.`)
  }, 2_700_000)
  launch()
}
stop.onclick = () => finish('Stopped. Run again to start a fresh environment.')
if (typeof WebAssembly !== 'object' || !globalThis.isSecureContext || !('serviceWorker' in navigator)) {
  status.textContent = 'Use a modern desktop browser over HTTPS to run this test.'
} else if (typeof SharedArrayBuffer === 'undefined' || !globalThis.crossOriginIsolated) {
  status.textContent = 'Preparing browser isolation. If this message remains, allow service workers and reload in a modern desktop browser.'
} else {
  start.disabled = false
  status.textContent = 'Ready. The environment downloads only when you run the test.'
}
try {
  const response = await fetch('./assets.json')
  if (!response.ok) throw new Error('Asset manifest unavailable')
  const assets = await response.json()
  document.querySelector('#size')!.textContent =
    `${(assets.reduce((bytes: number, asset: { bytes: number }) => bytes + asset.bytes, 0) / 1024 / 1024).toFixed(1)} MiB of runtime assets`
} catch {
  document.querySelector('#size')!.textContent = 'Asset information unavailable. Reload to retry.'
}
