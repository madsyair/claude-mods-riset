export type PenjagaTokenUnlocked = boolean

declare module 'claude-code' {
  interface PluginState {
    'penjaga-token': { isUnlocked: Shaped<PenjagaTokenUnlocked> }
  }
}
