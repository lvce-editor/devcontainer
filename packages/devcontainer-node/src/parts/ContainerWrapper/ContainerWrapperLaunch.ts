/**
The environment variable with the path of Apple's `container` CLI that the
wrapper runs. Without it, the wrapper looks up `container` on the `PATH` or
in `/usr/local/bin`.
*/
export const containerPathEnvironmentVariable =
  'LVCE_CONTAINER_WRAPPER_CONTAINER_PATH'
