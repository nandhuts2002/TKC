export function useApi() {
  const config = useRuntimeConfig()
  return {
    base: String(config.public.apiBase),
    uploadBase: String(config.public.uploadBase)
  }
}
