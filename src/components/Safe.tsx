import { Component, type ReactNode } from 'react'

/** 中の部品が壊れても、ほかの部分を残す */
export class Safe extends Component<{ children: ReactNode; fallback: ReactNode }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError() { return { broken: true } }
  render() { return this.state.broken ? this.props.fallback : this.props.children }
}
export const Broken = () => <main className="broken" role="alert"><h2>この画面を表示できませんでした</h2><p>上の見出しから別の画面へ移るか、読み直してください。</p><button className="primary" onClick={() => location.reload()}>読み直す</button></main>

let webgl: boolean | null = null
/** 3Dを描けるブラウザーか。描けないときに3D部品を作ると、画面全体が消える */
export function canDraw3D(): boolean {
  if (webgl !== null) return webgl
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return (webgl = !!gl)
  } catch { return (webgl = false) }
}
export const No3D = () => <div className="no3d" role="status"><p><b>3Dを表示できません。</b>ブラウザーの設定で「ハードウェア アクセラレーション」を有効にすると見られることがあります。</p><p>来た道の説明と、氷の中の結果は、このまま文字で読めます。</p><button onClick={() => location.reload()}>読み直す</button></div>
